import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { getCurrentUser } from '#services/current_user'
import { canManageCatalogue } from '#services/catalogue_permissions'

/**
 * Reserve une route a l'administrateur (roadmap etape 25) : ecritures du
 * catalogue partage autres que la creation, et corbeille. Toujours pose
 * APRES le middleware "auth" (start/routes.ts) : sans session, la reponse
 * reste 401 ; avec une session non admin, 403 JSON, avant tout acces a la
 * fiche visee (un id inconnu repond donc 403 lui aussi).
 */
export default class AdminMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const user = await getCurrentUser(ctx)
    if (!canManageCatalogue(user)) {
      return ctx.response.forbidden({ message: 'Forbidden' })
    }
    return next()
  }
}
