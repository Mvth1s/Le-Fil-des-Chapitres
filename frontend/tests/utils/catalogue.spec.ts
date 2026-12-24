import { describe, expect, it } from 'vitest'
import { filterAndSortWebtoons, type CatalogueCriteria } from '~/utils/catalogue'
import type { Webtoon } from '~/types/webtoon'
import type { UserWebtoonStatus } from '~/types/user-webtoon'

const fantasy = { id: 'g1', name: 'Fantasy', slug: 'fantasy', kind: 'genre' as const }
const romance = { id: 'g2', name: 'Romance', slug: 'romance', kind: 'genre' as const }

function webtoon(over: Partial<Webtoon> & Pick<Webtoon, 'id' | 'title'>): Webtoon {
  return {
    author: 'Auteur',
    description: null,
    coverUrl: null,
    chaptersTotal: null,
    publicationStatus: 'ongoing',
    releaseDay: null,
    releaseFrequency: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    genres: [],
    ...over,
  }
}

const a = webtoon({
  id: 'a',
  title: 'Zebre',
  author: 'Hélène Martin',
  chaptersTotal: 50,
  createdAt: '2026-03-01T00:00:00.000Z',
  genres: [fantasy],
})
const b = webtoon({
  id: 'b',
  title: "L'Élève",
  author: 'Paul',
  chaptersTotal: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  genres: [romance],
})
const c = webtoon({
  id: 'c',
  title: 'Ecole',
  author: 'Paul',
  chaptersTotal: 200,
  createdAt: '2026-02-01T00:00:00.000Z',
  genres: [fantasy, romance],
})
const all = [a, b, c]

const base: CatalogueCriteria = { search: '', genreId: '', themeId: '', audienceId: '', country: '', status: '', author: '', sort: 'title' }
const statuses = new Map<string, UserWebtoonStatus>([
  ['a', 'reading'],
  ['c', 'completed'],
])

function run(criteria: Partial<CatalogueCriteria>, list = all) {
  return filterAndSortWebtoons(list, { ...base, ...criteria }, statuses).map((w) => w.id)
}

describe('filterAndSortWebtoons', () => {
  it('renvoie tout quand les criteres sont vides', () => {
    expect(run({}).sort()).toEqual(['a', 'b', 'c'])
  })

  it('recherche dans le titre sans tenir compte de la casse ni des accents', () => {
    expect(run({ search: 'ELEVE' })).toEqual(['b'])
    expect(run({ search: 'école' })).toEqual(['c'])
  })

  it('recherche aussi dans l auteur', () => {
    expect(run({ search: 'helene' })).toEqual(['a'])
  })

  it('recherche dans les titres alternatifs sans casse ni accents', () => {
    const alt = webtoon({
      id: 'alt',
      title: 'Solo Leveling',
      alternativeTitles: [
        {
          id: 't1',
          webtoonId: 'alt',
          title: 'Le Héros Solitaire',
          language: 'fr',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    })
    expect(run({ search: 'HEROS SOLI' }, [...all, alt])).toEqual(['alt'])
    // Webtoon sans alternativeTitles (liste de lecture) : pas d'erreur.
    expect(run({ search: 'heros' })).toEqual([])
  })

  it('filtre par genre', () => {
    expect(run({ genreId: 'g2' })).toEqual(['c', 'b'])
  })

  it('filtre par statut de lecture', () => {
    expect(run({ status: 'reading' })).toEqual(['a'])
  })

  it("filtre 'none' : titres absents de la liste", () => {
    expect(run({ status: 'none' })).toEqual(['b'])
  })

  it('filtre par auteur exact', () => {
    expect(run({ author: 'Paul' })).toEqual(['c', 'b'])
    expect(run({ author: 'Pau' })).toEqual([])
  })

  it('combine les filtres', () => {
    expect(run({ author: 'Paul', genreId: 'g1' })).toEqual(['c'])
    expect(run({ author: 'Paul', genreId: 'g2', status: 'none', search: 'eleve' })).toEqual(['b'])
    expect(run({ author: 'Paul', status: 'reading' })).toEqual([])
  })

  it('trie par titre en francais en ignorant les accents', () => {
    const e1 = webtoon({ id: 'e1', title: 'Été' })
    const e2 = webtoon({ id: 'e2', title: 'Etoile' })
    const f = webtoon({ id: 'f', title: 'Fleur' })
    const d = webtoon({ id: 'd', title: 'Dune' })
    expect(run({ sort: 'title' }, [f, e2, d, e1])).toEqual(['d', 'e1', 'e2', 'f'])
  })

  it('trie par date de creation decroissante', () => {
    expect(run({ sort: 'recent' })).toEqual(['a', 'c', 'b'])
  })

  it('trie par nombre de chapitres decroissant, null en fin', () => {
    const n = webtoon({ id: 'n', title: 'N', chaptersTotal: null })
    expect(run({ sort: 'chapters' }, [b, a, n, c])).toEqual(['c', 'a', 'b', 'n'])
  })

  it('departage par titre les egalites du tri recent', () => {
    const date = '2026-05-01T00:00:00.000Z'
    const z = webtoon({ id: 'z', title: 'Zinnia', createdAt: date })
    const e = webtoon({ id: 'e', title: 'Écho', createdAt: date })
    const f = webtoon({ id: 'f', title: 'Fable', createdAt: date })
    expect(run({ sort: 'recent' }, [z, f, e])).toEqual(['e', 'f', 'z'])
  })

  it('departage par titre les egalites du tri chapters, y compris entre null', () => {
    const z = webtoon({ id: 'z', title: 'Zinnia', chaptersTotal: 10 })
    const e = webtoon({ id: 'e', title: 'Écho', chaptersTotal: 10 })
    const zn = webtoon({ id: 'zn', title: 'Zeste', chaptersTotal: null })
    const en = webtoon({ id: 'en', title: 'Étoile', chaptersTotal: null })
    expect(run({ sort: 'chapters' }, [zn, z, en, e])).toEqual(['e', 'z', 'en', 'zn'])
  })

  it('ne modifie pas le tableau d entree', () => {
    const input = [a, b, c]
    run({ sort: 'recent', genreId: 'g1' }, input)
    expect(input).toEqual([a, b, c])
  })
})

describe('filterAndSortWebtoons : theme, public, pays et artiste', () => {
  const murim = { id: 't1', name: 'Murim', slug: 'murim', kind: 'theme' as const }
  const list = [
    webtoon({ id: 'kr', title: 'A', originCountry: 'KR', genres: [fantasy, murim] }),
    webtoon({ id: 'cn', title: 'B', originCountry: 'CN', genres: [fantasy], artist: 'Dong Li' }),
  ]

  it('genre et theme se cumulent', () => {
    expect(run({ genreId: 'g1' }, list)).toEqual(['kr', 'cn'])
    expect(run({ genreId: 'g1', themeId: 't1' }, list)).toEqual(['kr'])
    expect(run({ genreId: 'g2', themeId: 't1' }, list)).toEqual([])
  })

  it('pays, et recherche par artiste', () => {
    expect(run({ country: 'CN' }, list)).toEqual(['cn'])
    expect(run({ search: 'dong' }, list)).toEqual(['cn'])
  })
})
