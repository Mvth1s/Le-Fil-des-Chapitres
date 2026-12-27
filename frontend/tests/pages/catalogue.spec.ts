import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import CataloguePage from '~/pages/catalogue/index.vue'
import type { Webtoon } from '~/types/webtoon'
import type { UserWebtoon } from '~/types/user-webtoon'
import { TEST_USER } from '../setup'

const WEBTOON: Webtoon = {
  id: 'webtoon-1',
  title: 'Solo Leveling',
  author: 'Chugong',
  coverUrl: null,
  chaptersTotal: 200,
  publicationStatus: 'ongoing',
  releaseDay: null,
  releaseFrequency: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  genres: [],
}

const WEBTOON_2: Webtoon = {
  ...WEBTOON,
  id: 'webtoon-2',
  title: 'True Beauty',
  author: 'Yaongyi',
  genres: [{ id: 'genre-romance', name: 'Romance', slug: 'romance', kind: 'genre' }],
}
const WEBTOON_1_ACTION: Webtoon = {
  ...WEBTOON,
  genres: [{ id: 'genre-action', name: 'Action', slug: 'action', kind: 'genre' }],
}

// Donnees renvoyees par useFetch, modifiables par test (vi.hoisted : la
// fabrique de mockNuxtImport est remontee en tete de fichier).
const fetched = vi.hoisted(() => ({
  catalogue: [] as Webtoon[],
  list: [] as UserWebtoon[],
  total: undefined as number | undefined,
  lastPage: 1,
  approximate: false,
}))

// useFetch remplace : le serveur filtre et pagine, la page affiche ce qu'il
// renvoie. query : parametres envoyes a l'API.
const request = vi.hoisted(() => ({ query: null as null | { value: Record<string, string> }, key: null as null | { value: string } }))
mockNuxtImport('useFetch', () => (_url: string, options: { query: { value: Record<string, string> }; key: { value: string } }) => {
  request.query = options.query
  request.key = options.key
  return Promise.resolve({
    data: ref({
      data: fetched.catalogue,
      entries: fetched.list,
      options: {
        genres: [
          { slug: 'action', name: 'Action', kind: 'genre' },
          { slug: 'romance', name: 'Romance', kind: 'genre' },
        ],
        countries: ['KR'],
      },
      meta: { total: fetched.total ?? fetched.catalogue.length, page: 1, perPage: 48, lastPage: fetched.lastPage, approximate: fetched.approximate },
    }),
    status: ref('success'),
    error: ref(null),
    refresh: vi.fn(),
  })
})

// $fetch (PATCH du +1) : auto-import Nuxt remplace, aucune requete reseau.
const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
mockNuxtImport('$fetch', () => fetchMock)

beforeEach(() => {
  fetched.catalogue = [WEBTOON]
  fetched.list = []
  fetched.total = undefined
  fetched.lastPage = 1
  fetched.approximate = false
  fetchMock.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

type Wrapper = VueWrapper

function searchInput(wrapper: Wrapper) {
  return wrapper.find<HTMLInputElement>('section.filters input[type="search"]')
}

describe('page catalogue : recherche et ?q=', () => {
  it('le libelle du champ mentionne les titres alternatifs', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue' })
    expect(wrapper.get('label[for="catalogue-search"]').text()).toBe(
      'Rechercher par titre, titre alternatif, auteur ou artiste'
    )
  })

  it('annonce les titres proches quand aucun titre exact ne correspond', async () => {
    const exact = await mountSuspended(CataloguePage, { route: '/catalogue?q=solo' })
    expect(exact.find('.approximate').exists()).toBe(false)
    fetched.approximate = true
    const close = await mountSuspended(CataloguePage, { route: '/catalogue?q=sollo' })
    expect(close.get('.approximate').text()).toContain('« sollo »')
  })

  it('?q=x pre-remplit le champ de recherche', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?q=solo' })
    expect(searchInput(wrapper).element.value).toBe('solo')
  })

  it('la saisie recopie q dans l URL par replace apres le debounce, sans push', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?vue=liste' })
    const router = useRouter()
    const replace = vi.spyOn(router, 'replace')
    const push = vi.spyOn(router, 'push')
    vi.useFakeTimers()

    await searchInput(wrapper).setValue('tower')
    vi.advanceTimersByTime(299)
    await flushPromises()
    expect(replace).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    await flushPromises()
    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith({ query: { vue: 'liste', q: 'tower' } })
    expect(push).not.toHaveBeenCalled()
  })

  it('vider le champ retire q et conserve vue', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?q=solo&vue=liste' })
    const router = useRouter()
    const replace = vi.spyOn(router, 'replace')
    const push = vi.spyOn(router, 'push')

    await searchInput(wrapper).setValue('')
    await flushPromises()
    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith({ query: { vue: 'liste' } })
    expect(push).not.toHaveBeenCalled()
  })
})

