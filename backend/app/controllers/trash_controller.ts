import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import { orderGenres } from '#models/genre'
import Webtoon from '#models/webtoon'
import { purgeDateOf, purgeExpiredTrash } from '#services/trash'
import { deleteLocalCover } from '#services/cover_storage'

/**
 * Corbeille (roadmap etape 19) : webtoons supprimes par
 * DELETE /api/webtoons/:id, restaurables par POST /api/webtoons/:id/restore
 * (WebtoonsController#restore) pendant TRASH_RETENTION_DAYS jours.
 */
export default class TrashController {
  /**
   * GET /api/trash : purge d'abord les elements expires, puis renvoie les
   * webtoons en corbeille, les plus recemment supprimes d'abord, avec leur
   * date de purge prevue (purgeAt).
   */
  async index({ response }: HttpContext) {
    await purgeExpiredTrash()
    const webtoons = await Webtoon.query()
      .apply((scopes) => scopes.trashed())
      .preload('genres', orderGenres)
      .orderBy('deletedAt', 'desc')
      .orderBy('title', 'asc')
    return response.ok(
      webtoons.map((webtoon) => ({
        ...webtoon.serialize(),
        purgeAt: purgeDateOf(webtoon.deletedAt!).toISO(),
      }))
    )
  }

  /**
   * DELETE /api/trash/:id : suppression definitive d'un webtoon EN
   * CORBEILLE (404 sinon : un webtoon actif passe d'abord par
   * DELETE /api/webtoons/:id). Cascade reelle par les cles etrangeres.
   * Meme verrou de ligne que la restauration : les deux operations
   * simultanees s'executent l'une apres l'autre, la seconde repond 404.
   * Le fichier d'une couverture envoyee (roadmap etape 21) est supprime
   * apres la validation de la transaction.
   */
  async destroy({ params, response }: HttpContext) {
    const coverUrl = await db.transaction(async (trx) => {
      const webtoon = await Webtoon.query({ client: trx })
        .apply((scopes) => scopes.trashed())
        .where('id', params.id)
        .forUpdate()
        .firstOrFail()
      await webtoon.delete()
      return webtoon.coverUrl
    })
    await deleteLocalCover(coverUrl)
    return response.noContent()
  }
}
