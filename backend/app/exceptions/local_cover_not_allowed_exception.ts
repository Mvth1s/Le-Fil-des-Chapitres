import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Levee par PUT /api/webtoons/:id (roadmap etape 21) quand coverUrl est un
 * chemin local (/api/covers/<uuid>.webp) different de la couverture
 * actuelle du webtoon, lue sous verrou de ligne. Une nouvelle couverture
 * locale passe uniquement par POST /api/webtoons/:id/cover. Meme format de
 * reponse qu'une erreur VineJS (champ coverUrl).
 */
export default class LocalCoverNotAllowedException extends Exception {
  static status = 422
  static code = 'E_LOCAL_COVER_NOT_ALLOWED'

  constructor() {
    super('A local cover can only be set by uploading a file', {
      status: LocalCoverNotAllowedException.status,
      code: LocalCoverNotAllowedException.code,
    })
  }

  async handle(error: this, { response }: HttpContext) {
    return response
      .status(error.status)
      .send({ errors: [{ field: 'coverUrl', rule: 'localCover', message: error.message }] })
  }
}
