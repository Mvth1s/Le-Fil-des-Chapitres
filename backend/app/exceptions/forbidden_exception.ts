import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Action du catalogue partage reservee a l'administrateur (roadmap
 * etape 25) : 403 JSON, meme corps que le middleware nomme "admin". Le
 * frontend affiche son propre message (« Action réservée à
 * l'administrateur »).
 *
 * Jamais utilisee pour les donnees d'un autre utilisateur (entrees de
 * liste, tags...) : celles-ci repondent 404, pour ne rien reveler de leur
 * existence.
 */
export default class ForbiddenException extends Exception {
  static status = 403
  static code = 'E_FORBIDDEN'

  constructor() {
    super('Forbidden', { status: ForbiddenException.status, code: ForbiddenException.code })
  }

  async handle(error: this, { response }: HttpContext) {
    return response.status(error.status).send({ message: error.message })
  }
}
