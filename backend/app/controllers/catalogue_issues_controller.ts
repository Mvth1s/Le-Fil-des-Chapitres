import type { HttpContext } from '@adonisjs/core/http'
import { catalogueIssues } from '#services/catalogue_issues'

export default class CatalogueIssuesController {
  /** GET /api/catalogue-issues : fiches a completer. Administrateur. */
  async index({ response }: HttpContext) {
    return response.ok(await catalogueIssues())
  }
}
