import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import StatsPage from '~/pages/statistiques/index.vue'
import type { ActivityStats, Stats } from '~/types/stats'
import { formatCount } from '~/utils/home'

function makeStats(overrides: Partial<Stats> = {}): Stats {
  return {
    totalWebtoons: 4,
    totalChaptersRead: 120,
    byStatus: { reading: 2, completed: 1, on_hold: 1, dropped: 0, plan_to_read: 0 },
    topGenres: [],
    distinctGenres: 3,
    topRated: [],
    ...overrides,
  }
}

function makeActivity(overrides: Partial<ActivityStats> = {}): ActivityStats {
  return {
    from: '2025-12-19',
    to: '2026-12-18',
    timezone: 'Europe/Paris',
    days: [
      { date: '2026-12-12', chapters: 3 },
      { date: '2026-12-18', chapters: 1 },
    ],
    totalChapters: 4,
    currentStreak: 1,
    longestStreak: 6,
    chaptersThisMonth: 1234,
    ...overrides,
  }
}

// Donnees servies par le faux useFetch, reinitialisees avant chaque test.
// La page fait deux requetes : /stats (cle "stats") et /stats/activity (cle
// "stats-activity").
interface FetchState {
  stats: Stats | null
  error: Error | null
  activity: ActivityStats | null
  activityError: Error | null
  activityPending: boolean
}
const { state, refreshMock, refreshActivityMock } = vi.hoisted(() => {
  const state: FetchState = {
    stats: null,
    error: null,
    activity: null,
    activityError: null,
    activityPending: false,
  }
  return { state, refreshMock: vi.fn(), refreshActivityMock: vi.fn() }
})

mockNuxtImport('useFetch', () => (_url: string, options: { key: string }) =>
  Promise.resolve(
    options.key === 'stats-activity'
      ? {
          data: ref(state.activity),
          pending: ref(state.activityPending),
          error: ref(state.activityError),
          refresh: refreshActivityMock,
        }
      : {
          data: ref(state.stats),
          pending: ref(false),
          error: ref(state.error),
          refresh: refreshMock,
        }
  )
)

beforeEach(() => {
  state.stats = makeStats()
  state.error = null
  state.activity = makeActivity()
  state.activityError = null
  state.activityPending = false
  refreshMock.mockReset()
  refreshActivityMock.mockReset()
})

afterEach(() => {
  document.body.innerHTML = ''
})

const normalizeSpaces = (text: string) => text.replace(/\s+/gu, ' ').trim()
const STATUS = 'section[aria-labelledby="status-title"]'
const GENRES = 'section[aria-labelledby="genres-title"]'
const RATED = 'section[aria-labelledby="rated-title"]'
const OVERVIEW = 'section[aria-labelledby="overview-title"]'
const ACTIVITY = 'section[aria-labelledby="activity-title"]'

