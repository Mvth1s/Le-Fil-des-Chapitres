import vine from '@vinejs/vine'
import { IMPORT_MAX_CHAPTERS, IMPORT_MAX_TEXT } from '#validators/import_data'
import { HTTPS_URL } from '#validators/url_options'
import { webtoonDetailsRules } from '#validators/webtoon_details_rules'
import { releaseScheduleRules } from '#validators/release_schedule_rules'
import { alternativeTitlesRule, isNormalizedTitleTaken } from '#validators/webtoon_title_rules'

/**
 * Regle metier CAHIER_DES_CHARGES.md US-01 : titre et auteur obligatoires,
 * titre unique dans le catalogue. Le reste est optionnel a la creation.
 * Anti-doublon (roadmap etape 16) : le titre est aussi refuse s'il
 * correspond, sans casse, accents ni ponctuation, au titre principal ou a
 * un titre alternatif d'un webtoon existant.
 * genreIds reference des genres deja existants (pas de creation de genre
 * a la volee ici).
 *
 * Champs en camelCase pour rester coherent avec la serialisation JSON par
 * defaut de Lucid (les proprietes des modeles sont en camelCase, voir
 * app/models/webtoon.ts) : ce que l'API renvoie, elle doit pouvoir le
 * reaccepter tel quel.
 */
export const createWebtoonValidator = vine.compile(
  vine.object({
    title: vine
      .string()
      .trim()
      .minLength(1)
      .maxLength(255)
      .unique(async (db, value) => {
        // Les webtoons en corbeille sont ignores (index unique partiel,
        // roadmap etape 19).
        const row = await db.from('webtoons').where('title', value).whereNull('deleted_at').first()
        return !row && !(await isNormalizedTitleTaken(db, value))
      }),
    author: vine.string().trim().minLength(1).maxLength(255),
    description: vine.string().trim().maxLength(IMPORT_MAX_TEXT).optional(),
    coverUrl: vine.string().trim().maxLength(500).url(HTTPS_URL).optional(),
    chaptersTotal: vine.number().positive().withoutDecimals().max(IMPORT_MAX_CHAPTERS).optional(),
    ...webtoonDetailsRules(IMPORT_MAX_CHAPTERS),
    genreIds: vine.array(vine.string().uuid()).optional(),
    alternativeTitles: alternativeTitlesRule,
    ...releaseScheduleRules,
  })
)
