import { DateTime } from 'luxon'
import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import type { ModelAttributes } from '@adonisjs/lucid/types/model'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import ReadingLog from '#models/reading_log'
import { getCurrentUser } from '#services/current_user'
import { createUserWebtoonValidator } from '#validators/create_user_webtoon'
import { updateUserWebtoonValidator } from '#validators/update_user_webtoon'
import { updateProgressValidator } from '#validators/update_progress'
import {
  listReadingHistoryValidator,
  READING_HISTORY_DEFAULT_LIMIT,
} from '#validators/list_reading_history'
import WebtoonAlreadyInListException from '#exceptions/webtoon_already_in_list_exception'
import ChaptersExceedTotalException from '#exceptions/chapters_exceed_total_exception'

export default class UserListController {
  async index({ response }: HttpContext) {
    const user = await getCurrentUser()
    const entries = await UserWebtoon.query()
      .where('userId', user.id)
      .preload('webtoon', (webtoonQuery) => webtoonQuery.preload('genres'))
      .orderBy('updatedAt', 'desc')
    return response.ok(entries)
  }

  async store({ request, response }: HttpContext) {
    const user = await getCurrentUser()
    const payload = await request.validateUsing(createUserWebtoonValidator)

    const webtoon = await Webtoon.findOrFail(payload.webtoonId)

    const alreadyInList = await UserWebtoon.query()
      .where('userId', user.id)
      .where('webtoonId', payload.webtoonId)
      .first()
    if (alreadyInList) {
      throw new WebtoonAlreadyInListException()
    }

    const chaptersRead = payload.chaptersRead ?? 0
    assertChaptersWithinTotal(chaptersRead, webtoon.chaptersTotal)

    const entry = await createWithReadingLog({
      userId: user.id,
      webtoonId: payload.webtoonId,
      status: payload.status,
      chaptersRead,
      rating: payload.rating ?? null,
      comment: payload.comment ?? null,
      startedAt: payload.startedAt ? DateTime.fromJSDate(payload.startedAt) : null,
      finishedAt: payload.finishedAt ? DateTime.fromJSDate(payload.finishedAt) : null,
    })

    await entry.load('webtoon')
    return response.created(entry)
  }

  async update({ params, request, response }: HttpContext) {
    const entry = await findOwnEntryOrFail(params.id)
    const payload = await request.validateUsing(updateUserWebtoonValidator)

    if (payload.chaptersRead !== undefined) {
      const webtoon = await Webtoon.findOrFail(entry.webtoonId)
      assertChaptersWithinTotal(payload.chaptersRead, webtoon.chaptersTotal)
    }

    // Tous les champs sont optionnels dans le validator : seuls ceux
    // reellement envoyes sont appliques (voir la meme regle dans
    // webtoons_controller.ts#update). null est une valeur envoyee : elle
    // efface le champ (d'ou !== undefined et non un test de verite).
    const updated = await updateWithReadingLog(entry.id, {
      ...(payload.status !== undefined && { status: payload.status }),
      ...(payload.chaptersRead !== undefined && { chaptersRead: payload.chaptersRead }),
      ...(payload.rating !== undefined && { rating: payload.rating }),
      ...(payload.comment !== undefined && { comment: payload.comment }),
      ...(payload.startedAt !== undefined && { startedAt: toDate(payload.startedAt) }),
      ...(payload.finishedAt !== undefined && { finishedAt: toDate(payload.finishedAt) }),
    })

    await updated.load('webtoon')
    return response.ok(updated)
  }

  async updateProgress({ params, request, response }: HttpContext) {
    const entry = await findOwnEntryOrFail(params.id)
    const payload = await request.validateUsing(updateProgressValidator)

    const webtoon = await Webtoon.findOrFail(entry.webtoonId)
    assertChaptersWithinTotal(payload.chaptersRead, webtoon.chaptersTotal)

    const updated = await updateWithReadingLog(entry.id, { chaptersRead: payload.chaptersRead })

    await updated.load('webtoon')
    return response.ok(updated)
  }

