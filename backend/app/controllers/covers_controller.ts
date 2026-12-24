import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import { orderGenres } from '#models/genre'
import Webtoon from '#models/webtoon'
import {
  COVER_MAX_INPUT_BYTES,
  convertCover,
  coverUrlOf,
  deleteLocalCover,
  InvalidCoverImageError,
  readCover,
  saveCover,
} from '#services/cover_storage'
import { getCurrentUser } from '#services/current_user'
import { assertCanUploadCover } from '#services/catalogue_permissions'

/**
 * Couvertures envoyees (roadmap etape 21). Le traitement d'image et le
 * stockage sont dans services/cover_storage.ts.
 */
export default class CoversController {
  /**
   * POST /api/webtoons/:id/cover, multipart, champ "cover".
   * - 404 : webtoon inconnu ou en corbeille ;
   * - 403 : ni admin, ni createur de la fiche dans les 15 minutes qui
   *   suivent sa creation (roadmap etape 25, services/catalogue_permissions.ts) ;
   * - 413 : fichier de plus de 4 Mo (corps entier plafonne par le
   *   bodyparser, app/middleware/body_parser_middleware.ts) ;
   * - 422 : champ absent, ou contenu qui n'est pas une image acceptee
   *   (controle par sharp sur le contenu, pas sur l'extension) ;
   * - 200 : le webtoon, cover_url = /api/covers/<uuid>.webp.
   *
   * Ordre des ecritures : nouveau fichier (atomique), puis base. Si la base
   * echoue, le nouveau fichier est supprime. L'ancien fichier local n'est
   * supprime qu'apres la validation de la transaction.
   *
   * Fichiers temporaires de la requete (toutes les parties, y compris si
   * cette methode leve une erreur ou repond 404) : supprimes par le
   * middleware bodyparser de cette route, apres la reponse
   * (app/middleware/body_parser_middleware.ts). Lui seul voit aussi les
   * fichiers deja ecrits quand le parser coupe le flux (413).
   */
  async store(ctx: HttpContext) {
    const { params, request, response } = ctx
    // Avant tout traitement d'image : un webtoon absent ou un envoi refuse
    // ne coute rien.
    const user = await getCurrentUser(ctx)
    assertCanUploadCover(user, await findActiveOrFail(params.id))

    const file = request.file('cover', { size: COVER_MAX_INPUT_BYTES })
    if (!file || !file.tmpPath) {
      return response.unprocessableEntity({
        errors: [{ field: 'cover', rule: 'required', message: 'The cover file is required' }],
      })
    }
    if (file.errors.some((error) => error.type === 'size')) {
      return response.status(413).send({ message: 'The cover file must not exceed 4 MB' })
    }

    let converted: Buffer
    try {
      converted = await convertCover(file.tmpPath)
    } catch (error) {
      if (error instanceof InvalidCoverImageError) {
        return response.unprocessableEntity({
          errors: [{ field: 'cover', rule: 'image', message: error.message }],
        })
      }
      throw error
    }

    const fileName = await saveCover(converted)
    const coverUrl = coverUrlOf(fileName)
    let previousCoverUrl: string | null = null
    let webtoon: Webtoon
    try {
      webtoon = await db.transaction(async (trx) => {
        // Verrou de ligne : meme verrou que la suppression definitive
        // (TrashController#destroy). Si le webtoon est parti en corbeille
        // pendant la conversion, 404 et le nouveau fichier est supprime.
        const locked = await Webtoon.query({ client: trx })
          .apply((scopes) => scopes.active())
          .where('id', params.id)
          .forUpdate()
          .firstOrFail()
        previousCoverUrl = locked.coverUrl
        locked.coverUrl = coverUrl
        await locked.save()
        return locked
      })
    } catch (error) {
      await deleteLocalCover(coverUrl)
      throw error
    }

    await deleteLocalCover(previousCoverUrl)
    await webtoon.load((loader) => {
      loader
        .load('genres', orderGenres)
        .load('alternativeTitles', (query) => query.orderBy('title', 'asc'))
    })
    return response.ok(webtoon)
  }

  /**
   * DELETE /api/webtoons/:id/cover : retire la couverture (cover_url a
   * null). Le fichier d'une couverture envoyee est supprime ; une URL
   * externe est simplement oubliee. 404 si le webtoon est inconnu ou en
   * corbeille, 204 sinon (meme sans couverture : idempotent).
   */
  async destroy({ params, response }: HttpContext) {
    const previousCoverUrl = await db.transaction(async (trx) => {
      const webtoon = await Webtoon.query({ client: trx })
        .apply((scopes) => scopes.active())
        .where('id', params.id)
        .forUpdate()
        .firstOrFail()
      const previous = webtoon.coverUrl
      if (previous !== null) {
        webtoon.coverUrl = null
        await webtoon.save()
      }
      return previous
    })
    await deleteLocalCover(previousCoverUrl)
    return response.noContent()
  }

  /**
   * GET /api/covers/:file : contenu d'une couverture envoyee. Le nom est
   * contraint par la route (<uuid>.webp, start/routes.ts) puis recontrole
   * par readCover : aucune traversee de chemin. Nom inconnu : 404.
   *
   * Cache d'un an, immutable : un fichier n'est jamais reecrit (chaque
   * envoi cree un nouveau nom). Le proxy Nitro relaie ces en-tetes en
   * remplacant public par private (server/api/[...path].ts).
   */
  async show({ params, response }: HttpContext) {
    const content = await readCover(String(params.file))
    if (!content) return response.notFound({ message: 'Cover not found' })
    response.header('Content-Type', 'image/webp')
    response.header('Cache-Control', 'public, max-age=31536000, immutable')
    response.header('X-Content-Type-Options', 'nosniff')
    return response.send(content)
  }
}

/** Webtoon actif (hors corbeille) ou 404. */
function findActiveOrFail(id: string) {
  return Webtoon.query()
    .apply((scopes) => scopes.active())
    .where('id', id)
    .firstOrFail()
}
