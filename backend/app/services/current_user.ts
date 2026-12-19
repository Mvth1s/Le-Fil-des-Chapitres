import type { HttpContext } from '@adonisjs/core/http'

/**
 * Utilisateur de la requete : celui de la session (roadmap etape 24).
 *
 * Point de resolution unique, garde depuis la Phase 1 : les controllers ne
 * lisent jamais ctx.auth directement. Les routes qui l'appellent sont toutes
 * derriere le middleware "auth" (start/routes.ts), qui a deja verifie la
 * session : getUserOrFail() ne leve donc qu'en cas d'oubli de ce middleware
 * sur une nouvelle route (401 plutot qu'une fuite de donnees).
 *
 * Avant l'etape 24, cette fonction renvoyait le premier utilisateur de la
 * table : toutes les donnees de liste, tags, historique, export et stats
 * etaient celles de ce compte. Elles sont desormais celles du compte connecte.
 */
export async function getCurrentUser(ctx: HttpContext) {
  return ctx.auth.getUserOrFail()
}
