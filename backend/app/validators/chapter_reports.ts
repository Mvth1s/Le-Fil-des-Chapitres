import vine from '@vinejs/vine'
import { READING_LANGUAGES } from '#models/user_webtoon'
import { IMPORT_MAX_CHAPTERS } from '#validators/import_data'

/** Signalements a accepter ou a refuser, tels que renvoyes par la liste. */
export const chapterReportsValidator = vine.compile(
  vine.object({
    reports: vine
      .array(
        vine.object({
          webtoonId: vine.string().uuid(),
          language: vine.enum(READING_LANGUAGES),
          chapter: vine.number().withoutDecimals().min(1).max(IMPORT_MAX_CHAPTERS),
        })
      )
      .minLength(1)
      .maxLength(1000),
  })
)