describe('page catalogue : course entre saisie et URL', () => {
  it('un effacement pendant un replace en cours n est pas ecrase', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue' })
    const router = useRouter()
    const realReplace = router.replace.bind(router)
    let release: () => void = () => {}
    const replace = vi
      .spyOn(router, 'replace')
      // Premier replace (q=abc) bloque : la navigation n'aboutit pas encore.
      .mockImplementationOnce(() => new Promise((resolve) => {
        release = () => {
          resolve(undefined)
        }
      }))
      .mockImplementation(realReplace)
    vi.useFakeTimers()

    await searchInput(wrapper).setValue('abc')
    vi.advanceTimersByTime(300)
    await flushPromises()
    expect(replace).toHaveBeenLastCalledWith({ query: { q: 'abc' } })

    await searchInput(wrapper).setValue('')
    vi.advanceTimersByTime(300)
    await flushPromises()
    release()
    await flushPromises()

    expect(searchInput(wrapper).element.value).toBe('')
    expect(replace).toHaveBeenLastCalledWith({ query: {} })
  })

  it('une navigation externe vers ?q=foo remplit le champ sans replace', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue' })
    const router = useRouter()
    await router.push('/catalogue?q=foo')
    await flushPromises()
    const replace = vi.spyOn(router, 'replace')
    vi.useFakeTimers()

    expect(searchInput(wrapper).element.value).toBe('foo')
    vi.advanceTimersByTime(300)
    await flushPromises()
    expect(replace).not.toHaveBeenCalled()
  })
})

/** La navigation du routeur aboutit apres quelques tours de boucle. */
async function expectQuery(expected: Record<string, string>) {
  vi.useRealTimers()
  await vi.waitFor(() => {
    expect(request.query?.value).toEqual(expected)
  })
}

function count(wrapper: Wrapper) {
  return wrapper.get('.toolbar__count').text()
}

function chip(wrapper: Wrapper, group: string, label: string) {
  const button = wrapper
    .findAll(`[role="group"][aria-label="${group}"] button`)
    .find((b) => b.text() === label)
  if (!button) throw new Error(`puce introuvable : ${label}`)
  return button
}

