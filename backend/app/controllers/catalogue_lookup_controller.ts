import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'
import { errors } from '@adonisjs/limiter'
import vine from '@vinejs/vine'
import { getCurrentUser } from '#services/current_user'
import { lookupDetails, searchSources } from '#services/catalogue_lookup'

const lookupValidator = vine.compile(
  vine.object({ title: vine.string().trim().minLength(2).maxLength(255) })
)
// Les sites interroges sont gratuits et demandent un rythme raisonnable.
const PER_USER = { requests: 40, duration: '15 mins' }

/** Recherche d'un titre au moment de l'ajouter (services/catalogue_lookup.ts). */
export default class CatalogueLookupController {
  /** GET /api/catalogue-lookup?title= : 8 resultats au plus. */
  async index(ctx: HttpContext) {
    const { title } = await ctx.request.validateUsing(lookupValidator, { data: ctx.request.qs() })
    return answer(ctx, () => searchSources(title))
  }

  /** GET /api/catalogue-lookup/:sourceId : champs du formulaire. */
  async show(ctx: HttpContext) {
    return answer(ctx, () => lookupDetails(ctx.params.sourceId))
  }
}

/** 429 au-dela du quota, 502 si un site ne repond pas : la saisie manuelle reste possible. */
async function answer<T>(ctx: HttpContext, read: () => Promise<T>) {
  const user = await getCurrentUser(ctx)
  try {
    await limiter.use(PER_USER).consume(`lookup_${user.id}`)
  } catch (error) {
    if (!(error instanceof errors.E_TOO_MANY_REQUESTS)) throw error
    return ctx.response.tooManyRequests({
      message: 'Trop de recherches. Réessaie dans quelques minutes.',
    })
  }
  try {
    return ctx.response.ok(await read())
  } catch (error) {
    ctx.logger.warn({ err: error }, 'catalogue lookup failed')
    return ctx.response.status(502).send({ message: 'La recherche ne répond pas pour le moment.' })
  }
}
