import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import type { RelationQueryBuilderContract } from '@adonisjs/lucid/types/relations'
import db from '@adonisjs/lucid/services/db'
import Webtoon from '#models/webtoon'
import Genre, { orderGenres } from '#models/genre'
import type WebtoonLink from '#models/webtoon_link'
import type { LinkLanguage } from '#models/webtoon_link'
import type { WebtoonTitleLanguage } from '#models/webtoon_title'
import GenreNotFoundException from '#exceptions/genre_not_found_exception'
import RestoreTitleTakenException from '#exceptions/restore_title_taken_exception'
import LocalCoverNotAllowedException from '#exceptions/local_cover_not_allowed_exception'
import { createWebtoonValidator } from '#validators/create_webtoon'
import { updateWebtoonValidator } from '#validators/update_webtoon'
import { checkDuplicateWebtoonValidator } from '#validators/check_duplicate_webtoon'
import { findPossibleDuplicates } from '#services/duplicate_finder'
import { normalizeTitle } from '#services/title_normalizer'
import { uniqueViolationErrors } from '#services/unique_violation'
import { deleteLocalCover, isLocalCoverUrl } from '#services/cover_storage'
import { isNormalizedTitleTaken, isTitleInTrash } from '#validators/webtoon_title_rules'
import { canManageCatalogue } from '#services/catalogue_permissions'
import { hasValidSession } from '#services/user_session'
import { getCurrentUser } from '#services/current_user'

export default class WebtoonsController {
  /**
   * index et show sont publics. Sans session, les liens de lecture ne sont
   * pas charges, donc jamais renvoyes : ils menent vers des sites tiers
   * (choix de Mvth1s, 24/12/2026).
   */
  async index(ctx: HttpContext) {
    const { response } = ctx
    const signedIn = await hasValidSession(ctx)
    const webtoons = await Webtoon.query()
      .apply((scopes) => scopes.active())
      .preload('genres', orderGenres)
      .preload('alternativeTitles', (query) => query.orderBy('title', 'asc'))
      .if(signedIn, (query) => query.preload('links', orderLinks))
      .orderBy('title', 'asc')
    // Resumes reserves a la fiche : la moitie du poids de la liste.
    return response.ok(
      webtoons.map((webtoon) =>
        webtoon.serialize({ fields: { omit: ['descriptionFr', 'descriptionEn'] } })
      )
    )
  }

  async show(ctx: HttpContext) {
    const { params, response } = ctx
    const signedIn = await hasValidSession(ctx)
    const webtoon = await Webtoon.query()
      .apply((scopes) => scopes.active())
      .where('id', params.id)
      .preload('genres', orderGenres)
      .preload('alternativeTitles', (query) => query.orderBy('title', 'asc'))
      .if(signedIn, (query) => query.preload('links', orderLinks))
      .firstOrFail()
    return response.ok(webtoon)
  }

  /**
   * GET /api/webtoons/check-duplicate?title=&excludeId= (roadmap etape 16).
   * Alimente l'alerte non bloquante du formulaire : renvoie au plus 5
   * webtoons dont un titre est egal ou proche, sans casse ni accents.
   */
  async checkDuplicate({ request, response }: HttpContext) {
    const { title, excludeId } = await request.validateUsing(checkDuplicateWebtoonValidator)
    return response.ok(await findPossibleDuplicates(title, excludeId))
  }