  /**
   * Historique de progression d'une entree, du plus recent au plus ancien,
   * pagine ({ meta, data } au format du paginator Lucid).
   */
  async history({ params, request, response }: HttpContext) {
    const entry = await findOwnEntryOrFail(params.id)
    const { page, limit } = await request.validateUsing(listReadingHistoryValidator)

    const perPage = limit ?? READING_HISTORY_DEFAULT_LIMIT
    const logs = await ReadingLog.query()
      .where('userWebtoonId', entry.id)
      .orderBy('createdAt', 'desc')
      // Departage deterministe si deux lignes ont le meme created_at.
      .orderBy('id', 'desc')
      .paginate(page ?? 1, perPage)
    // Sans baseUrl, les URLs du meta valent "/?page=2" : on les rend
    // directement reutilisables (meme chemin, meme limit).
    logs.baseUrl(request.url()).queryString({ limit: perPage })

    return response.ok(logs)
  }

  async destroy({ params, response }: HttpContext) {
    const entry = await findOwnEntryOrFail(params.id)
    await entry.delete()
    return response.noContent()
  }
}

/**
 * Phase 1 mono-utilisateur : "own" ne filtre que sur l'utilisateur unique
 * resolu par getCurrentUser(), mais ecrire le filtre des maintenant evite
 * qu'un id d'entree d'un autre utilisateur soit accessible telle quelle
 * en Phase 3 (multi-utilisateurs).
 */
async function findOwnEntryOrFail(id: string) {
  const user = await getCurrentUser()
  return UserWebtoon.query().where('id', id).where('userId', user.id).firstOrFail()
}

type UserWebtoonChanges = Partial<ModelAttributes<UserWebtoon>>

/*
 * Ecriture du journal reading_logs (roadmap etape 14). Regles communes :
 * - la ligne est ecrite dans la MEME transaction que l'entree : soit les deux
 *   sont commitees, soit aucune (pas de progression sans trace, pas de trace
 *   sans progression) ;
 * - une ligne par appel, quel que soit l'ecart (10 -> 25 = une seule ligne),
 *   baisses (corrections) comprises ;
 * - aucune ligne si chapters_read ne change pas.
 */

/** POST : ligne 0 -> N si l'entree est creee avec N > 0 chapitres lus. */
async function createWithReadingLog(attributes: UserWebtoonChanges) {
  return db.transaction(async (trx) => {
    const entry = await UserWebtoon.create(attributes, { client: trx })
    if (entry.chaptersRead > 0) {
      await ReadingLog.create(
        { userWebtoonId: entry.id, chaptersBefore: 0, chaptersAfter: entry.chaptersRead },
        { client: trx }
      )
    }
    return entry
  })
}

/**
 * PUT et PATCH .../progress. L'entree est relue dans la transaction avec un
 * verrou de ligne (SELECT ... FOR UPDATE) : deux requetes simultanees sur la
 * meme entree s'executent l'une apres l'autre, et chaptersBefore est toujours
 * la valeur reellement en base au moment de l'ecriture. Sans verrou, deux
 * "+1" paralleles pourraient journaliser 5 -> 6 deux fois.
 * $dirty.chaptersRead n'est defini que si la nouvelle valeur differe de
 * celle lue sous verrou.
 */
async function updateWithReadingLog(id: string, changes: UserWebtoonChanges) {
  return db.transaction(async (trx) => {
    const entry = await UserWebtoon.query({ client: trx }).where('id', id).forUpdate().firstOrFail()
    const chaptersBefore = entry.chaptersRead
    entry.merge(changes)
    const hasChanged = entry.$dirty.chaptersRead !== undefined

    await entry.save()
    if (hasChanged) {
      await ReadingLog.create(
        { userWebtoonId: entry.id, chaptersBefore, chaptersAfter: entry.chaptersRead },
        { client: trx }
      )
    }
    return entry
  })
}

function assertChaptersWithinTotal(chaptersRead: number, chaptersTotal: number | null) {
  if (chaptersTotal !== null && chaptersRead > chaptersTotal) {
    throw new ChaptersExceedTotalException(chaptersRead, chaptersTotal)
  }
}

function toDate(value: Date | null) {
  return value === null ? null : DateTime.fromJSDate(value)
}
