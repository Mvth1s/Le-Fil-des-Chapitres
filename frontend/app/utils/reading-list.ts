import { USER_WEBTOON_STATUSES, type UserWebtoon, type UserWebtoonStatus } from '~/types/user-webtoon'
import { normalizeSearch } from './search'
import { unreadCount } from './webtoon-details'

export type ReadingListSort =
  | 'title'
  | 'title-desc'
  | 'recent'
  | 'oldest'
  | 'rating'
  | 'rating-asc'
  | 'progress'
  | 'unread'

export interface ReadingListCriteria {
  search: string
  status: UserWebtoonStatus | '' // '' = tous
  genreId: string // '' = tous
  tagId: string // '' = tous
  minRating: number | null // null = toutes ; sinon les entrees sans note sont exclues
  sort: ReadingListSort
}

/*
 * Onglet de statut lu dans l'URL (?statut=reading), cible du raccourci
 * "Reprendre ma lecture" de l'application installee (roadmap etape 23).
 * Valeur absente, repetee ou inconnue : onglet "Tous".
 */
export const STATUS_QUERY_KEY = 'statut'

export function parseStatusQuery(value: unknown): UserWebtoonStatus | '' {
  return (USER_WEBTOON_STATUSES as readonly unknown[]).includes(value)
    ? (value as UserWebtoonStatus)
    : ''
}

// Recherche, filtres et tri choisis : gardes en memoire (useState) le temps
// de la visite, pour retrouver sa vue en revenant d'une fiche.
export const LIST_FILTERS_KEY = 'liste-filtres'

export interface ReadingListFilters {
  search: string
  genreFilter: string
  tagFilter: string
  // Chaine dans le select ('' = toutes les notes), convertie pour le filtre.
  minRatingFilter: string
  sort: ReadingListSort
}

export const emptyListFilters = (): ReadingListFilters => ({
  search: '',
  genreFilter: '',
  tagFilter: '',
  minRatingFilter: '',
  sort: 'title',
})

// Progression en fraction (0 a 1), null si le total est inconnu (null ou 0).
function progressOf(entry: UserWebtoon): number | null {
  const total = entry.webtoon.chaptersTotal
  return total ? entry.chaptersRead / total : null
}

// Compare deux valeurs numeriques (decroissant par defaut), null toujours en fin de liste.
function compareNullsLast(a: number | null, b: number | null, ascending = false): number {
  if (a === null) return b === null ? 0 : 1
  if (b === null) return -1
  return ascending ? a - b : b - a
}

// Fonction pure (testable sans Nuxt) : filtre puis trie la liste de lecture.
export function filterAndSortReadingList(
  entries: UserWebtoon[],
  criteria: ReadingListCriteria
): UserWebtoon[] {
  const query = normalizeSearch(criteria.search)
  const { minRating } = criteria

  const filtered = entries.filter((entry) => {
    if (
      query &&
      !normalizeSearch(entry.webtoon.title).includes(query) &&
      !normalizeSearch(entry.webtoon.author).includes(query)
    ) {
      return false
    }
    if (criteria.status && entry.status !== criteria.status) return false
    if (criteria.genreId && !entry.webtoon.genres.some((genre) => genre.id === criteria.genreId)) {
      return false
    }
    if (criteria.tagId && !entry.tags.some((tag) => tag.id === criteria.tagId)) return false
    if (minRating !== null && (entry.rating === null || entry.rating < minRating)) return false
    return true
  })

  const byTitle = (a: UserWebtoon, b: UserWebtoon) =>
    a.webtoon.title.localeCompare(b.webtoon.title, 'fr', { sensitivity: 'base' })

  // slice() : sort() trie en place. Egalite sur le critere principal : departage par titre A-Z.
  return filtered.slice().sort((a, b) => {
    switch (criteria.sort) {
      case 'title-desc':
        return byTitle(b, a)
      case 'recent':
        return b.createdAt.localeCompare(a.createdAt) || byTitle(a, b)
      case 'oldest':
        return a.createdAt.localeCompare(b.createdAt) || byTitle(a, b)
      case 'rating':
        return compareNullsLast(a.rating, b.rating) || byTitle(a, b)
      case 'rating-asc':
        return compareNullsLast(a.rating, b.rating, true) || byTitle(a, b)
      case 'progress':
        return compareNullsLast(progressOf(a), progressOf(b)) || byTitle(a, b)
      case 'unread':
        return compareNullsLast(unreadCount(a), unreadCount(b)) || byTitle(a, b)
      default:
        return byTitle(a, b)
    }
  })
}
