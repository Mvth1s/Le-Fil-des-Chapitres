import vine from '@vinejs/vine'
import { READING_LANGUAGES, USER_WEBTOON_STATUSES } from '#models/user_webtoon'
import { IMPORT_MAX_CHAPTERS, IMPORT_MAX_TEXT } from '#validators/import_data'
import { readingDateSchema } from '#validators/reading_date_rule'
import { ratingSchema } from '#validators/rating_rule'
import { tagIdsSchema } from '#validators/tag_ids_rule'
import { personalLinkSchema } from '#validators/url_options'

/**
 * webtoonId n'est volontairement pas modifiable : pour suivre un autre
 * webtoon, on retire l'entree (DELETE) et on en cree une nouvelle (POST).
 *
 * Champ absent = inchange. rating, comment, personalLink, startedAt et
 * finishedAt acceptent null pour effacer la valeur (une chaine vide devient null via
 * convertEmptyStringsToNull du bodyparser, donc efface aussi).
 */
export const updateUserWebtoonValidator = vine.compile(
  vine.object({
    status: vine.enum(USER_WEBTOON_STATUSES).optional(),
    chaptersRead: vine.number().withoutDecimals().min(0).max(IMPORT_MAX_CHAPTERS).optional(),
    readingLanguage: vine.enum(READING_LANGUAGES).optional(),
    rating: ratingSchema().nullable().optional(),
    comment: vine.string().trim().maxLength(IMPORT_MAX_TEXT).nullable().optional(),
    personalLink: personalLinkSchema().nullable().optional(),
    startedAt: readingDateSchema().nullable().optional(),
    finishedAt: readingDateSchema().nullable().optional(),
    tagIds: tagIdsSchema(),
  })
)
