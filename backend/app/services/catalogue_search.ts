import db from '@adonisjs/lucid/services/db'
import type { Infer } from '@vinejs/vine/types'
import type { GenreKind } from '#models/genre'
import type { OriginCountry } from '#models/webtoon'
import { closestWebtoons } from '#services/title_matcher'
import { listWebtoons } from '#services/catalogue_list'
import type { searchCatalogueValidator } from '#validators/search_catalogue'

/*
| Une page du catalogue, filtree et triee par PostgreSQL : le backend et le
| navigateur ne chargent plus toutes les fiches (5 Mo de page a 2 000 titres).
*/
export const CATALOGUE_PER_PAGE = 48

/** Apercu de la recherche du header. */
const PREVIEW_SIZE = 6

/** relevance : tri interne de l'apercu, jamais accepte dans l'adresse. */
export type CatalogueCriteria = Omit<Infer<typeof searchCatalogueValidator>, 'sort'> & {
  sort?: 'title' | 'recent' | 'chapters' | 'relevance'
}

export interface CatalogueOptions {
  genres: { slug: string; name: string; kind: GenreKind }[]
  countries: OriginCountry[]
}

/** Sans casse ni accents, comme fold() ci-dessous. */
const folded = (column: string) =>
  `regexp_replace(normalize(lower(${column}), NFD), '[\\u0300-\\u036f]', '', 'g')`

function foldedText(text: string) {
  const fold = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  return fold.replace(/[\\%_]/g, '\\$&')
}

const likePattern = (text: string) => `%${foldedText(text)}%`

/** Quelques fiches pendant la saisie, celles qui commencent par le texte d'abord. */
export function previewCatalogue(q: string, userId: string | null) {
  return searchCatalogue({ q, perPage: PREVIEW_SIZE, sort: 'relevance' }, userId)
}

/**
 * userId : compte connecte, pour le filtre de statut. null = visiteur.
 * Aucun resultat : seconde recherche parmi les titres proches (faute de
 * frappe), signalee par meta.approximate.
 */
export async function searchCatalogue(criteria: CatalogueCriteria, userId: string | null) {
  const exact = await searchPage(criteria, userId)
  if (!criteria.q || exact.meta.total > 0) return exact
  const close = await closestWebtoons(criteria.q)
  return close.length > 0 ? searchPage(criteria, userId, close) : exact
}

/** close : fiches retenues a la place de la recherche, dans cet ordre. */
async function searchPage(criteria: CatalogueCriteria, userId: string | null, close?: string[]) {
  const query = db.from('webtoons').whereNull('webtoons.deleted_at')

  if (close) {
    query.whereIn('webtoons.id', close)
  } else if (criteria.q) {
    const pattern = likePattern(criteria.q)
    query.where((search) => {
      for (const column of ['webtoons.title', 'webtoons.author', 'webtoons.artist']) {
        search.orWhereRaw(`${folded(column)} LIKE ?`, [pattern])
      }
      search.orWhereRaw(
        `EXISTS (SELECT 1 FROM webtoon_titles alt
                 WHERE alt.webtoon_id = webtoons.id AND ${folded('alt.title')} LIKE ?)`,
        [pattern]
      )
    })
  }
  if (criteria.author) {
    query.whereRaw(`${folded('webtoons.author')} LIKE ?`, [likePattern(criteria.author)])
  }
  // Genre, theme et public se cumulent (ET).
  for (const slug of [criteria.genre, criteria.theme, criteria.audience]) {
    if (!slug) continue
    query.whereRaw(
      `EXISTS (SELECT 1 FROM webtoon_genres JOIN genres ON genres.id = genre_id
               WHERE webtoon_id = webtoons.id AND genres.slug = ?)`,
      [slug]
    )
  }
  if (criteria.country) query.where('webtoons.origin_country', criteria.country)
  if (criteria.status && userId) {
    const entry = `SELECT 1 FROM user_webtoons WHERE webtoon_id = webtoons.id AND user_id = ?`
    if (criteria.status === 'none') query.whereRaw(`NOT EXISTS (${entry})`, [userId])
    else query.whereRaw(`EXISTS (${entry} AND status = ?)`, [userId, criteria.status])
  }

  const [{ total: count }] = await query.clone().count('* as total')
  const total = Number(count)
  const perPage = criteria.perPage ?? CATALOGUE_PER_PAGE
  const lastPage = Math.max(1, Math.ceil(total / perPage))
  // Page trop grande (lien ancien) : la derniere, plutot qu'une page vide.
  const page = Math.min(criteria.page ?? 1, lastPage)

  if (close) query.orderByRaw('array_position(?::uuid[], webtoons.id)', [close])
  if (!close && criteria.sort === 'relevance' && criteria.q) {
    // Titre qui commence par la saisie, puis un de ses mots ou un autre titre.
    const start = `${foldedText(criteria.q)}%`
    query.orderByRaw(
      `CASE WHEN ${folded('webtoons.title')} LIKE ? THEN 0
            WHEN ${folded('webtoons.title')} LIKE ? OR EXISTS (
              SELECT 1 FROM webtoon_titles alt
              WHERE alt.webtoon_id = webtoons.id AND ${folded('alt.title')} LIKE ?) THEN 1
            ELSE 2 END`,
      [start, `% ${start}`, start]
    )
  }
  if (criteria.sort === 'recent') query.orderBy('webtoons.created_at', 'desc')
  if (criteria.sort === 'chapters') query.orderByRaw('webtoons.chapters_total DESC NULLS LAST')
  const rows: { id: string }[] = await query
    .orderByRaw(folded('webtoons.title'))
    .orderBy('webtoons.id')
    .limit(perPage)
    .offset((page - 1) * perPage)
    .select('webtoons.id')

  const ids = rows.map((row) => row.id)
  const byId = new Map(
    (ids.length > 0 ? await listWebtoons({ ids, links: userId !== null }) : []).map((webtoon) => [
      webtoon.id,
      webtoon,
    ])
  )
  return {
    data: ids.flatMap((id) => byId.get(id) ?? []),
    meta: { total, page, perPage, lastPage, approximate: close !== undefined && total > 0 },
  }
}

/** Genres et pays presents dans le catalogue, pour les filtres. */
export async function catalogueOptions(): Promise<CatalogueOptions> {
  const genres: CatalogueOptions['genres'] = await db
    .from('genres')
    .whereRaw(
      `EXISTS (SELECT 1 FROM webtoon_genres JOIN webtoons ON webtoons.id = webtoon_id
               WHERE genre_id = genres.id AND deleted_at IS NULL)`
    )
    .orderBy('name', 'asc')
    .select('slug', 'name', 'kind')
  const countries: { origin_country: OriginCountry }[] = await db
    .from('webtoons')
    .whereNull('deleted_at')
    .whereNotNull('origin_country')
    .distinct('origin_country')
    .select('origin_country')
  return { genres, countries: countries.map((row) => row.origin_country).sort() }
}