describe('page statistiques', () => {
  it('titre H1 "Statistiques"', async () => {
    const wrapper = await mountSuspended(StatsPage)
    expect(wrapper.find('h1').text()).toBe('Statistiques')
  })

  it('erreur : "Réessayer" appelle refresh', async () => {
    state.stats = null
    state.error = new Error('boom')
    const wrapper = await mountSuspended(StatsPage)
    expect(wrapper.text()).toContain('Impossible de charger les statistiques')
    const retry = wrapper.findAll('button').find((button) => button.text() === 'Réessayer')
    expect(retry).toBeDefined()
    await retry!.trigger('click')
    expect(refreshMock).toHaveBeenCalledTimes(1)
  })

  it('liste vide : lien vers /catalogue, sans graphiques', async () => {
    state.stats = makeStats({
      totalWebtoons: 0,
      totalChaptersRead: 0,
      byStatus: { reading: 0, completed: 0, on_hold: 0, dropped: 0, plan_to_read: 0 },
    })
    const wrapper = await mountSuspended(StatsPage)
    expect(wrapper.text()).toContain('Pas encore de statistiques')
    expect(wrapper.find('a[href="/catalogue"]').exists()).toBe(true)
    expect(wrapper.find(STATUS).exists()).toBe(false)
  })

  it('4 chiffres clés dans l ordre', async () => {
    const wrapper = await mountSuspended(StatsPage)
    const overview = wrapper.find(OVERVIEW)
    expect(overview.findAll('dt').map((dt) => dt.text())).toEqual([
      'Titres suivis',
      'Chapitres lus',
      'Terminés',
      'Genres explorés',
    ])
    expect(overview.findAll('dd').map((dd) => dd.text())).toEqual(['4', '120', '1', '3'])
  })

  it('la tuile "En cours" n\'apparaît plus parmi les chiffres clés', async () => {
    const wrapper = await mountSuspended(StatsPage)
    expect(wrapper.find(OVERVIEW).findAll('dt').map((dt) => dt.text())).not.toContain('En cours')
  })

  const genresValue = async () => {
    const wrapper = await mountSuspended(StatsPage)
    return wrapper.find(OVERVIEW).findAll('dd')[3]!.text()
  }

  it.each([7, 0])('genres explorés : %i affiché tel quel', async (n) => {
    state.stats = makeStats({ distinctGenres: n })
    expect(await genresValue()).toBe(String(n))
  })

  it('genres explorés : champ absent affiché "0"', async () => {
    const stats = makeStats() as Partial<Stats>
    delete stats.distinctGenres
    state.stats = stats as Stats
    expect(await genresValue()).toBe('0')
  })

  it('genres explorés : grande valeur formatée comme formatCount', async () => {
    state.stats = makeStats({ distinctGenres: 1000 })
    expect(await genresValue()).toBe(formatCount(1000))
  })

  it('5 barres de statut : texte, piste décorative et largeur', async () => {
    const wrapper = await mountSuspended(StatsPage)
    const items = wrapper.findAll(`${STATUS} li`)
    expect(items).toHaveLength(5)
    expect(items.map((li) => normalizeSpaces(li.find('.bar__value').text()))).toEqual([
      '2 titres, 50 %',
      '1 titre, 25 %',
      '1 titre, 25 %',
      '0 titre, 0 %',
      '0 titre, 0 %',
    ])
    expect(items.map((li) => li.find('.bar__label').text())).toEqual([
      'En cours',
      'Terminé',
      'En pause',
      'Abandonné',
      'À lire',
    ])
    for (const li of items) {
      expect(li.find('.bar__track').attributes('aria-hidden')).toBe('true')
    }
    expect(
      items.map((li) => (li.find('.bar__fill').element as HTMLElement).style.width)
    ).toEqual(['50%', '25%', '25%', '0%', '0%'])
  })

  it('sans genre ni note : messages dédiés', async () => {
    const wrapper = await mountSuspended(StatsPage)
    expect(wrapper.find(`${GENRES} ul`).exists()).toBe(false)
    expect(wrapper.find(GENRES).text()).toContain('Aucun genre pour l\'instant')
    expect(wrapper.find(`${RATED} ol`).exists()).toBe(false)
    expect(wrapper.find(RATED).text()).toContain('Aucune note pour l\'instant')
  })

  it('genres : largeur relative au plus lu', async () => {
    state.stats = makeStats({
      topGenres: [
        { name: 'Action', slug: 'action', count: 4 },
        { name: 'Romance', slug: 'romance', count: 1 },
      ],
    })
    const wrapper = await mountSuspended(StatsPage)
    const items = wrapper.findAll(`${GENRES} li`)
    expect(items.map((li) => li.find('.bar__label').text())).toEqual(['Action', 'Romance'])
    expect(
      items.map((li) => (li.find('.bar__fill').element as HTMLElement).style.width)
    ).toEqual(['100%', '25%'])
  })

  it('top noté : liste ordonnée, lien vers la fiche, note sur 10', async () => {
    state.stats = makeStats({
      topRated: [
        {
          id: 'entry-1',
          chaptersRead: 10,
          rating: 8.5,
          webtoon: { id: 'webtoon-1', title: 'Titre 1', author: 'Auteur', coverUrl: null },
        },
      ],
    })
    const wrapper = await mountSuspended(StatsPage)
    const items = wrapper.findAll(`${RATED} ol > li`)
    expect(items).toHaveLength(1)
    const link = items[0]!.find('a[href="/catalogue/webtoon-1"]')
    expect(link.exists()).toBe(true)
    expect(link.text()).toBe('Titre 1')
    const rating = normalizeSpaces(items[0]!.find('.rated__rating').text())
    expect(rating).toContain('8,5')
    expect(rating).toContain('/ 10')
  })

  describe('activité de lecture', () => {
    it('3 tuiles : séries en jours, chapitres du mois formatés', async () => {
      const wrapper = await mountSuspended(StatsPage)
      const section = wrapper.find(ACTIVITY)
      expect(section.find('h2').text()).toBe('Activité de lecture')
      expect(section.findAll('dt').map((dt) => dt.text())).toEqual([
        'Série en cours',
        'Meilleure série',
        'Chapitres ce mois-ci',
      ])
      expect(section.findAll('dd').map((dd) => normalizeSpaces(dd.text()))).toEqual([
        '1 jour',
        '6 jours',
        normalizeSpaces(formatCount(1234)),
      ])
    })

    it('affiche le calendrier avec les jours de l API', async () => {
      const wrapper = await mountSuspended(StatsPage)
      const section = wrapper.find(ACTIVITY)
      expect(section.find('[title="3 chapitres le 12/12/2026"]').exists()).toBe(true)
      expect(section.text()).toContain('4 chapitres lus en 2 jours de lecture')
    })

    it('chargement de l activité : message role="status" à la place des tuiles', async () => {
      state.activityPending = true
      const wrapper = await mountSuspended(StatsPage)
      const section = wrapper.find(ACTIVITY)
      expect(section.find('[role="status"]').text()).toBe('Chargement de ton activité...')
      expect(section.find('dl').exists()).toBe(false)
    })

    it('erreur sur l activité : message local, "Réessayer" relance seulement l activité', async () => {
      state.activity = null
      state.activityError = new Error('boom')
      const wrapper = await mountSuspended(StatsPage)
      const section = wrapper.find(ACTIVITY)
      expect(section.text()).toContain('Impossible de charger ton activité')
      // Le reste de la page reste affiche.
      expect(wrapper.find(STATUS).exists()).toBe(true)
      await section.find('button').trigger('click')
      expect(refreshActivityMock).toHaveBeenCalledTimes(1)
      expect(refreshMock).not.toHaveBeenCalled()
    })
  })
})
