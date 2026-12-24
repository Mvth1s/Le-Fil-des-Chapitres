import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Regle metier CLAUDE.md section 5 : pour une serie terminee (finished),
 * chapters_read ne doit jamais depasser chapters_total quand ce dernier est
 * defini. Les autres series ne sont pas bornees (etape 17).
 */
export default class ChaptersExceedTotalException extends Exception {
  static status = 422
  static code = 'E_CHAPTERS_EXCEED_TOTAL'

  constructor(chaptersRead: number, chaptersTotal: number) {
    super(
      `Le nombre de chapitres lus (${chaptersRead}) ne peut pas dépasser le total (${chaptersTotal}).`,
      { status: ChaptersExceedTotalException.status, code: ChaptersExceedTotalException.code }
    )
  }

  async handle(error: this, { response }: HttpContext) {
    return response.status(error.status).send({ errors: [{ message: error.message }] })
  }
}
