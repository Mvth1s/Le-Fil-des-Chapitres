import vine from '@vinejs/vine'
import { IMPORT_MAX_CHAPTERS, IMPORT_MAX_TEXT } from '#validators/import_data'
import { coverUrlSchema } from '#validators/cover_url_rule'
import { webtoonDetailsRules } from '#validators/webtoon_details_rules'
import { releaseScheduleRules } from '#validators/release_schedule_rules'
import { alternativeTitlesRule, isNormalizedTitleTaken } from '#validators/webtoon_title_rules'
import { normalizeTitle } from '#services/title_normalizer'

/**
 * Meme regles que la creation, mais l'unicite du titre ignore la ligne en
 * cours de modification (sinon un webtoon ne pourrait jamais etre modifie
 * sans changer son titre). L'id courant est passe via le "meta" du
 * validateur, voir webtoons_controller.ts#update.
 *
 * Anti-doublon (roadmap etape 16) : la comparaison normalisee avec les
 * autres webtoons n'est faite que si la forme normalisee du titre change.
 * Sinon, deux titres deja proches en base avant l'etape 16 bloqueraient
 * toute modification de ces fiches.
 */
export const updateWebtoonValidator = vine.compile(
  vine.object({
    title: vine
      .string()
      .trim()
      .minLength(1)
      .maxLength(255)
      .unique(async (db, value, field) => {
        const row = await db
          .from('webtoons')
          .where('title', value)
          .whereNull('deleted_at')
          .whereNot('id', field.meta.webtoonId)
          .first()
        if (row) return false

        const current = await db
          .from('webtoons')
          .where('id', field.meta.webtoonId)
          .select('normalized_title')
          .first()
        if (current?.normalized_title === normalizeTitle(value)) return true
        return !(await isNormalizedTitleTaken(db, value, field.meta.webtoonId))
      }),
    author: vine.string().trim().minLength(1).maxLength(255),
    // null efface la valeur, absent la laisse inchangee.
    description: vine.string().trim().maxLength(IMPORT_MAX_TEXT).nullable().optional(),
    // URL https, ou chemin local actuel renvoye tel quel par le formulaire
    // (roadmap etape 21, voir cover_url_rule.ts et le controleur).
    // Sur une union, optional() passe avant nullable() : dans l'autre ordre,
    // VineJS traite null comme absent et la couverture n'est pas effacee.
    coverUrl: coverUrlSchema().optional().nullable(),
    chaptersTotal: vine
      .number()
      .positive()
      .withoutDecimals()
      .max(IMPORT_MAX_CHAPTERS)
      .nullable()
      .optional(),
    ...webtoonDetailsRules(IMPORT_MAX_CHAPTERS),
    genreIds: vine.array(vine.string().uuid()).optional(),
    alternativeTitles: alternativeTitlesRule,
    ...releaseScheduleRules,
  })
)
