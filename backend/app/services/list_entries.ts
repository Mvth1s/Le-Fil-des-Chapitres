import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import UserWebtoon from '#models/user_webtoon'
import type Webtoon from '#models/webtoon'
import type Tag from '#models/tag'
import type { ListedWebtoon } from '#services/catalogue_list'
import { isNewChapterLikely } from '#services/new_chapter_likely'

/**
 * Tags d'une entree tries par nom sans casse, comme GET /api/user/tags.
 * Precharges en une requete pour toute la liste (preload Lucid : WHERE
 * user_webtoon_id IN (...), pas une requete par entree).
 */
export function orderTagsByName(query: ModelQueryBuilderContract<typeof Tag>) {
  query.orderByRaw('lower(name) asc')
}

/**
 * Serialise les entrees (webtoon precharge) en ajoutant newChapterLikely
 * (services/new_chapter_likely.ts). Derniere progression = dernier
 * reading_logs de l'entree, sinon updated_at de l'entree (entree jamais
 * avancee depuis l'etape 14). Une seule requete groupee pour toute la liste.
 */
export async function withNewChapterLikely(
  entries: UserWebtoon[],
  webtoons: Map<string, Webtoon | ListedWebtoon>
) {
  const lastLogs = new Map<string, DateTime>()
  if (entries.length > 0) {
    const rows: { user_webtoon_id: string; last_at: Date | string }[] = await db
      .from('reading_logs')
      .whereIn(
        'user_webtoon_id',
        entries.map((entry) => entry.id)
      )
      .groupBy('user_webtoon_id')
      .select('user_webtoon_id')
      .max('created_at as last_at')
    for (const row of rows) {
      const lastAt =
        row.last_at instanceof Date
          ? DateTime.fromJSDate(row.last_at)
          : DateTime.fromSQL(String(row.last_at))
      lastLogs.set(row.user_webtoon_id, lastAt)
    }
  }

  const now = DateTime.now()
  return entries.flatMap((entry) => {
    const webtoon = webtoons.get(entry.webtoonId)
    // Mise en corbeille entre les deux lectures : l'entree est deja masquee.
    if (!webtoon) return []
    return {
      ...entry.serialize(),
      webtoon,
      newChapterLikely: isNewChapterLikely(
        {
          status: entry.status,
          chaptersRead: entry.chaptersRead,
          chaptersTotal: webtoon.chaptersTotal,
          publicationStatus: webtoon.publicationStatus,
          releaseDay: webtoon.releaseDay,
          releaseFrequency: webtoon.releaseFrequency,
          lastProgressAt: lastLogs.get(entry.id) ?? entry.updatedAt,
        },
        now
      ),
    }
  })
}

/** Entrees du compte sur ces fiches, sans repeter la fiche (page du catalogue). */
export async function entriesOnWebtoons(userId: string, webtoons: ListedWebtoon[]) {
  if (webtoons.length === 0) return []
  const byId = new Map(webtoons.map((webtoon) => [webtoon.id, webtoon]))
  const entries = await UserWebtoon.query()
    .where('userId', userId)
    .whereIn('webtoonId', [...byId.keys()])
    .preload('tags', orderTagsByName)
  const serialized = await withNewChapterLikely(entries, byId)
  return serialized.map(({ webtoon: _webtoon, ...entry }) => entry)
}
