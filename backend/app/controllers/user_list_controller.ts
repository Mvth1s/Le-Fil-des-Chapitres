import { DateTime } from 'luxon'
import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import type { ModelAttributes, ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import ReadingLog from '#models/reading_log'
import Tag from '#models/tag'
import { listWebtoons, type ListedWebtoon } from '#services/catalogue_list'
import { getCurrentUser } from '#services/current_user'
import { isNewChapterLikely } from '#services/new_chapter_likely'
import { createUserWebtoonValidator } from '#validators/create_user_webtoon'
import { updateUserWebtoonValidator } from '#validators/update_user_webtoon'
import { updateProgressValidator } from '#validators/update_progress'
import {
  listReadingHistoryValidator,
  READING_HISTORY_DEFAULT_LIMIT,
} from '#validators/list_reading_history'
import WebtoonAlreadyInListException from '#exceptions/webtoon_already_in_list_exception'
import ChaptersExceedTotalException from '#exceptions/chapters_exceed_total_exception'
import InvalidTagIdsException from '#exceptions/invalid_tag_ids_exception'

export default class UserListController {
  async index(ctx: HttpContext) {
    const { response } = ctx
    const user = await getCurrentUser(ctx)
    const entries = await UserWebtoon.query()
      .apply((scopes) => scopes.visible())
      .where('userId', user.id)
      .preload('tags', orderTagsByName)
      .orderBy('updatedAt', 'desc')
    return response.ok(await withNewChapterLikely(entries, await webtoonsOf(entries)))
  }

  /**
   * GET /api/user/list/to-read-this-week (roadmap etape 17) : les entrees
   * dont un nouveau chapitre est probablement paru (newChapterLikely),
   * triees par jour de parution (lundi d'abord) puis par titre. Route
   * dediee plutot qu'un parametre de filtre sur GET /api/user/list : pas de
   * validator de query a ajouter, et la liste complete garde une seule
   * forme de reponse.
   */
  async toReadThisWeek(ctx: HttpContext) {
    const { response } = ctx
    const user = await getCurrentUser(ctx)
    const entries = await UserWebtoon.query()
      .apply((scopes) => scopes.visible())
      .where('userId', user.id)
      .where('status', 'reading')
      .preload('tags', orderTagsByName)
    const serialized = await withNewChapterLikely(entries, await webtoonsOf(entries))
    const likely = serialized.filter((entry) => entry.newChapterLikely)
    likely.sort(
      (a, b) =>
        (a.webtoon.releaseDay ?? 7) - (b.webtoon.releaseDay ?? 7) ||
        a.webtoon.title.localeCompare(b.webtoon.title, 'fr')
    )
    return response.ok(likely)
  }

  async store(ctx: HttpContext) {
    const { request, response } = ctx
    const user = await getCurrentUser(ctx)
    const payload = await request.validateUsing(createUserWebtoonValidator)

    // Un webtoon en corbeille ne peut pas etre ajoute (404, comme un id
    // inconnu) : il faut d'abord le restaurer (roadmap etape 19).
    const webtoon = await Webtoon.query()
      .apply((scopes) => scopes.active())
      .where('id', payload.webtoonId)
      .firstOrFail()

    const alreadyInList = await UserWebtoon.query()
      .where('userId', user.id)
      .where('webtoonId', payload.webtoonId)
      .first()
    if (alreadyInList) {
      throw new WebtoonAlreadyInListException()
    }

    const chaptersRead = payload.chaptersRead ?? 0
    assertChaptersWithinTotal(chaptersRead, webtoon)

    const entry = await createWithReadingLog(
      {
        userId: user.id,
        webtoonId: payload.webtoonId,
        status: payload.status,
        chaptersRead,
        rating: payload.rating ?? null,
        comment: payload.comment ?? null,
        personalLink: payload.personalLink ?? null,
        startedAt: payload.startedAt ? DateTime.fromJSDate(payload.startedAt) : null,
        finishedAt: payload.finishedAt ? DateTime.fromJSDate(payload.finishedAt) : null,
      },
      payload.tagIds
    )

    await loadForResponse(entry)
    return response.created(await withNewChapterLikelyOne(entry))
  }

  async update(ctx: HttpContext) {
    const { params, request, response } = ctx
    const entry = await findOwnEntryOrFail(ctx, params.id)
    const payload = await request.validateUsing(updateUserWebtoonValidator)

    // Borne verifiee seulement si chaptersRead change reellement : une
    // entree deja au-dela du total (serie passee a "finished" apres coup)
    // reste modifiable (note, commentaire...) meme si le formulaire renvoie
    // la valeur inchangee.
    if (payload.chaptersRead !== undefined && payload.chaptersRead !== entry.chaptersRead) {
      const webtoon = await Webtoon.findOrFail(entry.webtoonId)
      assertChaptersWithinTotal(payload.chaptersRead, webtoon)
    }

    // Tous les champs sont optionnels dans le validator : seuls ceux
    // reellement envoyes sont appliques (voir la meme regle dans
    // webtoons_controller.ts#update). null est une valeur envoyee : elle
    // efface le champ (d'ou !== undefined et non un test de verite).
    const updated = await updateWithReadingLog(
      entry.id,
      {
        ...(payload.status !== undefined && { status: payload.status }),
        ...(payload.chaptersRead !== undefined && { chaptersRead: payload.chaptersRead }),
        ...(payload.rating !== undefined && { rating: payload.rating }),
        ...(payload.comment !== undefined && { comment: payload.comment }),
        ...(payload.personalLink !== undefined && { personalLink: payload.personalLink }),
        ...(payload.startedAt !== undefined && { startedAt: toDate(payload.startedAt) }),
        ...(payload.finishedAt !== undefined && { finishedAt: toDate(payload.finishedAt) }),
      },
      payload.tagIds
    )

    await loadForResponse(updated)
    return response.ok(await withNewChapterLikelyOne(updated))
  }

  async updateProgress(ctx: HttpContext) {
    const { params, request, response } = ctx
    const entry = await findOwnEntryOrFail(ctx, params.id)
    const payload = await request.validateUsing(updateProgressValidator)

    // Meme regle que update : valeur inchangee = pas de verification.
    // +1 : calcule et verifie sur la valeur lue sous verrou, jamais sur
    // celle affichee par le client ni sur celle lue plus haut (#117).
    const webtoon = await Webtoon.findOrFail(entry.webtoonId)
    const updated = await updateWithReadingLog(entry.id, (locked) => {
      const chaptersRead = 'increment' in payload ? locked.chaptersRead + 1 : payload.chaptersRead
      if (chaptersRead !== locked.chaptersRead) assertChaptersWithinTotal(chaptersRead, webtoon)
      return { chaptersRead }
    })

    await loadForResponse(updated)
    return response.ok(await withNewChapterLikelyOne(updated))
  }

  /**
   * Historique de progression d'une entree, du plus recent au plus ancien,
   * pagine ({ meta, data } au format du paginator Lucid).
   */
  async history(ctx: HttpContext) {
    const { params, request, response } = ctx
    const entry = await findOwnEntryOrFail(ctx, params.id)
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

  async destroy(ctx: HttpContext) {
    const { params, response } = ctx
    const entry = await findOwnEntryOrFail(ctx, params.id)
    await entry.delete()
    return response.noContent()
  }
}

/**
 * Entree visible de l'utilisateur courant : une entree dont le webtoon est
 * en corbeille repond 404 (roadmap etape 19), pour la lecture comme pour
 * l'ecriture ; elle revient a l'identique a la restauration.
 * "own" filtre sur l'utilisateur de la session (getCurrentUser, etape 24) :
 * l'id d'une entree d'un autre utilisateur repond 404, comme un id inconnu.
 */
async function findOwnEntryOrFail(ctx: HttpContext, id: string) {
  const user = await getCurrentUser(ctx)
  return UserWebtoon.query()
    .apply((scopes) => scopes.visible())
    .where('id', id)
    .where('userId', user.id)
    .firstOrFail()
}

/**
 * Tags d'une entree tries par nom sans casse, comme GET /api/user/tags.
 * Precharges en une requete pour toute la liste (preload Lucid : WHERE
 * user_webtoon_id IN (...), pas une requete par entree).
 */
function orderTagsByName(query: ModelQueryBuilderContract<typeof Tag>) {
  query.orderByRaw('lower(name) asc')
}

/** Relations renvoyees avec une entree seule (POST, PUT, PATCH). */
async function loadForResponse(entry: UserWebtoon) {
  await entry.load('webtoon')
  await entry.load('tags', orderTagsByName)
}

/**
 * tagIds ne doit contenir que des tags de l'utilisateur de l'entree (sinon
 * 422, InvalidTagIdsException). Verifie dans la transaction de l'ecriture
 * avec un verrou partage (FOR SHARE) : un tag ne peut pas etre supprime
 * entre la verification et l'insertion des associations (qui echouerait
 * sinon sur la cle etrangere, en 500).
 */
async function assertOwnTags(userId: string, tagIds: string[], trx: TransactionClientContract) {
  if (tagIds.length === 0) return
  const owned = await Tag.query({ client: trx })
    .where('userId', userId)
    .whereIn('id', tagIds)
    .select('id')
    .forShare()
  if (owned.length !== tagIds.length) {
    throw new InvalidTagIdsException()
  }
}

/**
 * Serialise les entrees (webtoon precharge) en ajoutant newChapterLikely
 * (services/new_chapter_likely.ts). Derniere progression = dernier
 * reading_logs de l'entree, sinon updated_at de l'entree (entree jamais
 * avancee depuis l'etape 14). Une seule requete groupee pour toute la liste.
 */
async function withNewChapterLikely(
  entries: UserWebtoon[],
  webtoons: Map<string, Webtoon | ListedWebtoon>
) {
  const lastLogs = new Map<string, DateTime>()
  if (entries.length > 0) {
    const rows: { user_webtoon_id: string; last_at: Date | string }[] = await db
      .from('reading_logs')
      .whereIn(
        'user_webtoon_id',
        entries.map((entry) => entry.id)
      )
      .groupBy('user_webtoon_id')
      .select('user_webtoon_id')
      .max('created_at as last_at')
    for (const row of rows) {
      const lastAt =
        row.last_at instanceof Date
          ? DateTime.fromJSDate(row.last_at)
          : DateTime.fromSQL(String(row.last_at))
      lastLogs.set(row.user_webtoon_id, lastAt)
    }
  }

  const now = DateTime.now()
  return entries.flatMap((entry) => {
    const webtoon = webtoons.get(entry.webtoonId)
    // Mise en corbeille entre les deux lectures : l'entree est deja masquee.
    if (!webtoon) return []
    return {
      ...entry.serialize(),
      webtoon,
      newChapterLikely: isNewChapterLikely(
        {
          status: entry.status,
          chaptersRead: entry.chaptersRead,
          chaptersTotal: webtoon.chaptersTotal,
          publicationStatus: webtoon.publicationStatus,
          releaseDay: webtoon.releaseDay,
          releaseFrequency: webtoon.releaseFrequency,
          lastProgressAt: lastLogs.get(entry.id) ?? entry.updatedAt,
        },
        now
      ),
    }
  })
}

/** Fiches des entrees visibles (services/catalogue_list.ts : pas de modeles). */
async function webtoonsOf(entries: UserWebtoon[]) {
  // Liens de lecture compris : routes reservees aux comptes connectes.
  const webtoons = await listWebtoons({
    ids: entries.map((entry) => entry.webtoonId),
    links: true,
  })
  return new Map(webtoons.map((webtoon) => [webtoon.id, webtoon]))
}

async function withNewChapterLikelyOne(entry: UserWebtoon) {
  const [serialized] = await withNewChapterLikely(
    [entry],
    new Map([[entry.webtoonId, entry.webtoon]])
  )
  return serialized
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

/**
 * POST : ligne 0 -> N si l'entree est creee avec N > 0 chapitres lus.
 * tagIds (etape 18) : associes dans la meme transaction.
 */
async function createWithReadingLog(
  attributes: UserWebtoonChanges & { userId: string },
  tagIds?: string[]
) {
  return db.transaction(async (trx) => {
    if (tagIds?.length) await assertOwnTags(attributes.userId, tagIds, trx)
    const entry = await UserWebtoon.create(attributes, { client: trx })
    if (tagIds?.length) await entry.related('tags').attach(tagIds)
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
 * changes peut etre une fonction de l'entree verrouillee, pour une valeur
 * qui depend de celle en base (+1). Une exception y annule la transaction.
 * tagIds (etape 18) : remplacement complet des tags de l'entree (sync),
 * undefined = inchanges, [] = aucun tag. Verifies juste apres la lecture
 * verrouillee, avant toute ecriture ; associations ecrites en dernier. Si
 * l'ensemble des tags change, updated_at de l'entree est mis a jour (tri
 * par updated_at de la liste), comme pour tout autre champ modifie.
 */
async function updateWithReadingLog(
  id: string,
  changes: UserWebtoonChanges | ((locked: UserWebtoon) => UserWebtoonChanges),
  tagIds?: string[]
) {
  return db.transaction(async (trx) => {
    const entry = await UserWebtoon.query({ client: trx }).where('id', id).forUpdate().firstOrFail()
    let tagsChanged = false
    if (tagIds !== undefined) {
      await assertOwnTags(entry.userId, tagIds, trx)
      const current = await trx
        .from('user_webtoon_tags')
        .where('user_webtoon_id', entry.id)
        .select('tag_id')
      const currentIds = new Set(current.map((row: { tag_id: string }) => row.tag_id))
      tagsChanged =
        currentIds.size !== tagIds.length || tagIds.some((tagId) => !currentIds.has(tagId))
    }

    const chaptersBefore = entry.chaptersRead
    entry.merge(typeof changes === 'function' ? changes(entry) : changes)
    const hasChanged = entry.$dirty.chaptersRead !== undefined

    // Seuls les tags changent : save() n'ecrirait rien (aucun champ sale),
    // on force donc updated_at.
    if (tagsChanged && !entry.$isDirty) entry.updatedAt = DateTime.now()
    await entry.save()
    if (hasChanged) {
      await ReadingLog.create(
        { userWebtoonId: entry.id, chaptersBefore, chaptersAfter: entry.chaptersRead },
        { client: trx }
      )
    }
    if (tagIds !== undefined && tagsChanged) {
      await entry.related('tags').sync(tagIds)
    }
    return entry
  })
}

/**
 * Borne chapters_read <= chapters_total, pour une serie terminee seulement
 * (decision de l'etape 17). Pour une serie ongoing, hiatus ou cancelled,
 * chapters_total = chapitres parus connus, purement informatif : le lecteur
 * peut le depasser (+1 sur un chapitre sorti avant la mise a jour du
 * catalogue). Le +1 n'ecrit jamais dans le catalogue (Phase 3 : le
 * catalogue est partage, la progression est personnelle).
 * Une serie qui passe ensuite a "finished" ne corrige pas les entrees deja
 * au-dela : leur prochaine modification de chapitres sera bornee.
 */
function assertChaptersWithinTotal(
  chaptersRead: number,
  webtoon: Pick<Webtoon, 'chaptersTotal' | 'publicationStatus'>
) {
  const { chaptersTotal } = webtoon
  if (
    webtoon.publicationStatus === 'finished' &&
    chaptersTotal !== null &&
    chaptersRead > chaptersTotal
  ) {
    throw new ChaptersExceedTotalException(chaptersRead, chaptersTotal)
  }
}

function toDate(value: Date | null) {
  return value === null ? null : DateTime.fromJSDate(value)
}
