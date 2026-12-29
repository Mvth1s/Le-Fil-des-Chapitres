import type { LocationQuery } from 'vue-router'
import type { GenreKind, OriginCountry, Webtoon } from '~/types/webtoon'
import type { UserWebtoon } from '~/types/user-webtoon'

// Valeur speciale du filtre de statut : titres absents de la liste de lecture.
export const NOT_IN_LIST = 'none'

// Reponse de GET /api/catalogue (backend/app/controllers/catalogue_controller.ts).
export interface CataloguePage {
  data: Webtoon[]
  entries: Omit<UserWebtoon, 'webtoon'>[]
  options: {
    genres: { slug: string; name: string; kind: GenreKind }[]
    countries: OriginCountry[]
  }
  /** approximate : aucun titre exact, ce sont les plus proches. */
  meta: { total: number; page: number; perPage: number; lastPage: number; approximate?: boolean }
}

// Adresse de la page -> parametres de l'API. Tout l'etat vit dans l'adresse :
// il survit au rechargement, au bouton Precedent et au partage.
export const CATALOGUE_PARAMS = {
  q: 'q',
  auteur: 'author',
  genre: 'genre',
  theme: 'theme',
  public: 'audience',
  pays: 'country',
  statut: 'status',
  tri: 'sort',
  page: 'page',
} as const
export type CatalogueParam = keyof typeof CATALOGUE_PARAMS

export function queryValue(query: LocationQuery, name: string): string {
  const value = query[name]
  return typeof value === 'string' ? value : ''
}

export function catalogueQuery(query: LocationQuery): Record<string, string> {
  return Object.fromEntries(
    Object.entries(CATALOGUE_PARAMS)
      .map(([name, param]) => [param, queryValue(query, name)] as const)
      .filter(([, value]) => value !== '')
  )
}

const PAGE_KEY = 'catalogue:'

export function cataloguePageKey(query: Record<string, string>): string {
  return PAGE_KEY + new URLSearchParams(query).toString()
}

/** Pour relire ou oublier toutes les pages du catalogue gardees en memoire. */
export function isCataloguePageKey(key: string): boolean {
  return key.startsWith(PAGE_KEY)
}

/** Entrees de liste avec leur fiche, forme attendue par les cartes et le +1. */
export function catalogueEntries(
  page: Pick<CataloguePage, 'data' | 'entries'> | null | undefined
): UserWebtoon[] {
  if (!page) return []
  const byId = new Map(page.data.map((webtoon) => [webtoon.id, webtoon]))
  return page.entries.flatMap((entry) => {
    const webtoon = byId.get(entry.webtoonId)
    return webtoon ? [{ ...entry, webtoon }] : []
  })
}
