import vine from '@vinejs/vine'
import { READING_LANGUAGES, USER_WEBTOON_STATUSES } from '#models/user_webtoon'
import { IMPORT_MAX_CHAPTERS, IMPORT_MAX_TEXT } from '#validators/import_data'
import { readingDateSchema } from '#validators/reading_date_rule'
import { ratingSchema } from '#validators/rating_rule'
import { tagIdsSchema } from '#validators/tag_ids_rule'
import { personalLinkSchema } from '#validators/url_options'

/**
 * Regles CAHIER_DES_CHARGES.md US-05 : statut obligatoire, chapitres lus
 * par defaut 0. webtoonId doit referencer un webtoon existant (verifie dans
 * le controller, pas ici, pour renvoyer une 404 plutot qu'une 422).
 */
export const createUserWebtoonValidator = vine.compile(
  vine.object({
    webtoonId: vine.string().uuid(),
    status: vine.enum(USER_WEBTOON_STATUSES),
    chaptersRead: vine.number().withoutDecimals().min(0).max(IMPORT_MAX_CHAPTERS).optional(),
    readingLanguage: vine.enum(READING_LANGUAGES).optional(),
    rating: ratingSchema().optional(),
    comment: vine.string().trim().maxLength(IMPORT_MAX_TEXT).optional(),
    personalLink: personalLinkSchema().optional(),
    startedAt: readingDateSchema().optional(),
    finishedAt: readingDateSchema().optional(),
    tagIds: tagIdsSchema(),
  })
)