describe('page catalogue : filtres et affichage', () => {
  it('une puce de genre passe dans l adresse, puis dans la requete', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?page=3' })
    await expectQuery({ page: '3' })

    await chip(wrapper, 'Genre', 'Romance').trigger('click')
    // Un filtre change : retour a la premiere page.
    await expectQuery({ genre: 'romance' })
    // Cle propre a la recherche, sinon une page ouverte plus tot garde la main.
    expect(request.key?.value).toBe('catalogue:genre=romance')
    expect(chip(wrapper, 'Genre', 'Romance').attributes('aria-pressed')).toBe('true')

    await chip(wrapper, 'Genre', 'Tous').trigger('click')
    await expectQuery({})
    expect(chip(wrapper, 'Genre', 'Tous').attributes('aria-pressed')).toBe('true')
  })

  it('auteur : champ de recherche, recopie dans l adresse', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?tri=recent' })
    vi.useFakeTimers()
    await wrapper.get('#catalogue-filters input[type="search"]').setValue('chugong')
    vi.advanceTimersByTime(300)
    vi.useRealTimers()
    await flushPromises()
    await expectQuery({ author: 'chugong', sort: 'recent' })
    expect(wrapper.get('.filters__toggle').text()).toBe('Filtres et tri (2)')
  })

  it('pages : liens qui gardent les filtres, page courante annoncee', async () => {
    fetched.total = 500
    fetched.lastPage = 11
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?genre=action' })
    expect(count(wrapper)).toBe('500 titres')
    const nav = wrapper.get('nav[aria-label="Pages"]')
    expect(nav.findAll('[aria-current="page"]').map((item) => item.text())).toEqual(['1'])
    expect(nav.get('a[rel="next"]').attributes('href')).toBe('/catalogue?genre=action&page=2')
    expect(nav.findAll('li').map((item) => item.text())).toEqual(['1', '2', '...', '11'])
  })

  it('la bascule de vue conserve q', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?q=solo' })
    const replace = vi.spyOn(useRouter(), 'replace')

    await chip(wrapper, 'Affichage', 'Liste').trigger('click')
    expect(replace).toHaveBeenCalledWith({ query: { q: 'solo', vue: 'liste' } })
  })

  it('un catalogue vide propose un lien vers /catalogue/new', async () => {
    fetched.catalogue = []
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue' })
    expect(wrapper.text()).toContain('Le catalogue est vide')
    expect(wrapper.find('.empty a[href="/catalogue/new"]').exists()).toBe(true)
  })

  it('un filtre sans resultat propose une reinitialisation complete', async () => {
    fetched.catalogue = []
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?q=introuvable&genre=action' })
    expect(count(wrapper)).toBe('0 titre')
    expect(wrapper.text()).toContain('Aucun résultat')

    const reset = wrapper
      .findAll('.empty button')
      .find((b) => b.text() === 'Réinitialiser les filtres')
    expect(reset).toBeDefined()
    await reset!.trigger('click')
    await flushPromises()

    expect(searchInput(wrapper).element.value).toBe('')
    await expectQuery({})
  })

  it('la vue liste affiche le statut d un titre suivi, "Pas dans ma liste" sinon', async () => {
    fetched.catalogue = [WEBTOON_1_ACTION, WEBTOON_2]
    fetched.list = [
      {
        id: 'entry-1',
        userId: 'user-1',
        webtoonId: WEBTOON.id,
        status: 'reading',
        chaptersRead: 10,
        rating: null,
        comment: null,
        personalLink: null,
        startedAt: null,
        finishedAt: null,
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
        newChapterLikely: false,
        tags: [],
        webtoon: WEBTOON_1_ACTION,
      },
    ]
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?vue=liste' })
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)

    const followed = rows.find((r) => r.text().includes('Solo Leveling'))!
    expect(followed.find('.app-status-chip').text()).toBe('En cours')
    expect(followed.text()).not.toContain('Pas dans ma liste')

    const other = rows.find((r) => r.text().includes('True Beauty'))!
    expect(other.find('.app-status-chip').exists()).toBe(false)
    expect(other.text()).toContain('Pas dans ma liste')
  })
})

function makeEntry(
  webtoon: Webtoon,
  overrides: Partial<UserWebtoon> = {}
): UserWebtoon {
  return {
    id: `entry-${webtoon.id}`,
    userId: 'user-1',
    webtoonId: webtoon.id,
    status: 'reading',
    chaptersRead: 10,
    rating: null,
    comment: null,
    personalLink: null,
    startedAt: null,
    finishedAt: null,
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    newChapterLikely: false,
    tags: [],
    webtoon,
    ...overrides,
  }
}

