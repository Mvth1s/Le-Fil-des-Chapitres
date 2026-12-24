import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { hasValidSession } from '#services/user_session'

/**
 * Exige une session utilisateur valide (roadmap etape 24). Pose sur toutes
 * les routes /api, sauf la connexion, l'inscription et la reinitialisation
 * du mot de passe (start/routes.ts). /health n'est pas sous /api.
 *
 * Sans session, ou si l'utilisateur de la session n'existe plus : 401 JSON
 * avec le meme corps que le middleware X-Api-Key, sans dire pourquoi.
 * Apres ce middleware, ctx.auth.user est defini : les controllers le lisent
 * par getCurrentUser(ctx) (app/services/current_user.ts).
 */
export default class AuthMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (!(await hasValidSession(ctx))) {
      return ctx.response.unauthorized({ message: 'Unauthorized' })
    }
    return next()
  }
}
