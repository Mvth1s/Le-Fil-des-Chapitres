import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Levee par POST /api/webtoons/:id/restore (roadmap etape 19) quand un titre
 * du webtoon en corbeille (principal ou alternatif, compare sous forme
 * normalisee) a ete repris entre-temps par un webtoon actif. La
 * restauration est refusee plutot que de creer un doublon : il faut
 * d'abord renommer ou supprimer le webtoon actif.
 */
export default class RestoreTitleTakenException extends Exception {
  static status = 409
  static code = 'E_RESTORE_TITLE_TAKEN'

  constructor(title: string) {
    super(
      `Impossible de restaurer : le titre "${title}" est déjà utilisé par un autre webtoon du catalogue. Renomme ou supprime ce webtoon, puis réessaie.`,
      { status: RestoreTitleTakenException.status, code: RestoreTitleTakenException.code }
    )
  }

  async handle(error: this, { response }: HttpContext) {
    return response.status(error.status).send({ errors: [{ message: error.message }] })
  }
}
