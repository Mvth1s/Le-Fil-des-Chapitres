import type { HttpContext } from '@adonisjs/core/http'
import Genre from '#models/genre'
import { getCurrentUser } from '#services/current_user'
import { canManageCatalogue } from '#services/catalogue_permissions'
import { buildExport, exportFileName, exportToCsv } from '#services/data_export'
import { applyImport, ImportRejectedError, previewImport } from '#services/data_import'
import {
  exportFormatValidator,
  importDataValidator,
  importModeValidator,
} from '#validators/import_data'

/**
 * Donnees de l'utilisateur courant (roadmap etape 20) : export JSON / CSV
 * et import JSON en deux temps. Format : docs/FORMAT_EXPORT.md.
 */
export default class UserDataController {
  /**
   * GET /api/user/export?format=json|csv : telechargement (Content-Disposition
   * attachment). JSON par defaut.
   */
  async export(ctx: HttpContext) {
    const { request, response } = ctx
    const { format = 'json' } = await request.validateUsing(exportFormatValidator, {
      data: request.qs(),
    })
    const user = await getCurrentUser(ctx)
    const document = await buildExport(user.id)

    response.header('Content-Disposition', `attachment; filename="${exportFileName(format)}"`)
    response.header('Cache-Control', 'no-store')
    if (format === 'csv') {
      const genres = await Genre.query().select('slug', 'name')
      const csv = exportToCsv(document, new Map(genres.map((genre) => [genre.slug, genre.name])))
      response.header('Content-Type', 'text/csv; charset=utf-8')
      return response.send(csv)
    }
    response.header('Content-Type', 'application/json; charset=utf-8')
    return response.send(JSON.stringify(document))
  }

  /**
   * POST /api/user/import?mode=preview|apply (preview par defaut).
   * - preview : 200 et le rapport (rien n'est ecrit), erreurs comprises ;
   * - apply : 200 et le rapport (applied: true) ; 422 et le rapport si une
   *   seule entree est en erreur (rien n'est ecrit).
   * Corps JSON de 2 Mo au plus (413 au-dela), 2 000 entrees au plus (422).
   */
  async import(ctx: HttpContext) {
    const { request, response } = ctx
    const { mode = 'preview' } = await request.validateUsing(importModeValidator, {
      data: request.qs(),
    })
    const payload = await request.validateUsing(importDataValidator)
    const user = await getCurrentUser(ctx)

    // Donnees du compte connecte seulement ; restaurer un webtoon de la
    // corbeille est reserve a l'admin (roadmap etape 25).
    const importer = { id: user.id, canRestore: canManageCatalogue(user) }

    if (mode === 'preview') {
      return response.ok(await previewImport(importer, payload))
    }

    try {
      return response.ok(await applyImport(importer, payload))
    } catch (error) {
      if (error instanceof ImportRejectedError) {
        return response.unprocessableEntity(error.report)
      }
      // Course avec une autre requete (titre ou entree cree entre-temps) :
      // la transaction est deja annulee, on demande de relancer.
      if (isUniqueViolation(error)) {
        return response.conflict({
          errors: [
            {
              message: "Les données ont changé pendant l'import. Relance l'aperçu puis réessaie.",
            },
          ],
        })
      }
      throw error
    }
  }
}

/** Code PostgreSQL 23505 (unique_violation), voir services/unique_violation.ts. */
function isUniqueViolation(error: unknown) {
  return (error as { code?: string } | undefined)?.code === '23505'
}