  /**
   * Ouvert a tout compte connecte (roadmap etape 25). created_by retient
   * l'auteur de la fiche : il peut envoyer sa couverture pendant 15 minutes
   * (services/catalogue_permissions.ts), rien de plus.
   */
  async store(ctx: HttpContext) {
    const { request, response } = ctx
    const user = await getCurrentUser(ctx)
    const payload = await request.validateUsing(createWebtoonValidator)
    const { genreIds, ...fields } = payload

    if (genreIds && genreIds.length > 0) {
      await assertGenresExist(genreIds)
    }

    const { alternativeTitles, links, ...webtoonFields } = fields

    // Un titre en corbeille ne se recree pas : l'admin ne pourrait plus
    // restaurer l'ancienne fiche (409). Lui peut le faire, en connaissance
    // de cause. Meme regle qu'a l'import (services/data_import.ts).
    if (!canManageCatalogue(user)) {
      const titles = [webtoonFields.title, ...(alternativeTitles ?? []).map(({ title }) => title)]
      for (const title of titles) {
        if (await isTitleInTrash(db, title)) {
          return response.unprocessableEntity({
            errors: [
              {
                message:
                  "Ce webtoon est dans la corbeille : seul l'administrateur peut le restaurer.",
                rule: 'trashed',
                field: 'title',
              },
            ],
          })
        }
      }
    }

    // Transaction : le webtoon, ses genres et ses titres alternatifs sont
    // crees ensemble ou pas du tout.
    let webtoon: Webtoon
    try {
      webtoon = await db.transaction(async (trx) => {
        const created = await Webtoon.create(
          {
            title: webtoonFields.title,
            author: webtoonFields.author,
            descriptionFr: webtoonFields.descriptionFr ?? null,
            descriptionEn: webtoonFields.descriptionEn ?? null,
            mangaupdatesId: webtoonFields.mangaupdatesId ?? null,
            mangadexId: webtoonFields.mangadexId ?? null,
            coverUrl: webtoonFields.coverUrl ?? null,
            chaptersTotal: webtoonFields.chaptersTotal ?? null,
            artist: webtoonFields.artist ?? null,
            originCountry: webtoonFields.originCountry ?? null,
            releaseStart: webtoonFields.releaseStart ?? null,
            releaseEnd: webtoonFields.releaseEnd ?? null,
            latestChapterFr: webtoonFields.latestChapterFr ?? null,
            latestChapterEn: webtoonFields.latestChapterEn ?? null,
            publicationStatus: webtoonFields.publicationStatus ?? 'ongoing',
            releaseDay: webtoonFields.releaseDay ?? null,
            releaseFrequency: webtoonFields.releaseFrequency ?? null,
            createdBy: user.id,
          },
          { client: trx }
        )

        if (genreIds && genreIds.length > 0) {
          await created.related('genres').sync(genreIds)
        }
        const titles = dedupeAlternativeTitles(created.title, alternativeTitles ?? [])
        if (titles.length > 0) {
          await created.related('alternativeTitles').createMany(titles)
        }
        await created.related('links').createMany(withPosition(links ?? []))
        return created
      })
    } catch (error) {
      const body = uniqueViolationErrors(error)
      if (body) return response.unprocessableEntity(body)
      throw error
    }

    await loadRelations(webtoon)
    return response.created(webtoon)
  }

