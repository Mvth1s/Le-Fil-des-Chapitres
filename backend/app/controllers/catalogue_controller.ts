import type { HttpContext } from '@adonisjs/core/http'
import { catalogueOptions, previewCatalogue, searchCatalogue } from '#services/catalogue_search'
import { getCurrentUser } from '#services/current_user'
import { entriesOnWebtoons } from '#services/list_entries'
import { hasValidSession } from '#services/user_session'
import { previewCatalogueValidator, searchCatalogueValidator } from '#validators/search_catalogue'

export default class CatalogueController {
  /**
   * GET /api/catalogue : une page de fiches { data, entries, options, meta }.
   * Publique. entries : les entrees de liste du compte connecte sur ces
   * fiches, [] pour un visiteur, qui ne recoit pas non plus de liens.
   */
  async index(ctx: HttpContext) {
    const criteria = await ctx.request.validateUsing(searchCatalogueValidator)
    const user = (await hasValidSession(ctx)) ? await getCurrentUser(ctx) : null
    const { data, meta } = await searchCatalogue(criteria, user?.id ?? null)
    return ctx.response.ok({
      data,
      entries: user ? await entriesOnWebtoons(user.id, data) : [],
      options: await catalogueOptions(),
      meta,
    })
  }

  /**
   * GET /api/catalogue/preview?q= : les premieres fiches { data, entries, meta }
   * pendant la saisie dans le header. Publique, memes regles que index.
   */
  async preview(ctx: HttpContext) {
    const { q } = await ctx.request.validateUsing(previewCatalogueValidator)
    const user = (await hasValidSession(ctx)) ? await getCurrentUser(ctx) : null
    const { data, meta } = await previewCatalogue(q, user?.id ?? null)
    return ctx.response.ok({
      data,
      entries: user ? await entriesOnWebtoons(user.id, data) : [],
      meta,
    })
  }
}