describe('page catalogue : +1 chapitre (issue #76)', () => {
  const PLAN: Webtoon = { ...WEBTOON, id: 'webtoon-plan', title: 'A lire' }
  const READING: Webtoon = { ...WEBTOON, id: 'webtoon-reading', title: 'En cours' }
  const DONE: Webtoon = { ...WEBTOON, id: 'webtoon-done', title: 'Fini' }
  const OUTSIDE: Webtoon = { ...WEBTOON, id: 'webtoon-outside', title: 'Hors liste' }

  beforeEach(() => {
    fetched.catalogue = [PLAN, READING, DONE, OUTSIDE]
    fetched.list = [
      makeEntry(PLAN, { status: 'plan_to_read', chaptersRead: 0 }),
      makeEntry(READING, { status: 'reading', chaptersRead: 10 }),
      makeEntry(DONE, { status: 'completed', chaptersRead: 200 }),
    ]
  })

  function plusButtons(wrapper: Wrapper) {
    return wrapper.findAll('button.chapter-plus').map((b) => b.attributes('aria-label'))
  }

  it('vue grille : +1 sur "a lire" et "en cours" seulement', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue' })
    expect(plusButtons(wrapper).sort()).toEqual([
      '+1 chapitre, A lire',
      '+1 chapitre, En cours',
    ])
  })

  it('vue liste : progression X / Y et +1 sur les memes titres', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?vue=liste' })
    const row = (title: string) => wrapper.findAll('tbody tr').find((r) => r.text().includes(title))!
    expect(row('En cours').find('.table__chapters').text()).toContain('10 / 200')
    expect(row('Hors liste').find('.table__chapters').text()).toBe('200')
    expect(row('Hors liste').find('button.chapter-plus').exists()).toBe(false)
    expect(row('Fini').find('button.chapter-plus').exists()).toBe(false)
    expect(plusButtons(wrapper).sort()).toEqual([
      '+1 chapitre, A lire',
      '+1 chapitre, En cours',
    ])
  })

  it('vue liste : le clic appelle le PATCH existant et met a jour la progression', async () => {
    fetchMock.mockResolvedValue({ ...fetched.list[1], chaptersRead: 11 })
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue?vue=liste' })
    await wrapper.get('button[aria-label="+1 chapitre, En cours"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/user/list/entry-webtoon-reading/progress', {
      method: 'PATCH',
      body: { increment: true },
    })
    const row = wrapper.findAll('tbody tr').find((r) => r.text().includes('En cours'))!
    expect(row.find('.table__chapters').text()).toContain('11 / 200')
  })

  it('passage en termine renvoye par le backend : le bouton disparait', async () => {
    fetched.catalogue = [{ ...READING, chaptersTotal: 11 }]
    fetched.list = [makeEntry({ ...READING, chaptersTotal: 11 }, { chaptersRead: 10 })]
    fetchMock.mockResolvedValue({ ...fetched.list[0], chaptersRead: 11, status: 'completed' })
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue' })
    await wrapper.get('button.chapter-plus').trigger('click')
    await flushPromises()

    expect(wrapper.find('button.chapter-plus').exists()).toBe(false)
    expect(wrapper.find('.app-status-chip').text()).toBe('Terminé')
  })
})

describe('page catalogue : lien vers la corbeille (roadmap etape 25)', () => {
  it('admin : lien Corbeille visible', async () => {
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue' })
    expect(wrapper.find('a[href="/catalogue/corbeille"]').exists()).toBe(true)
  })

  it('compte non admin : pas de lien Corbeille, ajout toujours propose', async () => {
    useState('auth-user').value = { ...TEST_USER, role: 'user' }
    const wrapper = await mountSuspended(CataloguePage, { route: '/catalogue' })
    expect(wrapper.find('a[href="/catalogue/corbeille"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/catalogue/new"]').exists()).toBe(true)
  })
})

describe('page catalogue : visiteur sans session', () => {
  it.each(['/catalogue', '/catalogue?vue=liste'])('%s : lecture seule', async (path) => {
    useState('auth-user').value = null
    const wrapper = await mountSuspended(CataloguePage, { route: path })

    expect(wrapper.text()).toContain('Solo Leveling')
    expect(wrapper.text()).not.toContain('Ajouter un webtoon')
    expect(wrapper.text()).not.toContain('Corbeille')
    expect(wrapper.text()).not.toContain('Statut')
    expect(wrapper.text()).not.toContain('ma liste')
  })
})