  async update({ params, request, response }: HttpContext) {
    // Un webtoon en corbeille n'est pas modifiable (404) : il faut d'abord
    // le restaurer. Verifie aussi avant la validation (qui interroge la base).
    await findActiveOrFail(params.id)

    const payload = await request.validateUsing(updateWebtoonValidator, {
      meta: { webtoonId: params.id },
    })
    const { genreIds, alternativeTitles, links, ...fields } = payload

    if (genreIds && genreIds.length > 0) {
      await assertGenresExist(genreIds)
    }

    // title/author sont obligatoires dans le validator, toujours presents.
    // Les autres champs sont optionnels : seuls ceux reellement envoyes
    // sont appliques, pour ne pas ecraser silencieusement une valeur
    // existante par null quand le payload ne les mentionne pas.
    const changes = {
      title: fields.title,
      author: fields.author,
      ...(fields.descriptionFr !== undefined && { descriptionFr: fields.descriptionFr }),
      ...(fields.descriptionEn !== undefined && { descriptionEn: fields.descriptionEn }),
      ...(fields.mangaupdatesId !== undefined && { mangaupdatesId: fields.mangaupdatesId }),
      ...(fields.mangadexId !== undefined && { mangadexId: fields.mangadexId }),
      ...(fields.coverUrl !== undefined && { coverUrl: fields.coverUrl }),
      ...(fields.chaptersTotal !== undefined && { chaptersTotal: fields.chaptersTotal }),
      ...(fields.artist !== undefined && { artist: fields.artist }),
      ...(fields.originCountry !== undefined && { originCountry: fields.originCountry }),
      ...(fields.releaseStart !== undefined && { releaseStart: fields.releaseStart }),
      ...(fields.releaseEnd !== undefined && { releaseEnd: fields.releaseEnd }),
      ...(fields.latestChapterFr !== undefined && { latestChapterFr: fields.latestChapterFr }),
      ...(fields.latestChapterEn !== undefined && { latestChapterEn: fields.latestChapterEn }),
      ...(fields.publicationStatus !== undefined && {
        publicationStatus: fields.publicationStatus,
      }),
      ...(fields.releaseDay !== undefined && { releaseDay: fields.releaseDay }),
      ...(fields.releaseFrequency !== undefined && { releaseFrequency: fields.releaseFrequency }),
    }

    let webtoon: Webtoon
    let previousCoverUrl: string | null = null
    try {
      webtoon = await db.transaction(async (trx) => {
        // Ligne verrouillee (meme verrou que l'envoi de couverture,
        // CoversController#store) : la couverture actuelle est lue ici, un
        // envoi simultane passe avant ou apres, jamais au milieu. 404 si le
        // webtoon est parti en corbeille entre-temps.
        const locked = await Webtoon.query({ client: trx })
          .apply((scopes) => scopes.active())
          .where('id', params.id)
          .forUpdate()
          .firstOrFail()
        previousCoverUrl = locked.coverUrl

        // Couverture envoyee (roadmap etape 21) : le chemin local n'est
        // accepte que s'il est deja celui du webtoon (formulaire renvoye tel
        // quel). Une nouvelle couverture locale passe par
        // POST /api/webtoons/:id/cover.
        if (isLocalCoverUrl(fields.coverUrl) && fields.coverUrl !== previousCoverUrl) {
          throw new LocalCoverNotAllowedException()
        }

        locked.merge(changes)
        await locked.save()

        // genreIds absent du payload : on ne touche pas aux genres existants.
        // genreIds present (meme vide) : on remplace l'association complete.
        if (genreIds !== undefined) {
          await locked.related('genres').sync(genreIds)
        }

        // Meme convention pour alternativeTitles : absent = inchange, present
        // (meme vide) = remplacement complet de la liste.
        if (alternativeTitles !== undefined) {
          await locked.related('alternativeTitles').query().delete()
          const titles = dedupeAlternativeTitles(locked.title, alternativeTitles)
          if (titles.length > 0) {
            await locked.related('alternativeTitles').createMany(titles)
          }
        }
        // Meme convention pour links.
        if (links !== undefined) {
          await locked.related('links').query().delete()
          await locked.related('links').createMany(withPosition(links))
        }
        return locked
      })
    } catch (error) {
      const body = uniqueViolationErrors(error)
      if (body) return response.unprocessableEntity(body)
      throw error
    }

    // Couverture locale remplacee (URL externe) : son fichier est supprime,
    // apres la validation de la transaction seulement.
    if (webtoon.coverUrl !== previousCoverUrl) await deleteLocalCover(previousCoverUrl)

    await loadRelations(webtoon)
    return response.ok(webtoon)
  }

  /**
   * Suppression douce (roadmap etape 19) : le webtoon part en corbeille
   * (deleted_at), rien n'est supprime. Ses entrees de liste, leur
   * historique, leurs tags et ses titres alternatifs restent en base,
   * masques partout, et reviennent a l'identique a la restauration.
   * Suppression definitive : DELETE /api/trash/:id ou purge apres 30 jours.
   * Un webtoon deja en corbeille repond 404, comme un id inconnu.
   * Une couverture envoyee est gardee (restauration possible) ; son fichier
   * part avec la suppression definitive (TrashController, services/trash.ts).
   */
  async destroy({ params, response }: HttpContext) {
    const webtoon = await findActiveOrFail(params.id)
    // UPDATE cible plutot que save() : updated_at reste inchange, la fiche
    // revient a l'identique a la restauration. whereNull : deux suppressions
    // simultanees ne reecrivent pas la date de mise en corbeille.
    await Webtoon.query()
      .where('id', webtoon.id)
      .whereNull('deleted_at')
      .update({ deleted_at: DateTime.now().toJSDate() })
    return response.noContent()
  }

