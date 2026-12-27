import vine from '@vinejs/vine'
import type { Database } from '@adonisjs/lucid/database'
import { WEBTOON_TITLE_LANGUAGES } from '#models/webtoon_title'
import { MAX_ALTERNATIVE_TITLES } from '#services/catalogue_enrich'
import { normalizeTitle } from '#services/title_normalizer'

/**
 * Vrai si un titre (principal ou alternatif) d'un AUTRE webtoon ACTIF que
 * excludeWebtoonId a la meme forme normalisee (voir title_normalizer.ts).
 * Les webtoons en corbeille sont ignores (roadmap etape 19) ; leur
 * restauration refait cette verification (WebtoonsController#restore).
 * Un titre vide une fois normalise (que de la ponctuation) n'est compare a
 * rien : il ne peut pas servir a reconnaitre un doublon.
 */
export async function isNormalizedTitleTaken(
  db: Database,
  title: string,
  excludeWebtoonId?: string
): Promise<boolean> {
  const normalized = normalizeTitle(title)
  if (normalized === '') return false

  const main = db.from('webtoons').where('normalized_title', normalized).whereNull('deleted_at')
  const alternative = db
    .from('webtoon_titles')
    .join('webtoons', 'webtoons.id', 'webtoon_titles.webtoon_id')
    .where('webtoon_titles.normalized_title', normalized)
    .whereNull('webtoons.deleted_at')
  if (excludeWebtoonId) {
    main.whereNot('id', excludeWebtoonId)
    alternative.whereNot('webtoon_titles.webtoon_id', excludeWebtoonId)
  }
  return !!(await main.first()) || !!(await alternative.first())
}

/** Meme comparaison, avec les webtoons en corbeille. */
export async function isTitleInTrash(db: Database, title: string): Promise<boolean> {
  const normalized = normalizeTitle(title)
  if (normalized === '') return false
  const row = await db
    .from('webtoons')
    .leftJoin('webtoon_titles', 'webtoon_titles.webtoon_id', 'webtoons.id')
    .whereNotNull('webtoons.deleted_at')
    .where((query) =>
      query
        .where('webtoons.normalized_title', normalized)
        .orWhere('webtoon_titles.normalized_title', normalized)
    )
    .select('webtoons.id')
    .first()
  return !!row
}

/**
 * Champ alternativeTitles commun a la creation et a la mise a jour.
 * Chaque titre est refuse (422, champ alternativeTitles.<i>.title) s'il
 * correspond, une fois normalise, a un titre d'un autre webtoon. L'id du
 * webtoon modifie arrive par le "meta" du validateur (absent a la creation).
 * Les doublons au sein du meme webtoon ne sont pas une erreur : le
 * controller les ignore (voir dedupeAlternativeTitles).
 */
export const alternativeTitlesRule = vine
  .array(
    vine.object({
      title: vine
        .string()
        .trim()
        .minLength(1)
        .maxLength(255)
        .unique(async (db, value, field) => {
          return !(await isNormalizedTitleTaken(db, value, field.meta.webtoonId))
        }),
      language: vine.enum(WEBTOON_TITLE_LANGUAGES),
    })
  )
  .maxLength(MAX_ALTERNATIVE_TITLES)
  .optional()
