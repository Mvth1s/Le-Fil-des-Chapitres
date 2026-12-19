import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import { TAGS_PER_USER_LIMIT } from '#models/tag'

/**
 * Levee a la creation d'un tag quand l'utilisateur en a deja
 * TAGS_PER_USER_LIMIT (roadmap etape 18).
 */
export default class TagLimitReachedException extends Exception {
  static status = 422
  static code = 'E_TAG_LIMIT_REACHED'

  constructor() {
    super(`Tu as atteint la limite de ${TAGS_PER_USER_LIMIT} tags.`, {
      status: TagLimitReachedException.status,
      code: TagLimitReachedException.code,
    })
  }

  async handle(error: this, { response }: HttpContext) {
    return response.status(error.status).send({ errors: [{ message: error.message }] })
  }
}