  /**
   * POST /api/webtoons/:id/restore (roadmap etape 19). 404 si le webtoon
   * n'est pas en corbeille (inconnu, deja actif, ou supprime
   * definitivement entre-temps). 409 si l'un de ses titres (principal ou
   * alternatif, forme normalisee) appartient desormais a un webtoon actif.
   *
   * Ligne verrouillee (FOR UPDATE) : une suppression definitive simultanee
   * (TrashController#destroy, meme verrou) passe avant ou apres, jamais au
   * milieu. Le titre exact est en plus garanti par l'index unique partiel :
   * une creation concurrente du meme titre fait echouer l'UPDATE (23505),
   * traduit en 409 lui aussi.
   */
  async restore({ params, response }: HttpContext) {
    let restored: Webtoon
    let restoringTitle = ''
    try {
      restored = await db.transaction(async (trx) => {
        const webtoon = await Webtoon.query({ client: trx })
          .apply((scopes) => scopes.trashed())
          .where('id', params.id)
          .forUpdate()
          .firstOrFail()
        restoringTitle = webtoon.title
        await webtoon.load('alternativeTitles')

        for (const title of [webtoon.title, ...webtoon.alternativeTitles.map((t) => t.title)]) {
          if (await isNormalizedTitleTaken(db, title, webtoon.id)) {
            throw new RestoreTitleTakenException(title)
          }
        }

        // Meme UPDATE cible que destroy : updated_at inchange.
        await Webtoon.query({ client: trx }).where('id', webtoon.id).update({ deleted_at: null })
        webtoon.deletedAt = null
        return webtoon
      })
    } catch (error) {
      if (uniqueViolationErrors(error)) throw new RestoreTitleTakenException(restoringTitle)
      throw error
    }

    await loadRelations(restored)
    return response.ok(restored)
  }
}

function orderLinks(query: RelationQueryBuilderContract<typeof WebtoonLink, any>) {
  query.orderBy('position', 'asc')
}

/** Ordre recu = ordre affiche, le premier est le lien principal. */
function withPosition(links: { url: string; language: LinkLanguage }[]) {
  return links.map((link, position) => ({ ...link, position }))
}

/** Webtoon actif (hors corbeille) ou 404. */
function findActiveOrFail(id: string) {
  return Webtoon.query()
    .apply((scopes) => scopes.active())
    .where('id', id)
    .firstOrFail()
}

async function loadRelations(webtoon: Webtoon) {
  await webtoon.load((loader) => {
    loader
      .load('genres', orderGenres)
      .load('alternativeTitles', (query) => query.orderBy('title', 'asc'))
      .load('links', orderLinks)
  })
}

/**
 * Doublons au sein d'un meme webtoon : ignores sans erreur (choix de
 * l'etape 16, la saisie reste tolerante). Un titre alternatif egal au
 * titre principal, ou a un titre alternatif deja retenu, une fois
 * normalise, est simplement ecarte ; la premiere occurrence gagne.
 */
function dedupeAlternativeTitles(
  mainTitle: string,
  titles: { title: string; language: WebtoonTitleLanguage }[]
) {
  const seen = new Set([normalizeTitle(mainTitle)])
  return titles.filter(({ title }) => {
    const normalized = normalizeTitle(title)
    if (seen.has(normalized)) return false
    seen.add(normalized)
    return true
  })
}

/**
 * Les FK de webtoon_genres empechent d'associer un genre inexistant, mais
 * l'erreur SQL brute serait une 500 peu comprehensible. On verifie donc en
 * amont pour renvoyer une erreur explicite.
 */
async function assertGenresExist(genreIds: string[]) {
  const found = await Genre.query().whereIn('id', genreIds)
  if (found.length !== genreIds.length) {
    const foundIds = new Set(found.map((genre) => genre.id))
    const missing = genreIds.filter((id) => !foundIds.has(id))
    throw new GenreNotFoundException(missing)
  }
}
