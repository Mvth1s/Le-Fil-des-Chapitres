import vine from '@vinejs/vine'
import type { Database } from '@adonisjs/lucid/database'
import { WEBTOON_TITLE_LANGUAGES } from '#models/webtoon_title'
import { normalizeTitle } from '#services/title_normalizer'

export const MAX_ALTERNATIVE_TITLES = 20

/**
 * Vrai si un titre (principal ou alternatif) d'un AUTRE webtoon que
 * excludeWebtoonId a la meme forme normalisee (voir title_normalizer.ts).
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

  const main = db.from('webtoons').where('normalized_title', normalized)
  const alternative = db.from('webtoon_titles').where('normalized_title', normalized)
  if (excludeWebtoonId) {
    main.whereNot('id', excludeWebtoonId)
    alternative.whereNot('webtoon_id', excludeWebtoonId)
  }
  return !!(await main.first()) || !!(await alternative.first())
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
