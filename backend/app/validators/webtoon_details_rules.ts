import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import { ORIGIN_COUNTRIES } from '#models/webtoon'
import { LINK_LANGUAGES } from '#models/webtoon_link'
import { HTTP_URL } from '#validators/url_options'

export const MAX_LINKS = 10

/** "AAAA", "AAAA-MM" ou "AAAA-MM-JJ" : la precision connue, pas plus. */
const partialDate = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string') return
  const valid = /^(19|20)\d{2}(-\d{2}(-\d{2})?)?$/.test(value) && DateTime.fromISO(value).isValid
  if (!valid) {
    field.report('La date doit être une année, un mois ou un jour valide', 'partialDate', field)
    return
  }
  const start: unknown = field.name === 'releaseEnd' ? field.parent.releaseStart : null
  if (typeof start !== 'string') return
  // Comparaison a la precision commune : 2020 et 2020-05 sont compatibles.
  const length = Math.min(start.length, value.length)
  if (value.slice(0, length) < start.slice(0, length)) {
    field.report('La fin ne peut pas précéder le début', 'afterStart', field)
  }
})

/**
 * Informations facultatives communes a la creation, a la modification et a
 * l'import : absent = inchange, null = efface. links, present (meme vide),
 * remplace la liste complete ; le premier est le lien principal.
 */
export const webtoonDetailsRules = (maxChapters: number) => {
  const chapter = () =>
    vine.number().withoutDecimals().min(1).max(maxChapters).nullable().optional()
  return {
    artist: vine.string().trim().maxLength(255).nullable().optional(),
    originCountry: vine.enum(ORIGIN_COUNTRIES).nullable().optional(),
    releaseStart: vine.string().trim().use(partialDate()).nullable().optional(),
    releaseEnd: vine.string().trim().use(partialDate()).nullable().optional(),
    latestChapterFr: chapter(),
    latestChapterEn: chapter(),
    links: vine
      .array(
        vine.object({
          url: vine.string().trim().maxLength(500).url(HTTP_URL),
          language: vine.enum(LINK_LANGUAGES),
        })
      )
      .maxLength(MAX_LINKS)
      .distinct('url')
      .optional(),
  }
}
