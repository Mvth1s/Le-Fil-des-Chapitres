import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import { ORIGIN_COUNTRIES } from '#models/webtoon'
import { LINK_LANGUAGES } from '#models/webtoon_link'
import { isOfficialLink } from '#services/official_sites'
import { HTTP_URL } from '#validators/url_options'

export const MAX_LINKS = 10
// Memes 10 000 caracteres que IMPORT_MAX_TEXT, qui ne peut pas etre importe ici (cycle).
const MAX_TEXT = 10_000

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

/** Lien du catalogue partage : sites officiels seulement (services/official_sites.ts). */
const officialSite = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string' || isOfficialLink(value)) return
  field.report(
    "Seuls les sites officiels vont au catalogue. Note ce lien dans ta liste : il n'y est visible que par toi.",
    'officialSite',
    field
  )
})

/**
 * Informations facultatives communes a la creation, a la modification et a
 * l'import : absent = inchange, null = efface. links, present (meme vide),
 * remplace la liste complete ; le premier est le lien principal.
 * anySite (import) : un ancien export contient d'autres sites, que le service
 * d'import trie lui-meme.
 */
export const webtoonDetailsRules = (
  maxChapters: number,
  { anySite = false }: { anySite?: boolean } = {}
) => {
  const linkUrl = () => {
    const url = vine.string().trim().maxLength(500).url(HTTP_URL)
    return anySite ? url : url.use(officialSite())
  }
  const chapter = () =>
    vine.number().withoutDecimals().min(1).max(maxChapters).nullable().optional()
  return {
    descriptionFr: vine.string().trim().maxLength(MAX_TEXT).nullable().optional(),
    descriptionEn: vine.string().trim().maxLength(MAX_TEXT).nullable().optional(),
    mangaupdatesId: vine
      .string()
      .trim()
      .regex(/^[0-9a-z]{1,12}$/)
      .nullable()
      .optional(),
    mangadexId: vine.string().trim().uuid().nullable().optional(),
    artist: vine.string().trim().maxLength(255).nullable().optional(),
    originCountry: vine.enum(ORIGIN_COUNTRIES).nullable().optional(),
    releaseStart: vine.string().trim().use(partialDate()).nullable().optional(),
    releaseEnd: vine.string().trim().use(partialDate()).nullable().optional(),
    latestChapterFr: chapter(),
    latestChapterEn: chapter(),
    links: vine
      .array(
        vine.object({
          url: linkUrl(),
          language: vine.enum(LINK_LANGUAGES),
        })
      )
      .maxLength(MAX_LINKS)
      .distinct('url')
      .optional(),
  }
}
