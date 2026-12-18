import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import Webtoon from '#models/webtoon'
import Genre from '#models/genre'
import type { WebtoonTitleLanguage } from '#models/webtoon_title'
import GenreNotFoundException from '#exceptions/genre_not_found_exception'
import { createWebtoonValidator } from '#validators/create_webtoon'
import { updateWebtoonValidator } from '#validators/update_webtoon'
import { checkDuplicateWebtoonValidator } from '#validators/check_duplicate_webtoon'
import { findPossibleDuplicates } from '#services/duplicate_finder'
import { normalizeTitle } from '#services/title_normalizer'
import { uniqueViolationErrors } from '#services/unique_violation'

export default class WebtoonsController {
  async index({ response }: HttpContext) {
    const webtoons = await Webtoon.query()
      .preload('genres')
      .preload('alternativeTitles', (query) => query.orderBy('title', 'asc'))
      .orderBy('title', 'asc')
    return response.ok(webtoons)
  }

  async show({ params, response }: HttpContext) {
    const webtoon = await Webtoon.query()
      .where('id', params.id)
      .preload('genres')
      .preload('alternativeTitles', (query) => query.orderBy('title', 'asc'))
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

  async store({ request, response }: HttpContext) {
    const payload = await request.validateUsing(createWebtoonValidator)
    const { genreIds, ...fields } = payload

    if (genreIds && genreIds.length > 0) {
      await assertGenresExist(genreIds)
    }

    const { alternativeTitles, ...webtoonFields } = fields

    // Transaction : le webtoon, ses genres et ses titres alternatifs sont
    // crees ensemble ou pas du tout.
    let webtoon: Webtoon
    try {
      webtoon = await db.transaction(async (trx) => {
        const created = await Webtoon.create(
          {
            title: webtoonFields.title,
            author: webtoonFields.author,
            description: webtoonFields.description ?? null,
            coverUrl: webtoonFields.coverUrl ?? null,
            chaptersTotal: webtoonFields.chaptersTotal ?? null,
            link: webtoonFields.link ?? null,
            publicationStatus: webtoonFields.publicationStatus ?? 'ongoing',
            releaseDay: webtoonFields.releaseDay ?? null,
            releaseFrequency: webtoonFields.releaseFrequency ?? null,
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
    const webtoon = await Webtoon.findOrFail(params.id)

    const payload = await request.validateUsing(updateWebtoonValidator, {
      meta: { webtoonId: params.id },
    })
    const { genreIds, alternativeTitles, ...fields } = payload

    if (genreIds && genreIds.length > 0) {
      await assertGenresExist(genreIds)
    }

    // title/author sont obligatoires dans le validator, toujours presents.
    // Les autres champs sont optionnels : seuls ceux reellement envoyes
    // sont appliques, pour ne pas ecraser silencieusement une valeur
    // existante par null quand le payload ne les mentionne pas.
    webtoon.merge({
      title: fields.title,
      author: fields.author,
      ...(fields.description !== undefined && { description: fields.description }),
      ...(fields.coverUrl !== undefined && { coverUrl: fields.coverUrl }),
      ...(fields.chaptersTotal !== undefined && { chaptersTotal: fields.chaptersTotal }),
      ...(fields.link !== undefined && { link: fields.link }),
      ...(fields.publicationStatus !== undefined && {
        publicationStatus: fields.publicationStatus,
      }),
      ...(fields.releaseDay !== undefined && { releaseDay: fields.releaseDay }),
      ...(fields.releaseFrequency !== undefined && { releaseFrequency: fields.releaseFrequency }),
    })

    try {
      await db.transaction(async (trx) => {
        webtoon.useTransaction(trx)
        await webtoon.save()

        // genreIds absent du payload : on ne touche pas aux genres existants.
        // genreIds present (meme vide) : on remplace l'association complete.
        if (genreIds !== undefined) {
          await webtoon.related('genres').sync(genreIds)
        }

        // Meme convention pour alternativeTitles : absent = inchange, present
        // (meme vide) = remplacement complet de la liste.
        if (alternativeTitles !== undefined) {
          await webtoon.related('alternativeTitles').query().delete()
          const titles = dedupeAlternativeTitles(webtoon.title, alternativeTitles)
          if (titles.length > 0) {
            await webtoon.related('alternativeTitles').createMany(titles)
          }
        }
      })
    } catch (error) {
      const body = uniqueViolationErrors(error)
      if (body) return response.unprocessableEntity(body)
      throw error
    }

    await loadRelations(webtoon)
    return response.ok(webtoon)
  }

  async destroy({ params, response }: HttpContext) {
    const webtoon = await Webtoon.findOrFail(params.id)
    await webtoon.delete()
    return response.noContent()
  }
}

async function loadRelations(webtoon: Webtoon) {
  await webtoon.load((loader) => {
    loader.load('genres').load('alternativeTitles', (query) => query.orderBy('title', 'asc'))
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
