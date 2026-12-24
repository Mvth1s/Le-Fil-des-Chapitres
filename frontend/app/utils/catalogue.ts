import type { OriginCountry, Webtoon } from '~/types/webtoon'
import type { UserWebtoonStatus } from '~/types/user-webtoon'
import { normalizeSearch } from './search'

export type CatalogueSort = 'title' | 'recent' | 'chapters'

// Valeur speciale du filtre de statut : titres absents de la liste de lecture.
export const NOT_IN_LIST = 'none'

export interface CatalogueCriteria {
  search: string
  genreId: string // '' = tous
  themeId: string // '' = tous
  audienceId: string // '' = tous
  country: OriginCountry | '' // '' = tous
  status: UserWebtoonStatus | typeof NOT_IN_LIST | '' // '' = tous
  author: string // '' = tous
  sort: CatalogueSort
}

// Fonction pure (testable sans Nuxt) : filtre puis trie le catalogue.
// statusByWebtoonId : statut de lecture de chaque webtoon present dans la liste.
export function filterAndSortWebtoons(
  webtoons: Webtoon[],
  criteria: CatalogueCriteria,
  statusByWebtoonId: Map<string, UserWebtoonStatus>
): Webtoon[] {
  const query = normalizeSearch(criteria.search)

  const filtered = webtoons.filter((webtoon) => {
    // Titre principal, auteur, artiste et titres alternatifs (roadmap etape 16).
    if (
      query &&
      ![webtoon.title, webtoon.author, webtoon.artist ?? '', ...(webtoon.alternativeTitles ?? []).map((t) => t.title)].some(
        (text) => normalizeSearch(text).includes(query)
      )
    ) {
      return false
    }
    // Genre, theme et public se cumulent (ET).
    const wanted = [criteria.genreId, criteria.themeId, criteria.audienceId].filter(Boolean)
    if (!wanted.every((id) => webtoon.genres.some((genre) => genre.id === id))) {
      return false
    }
    if (criteria.country && webtoon.originCountry !== criteria.country) {
      return false
    }
    if (criteria.author && webtoon.author !== criteria.author) {
      return false
    }
    if (criteria.status) {
      const status = statusByWebtoonId.get(webtoon.id)
      if (criteria.status === NOT_IN_LIST ? status !== undefined : status !== criteria.status) {
        return false
      }
    }
    return true
  })

  // slice() : sort() trie en place, on ne modifie pas le tableau d'entree.
  const byTitle = (a: Webtoon, b: Webtoon) =>
    a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' })

  // En cas d'egalite sur le critere principal, on departage par titre.
  return filtered.slice().sort((a, b) => {
    if (criteria.sort === 'recent') {
      return b.createdAt.localeCompare(a.createdAt) || byTitle(a, b)
    }
    if (criteria.sort === 'chapters') {
      // null en fin de liste, puis ordre decroissant (les plus longs d'abord).
      if (a.chaptersTotal === null) return b.chaptersTotal === null ? byTitle(a, b) : 1
      if (b.chaptersTotal === null) return -1
      return b.chaptersTotal - a.chaptersTotal || byTitle(a, b)
    }
    return byTitle(a, b)
  })
}
