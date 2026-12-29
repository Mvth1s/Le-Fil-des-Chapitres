import vine from '@vinejs/vine'
import { USER_WEBTOON_STATUSES } from '#models/user_webtoon'
import { ORIGIN_COUNTRIES } from '#models/webtoon'

const slug = () =>
  vine
    .string()
    .trim()
    .maxLength(100)
    .regex(/^[a-z0-9-]+$/)
    .optional()

/** Query de GET /api/catalogue. Tout est facultatif ; "none" = hors de ma liste. */
export const searchCatalogueValidator = vine.compile(
  vine.object({
    page: vine.number().withoutDecimals().min(1).max(100_000).optional(),
    perPage: vine.number().withoutDecimals().min(1).max(100).optional(),
    q: vine.string().trim().maxLength(255).optional(),
    author: vine.string().trim().maxLength(255).optional(),
    genre: slug(),
    theme: slug(),
    audience: slug(),
    country: vine.enum(ORIGIN_COUNTRIES).optional(),
    status: vine.enum([...USER_WEBTOON_STATUSES, 'none'] as const).optional(),
    sort: vine.enum(['title', 'recent', 'chapters'] as const).optional(),
  })
)

/** Query de GET /api/catalogue/preview : une lettre suffit. */
export const previewCatalogueValidator = vine.compile(
  vine.object({ q: vine.string().trim().minLength(1).maxLength(255) })
)
