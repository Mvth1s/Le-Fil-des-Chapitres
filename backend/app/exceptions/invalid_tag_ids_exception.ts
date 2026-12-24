import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Levee quand tagIds (POST/PUT /api/user/list) contient un tag inexistant
 * ou appartenant a un autre utilisateur. Meme forme qu'une erreur VineJS
 * (champ tagIds) : 422 et non 404, c'est la valeur envoyee qui est invalide.
 * Le message ne distingue pas les deux cas (ne revele pas l'existence d'un
 * tag d'un autre utilisateur).
 */
export default class InvalidTagIdsException extends Exception {
  static status = 422
  static code = 'E_INVALID_TAG_IDS'

  constructor() {
    super("Un des tags choisis n'existe pas.", {
      status: InvalidTagIdsException.status,
      code: InvalidTagIdsException.code,
    })
  }

  async handle(error: this, { response }: HttpContext) {
    return response
      .status(error.status)
      .send({ errors: [{ message: error.message, rule: 'exists', field: 'tagIds' }] })
  }
}
