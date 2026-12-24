import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import WebtoonCard from '~/components/WebtoonCard.vue'
import type { Webtoon } from '~/types/webtoon'
import type { UserWebtoon } from '~/types/user-webtoon'

const GENRES = ['Action', 'Romance', 'Drame'].map((name, i) => ({
  id: `genre-${String(i)}`,
  name,
  slug: name.toLowerCase(),
  kind: 'genre' as const,
}))

function makeWebtoon(overrides: Partial<Webtoon> = {}): Webtoon {
  return {
    id: 'webtoon-1',
    title: 'Tower of God',
    author: 'SIU',
    coverUrl: null,
    chaptersTotal: 50,
    publicationStatus: 'ongoing',
    releaseDay: null,
    releaseFrequency: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    genres: GENRES,
    ...overrides,
  }
}

function makeEntry(overrides: Partial<UserWebtoon> = {}, webtoon = makeWebtoon()): UserWebtoon {
  return {
    id: 'entry-1',
    userId: 'user-1',
    webtoonId: webtoon.id,
    status: 'reading',
    chaptersRead: 12,
    rating: null,
    comment: null,
    startedAt: null,
    finishedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    newChapterLikely: false,
    tags: [],
    webtoon,
    ...overrides,
  }
}

function mountCard(item: Webtoon | UserWebtoon, props: Record<string, unknown> = {}) {
  return mount(WebtoonCard, { props: { item, ...props } })
}

const PLUS = 'button.chapter-plus'

describe('WebtoonCard', () => {
  it("drapeau du pays d'origine, rien si le pays est inconnu", () => {
    const flag = mountCard(makeWebtoon({ originCountry: 'KR' })).get('.app-flag')
    expect(flag.attributes('src')).toBe('/flags/kr.svg')
    expect(flag.attributes('alt')).toBe('Corée du Sud')
    expect(mountCard(makeWebtoon({ originCountry: null })).find('.app-flag').exists()).toBe(false)
  })

  it('a lire : pas de +1 par defaut, +1 si le statut est autorise (catalogue)', () => {
    const entry = makeEntry({ status: 'plan_to_read', chaptersRead: 0 })
    expect(mountCard(entry).find(PLUS).exists()).toBe(false)
    const wrapper = mountCard(entry, { incrementStatuses: ['plan_to_read', 'reading'] })
    expect(wrapper.find(PLUS).exists()).toBe(true)
  })

  it('termine : jamais de +1, meme avec les statuts du catalogue', () => {
    const entry = makeEntry({ status: 'completed', chaptersRead: 50 })
    const wrapper = mountCard(entry, { incrementStatuses: ['plan_to_read', 'reading'] })
    expect(wrapper.find(PLUS).exists()).toBe(false)
  })

  it('webtoon du catalogue : ni chip, ni progression, ni +1', () => {
    const wrapper = mountCard(makeWebtoon())
    expect(wrapper.find('.app-status-chip').exists()).toBe(false)
    expect(wrapper.find('.wt-card__progress').exists()).toBe(false)
    expect(wrapper.find(PLUS).exists()).toBe(false)
    expect(wrapper.find('.wt-card__chapters').text()).toBe('50 chapitres')
    expect(wrapper.find('.wt-card__author').text()).toBe('SIU')
  })

  it('entree de liste : chip de statut et "Ch. x / y"', () => {
    const wrapper = mountCard(makeEntry())
    expect(wrapper.find('.app-status-chip').text()).toBe('En cours')
    expect(wrapper.find('.wt-card__chapters').text()).toBe('Ch. 12 / 50')
  })

  it('total inconnu : "Ch. x" et pas de barre de progression', () => {
    const wrapper = mountCard(makeEntry({}, makeWebtoon({ chaptersTotal: null })))
    expect(wrapper.find('.wt-card__chapters').text()).toBe('Ch. 12')
    expect(wrapper.find('.wt-card__progress').exists()).toBe(false)
    // Total inconnu : rien ne borne la progression, le +1 reste propose.
    expect(wrapper.find(PLUS).exists()).toBe(true)
  })

  it('total connu : barre de progression decorative a la bonne largeur', () => {
    const wrapper = mountCard(makeEntry())
    const progress = wrapper.find('.wt-card__progress')
    expect(progress.attributes('aria-hidden')).toBe('true')
    expect(progress.find('.wt-card__progress-bar').attributes('style')).toContain('width: 24%')
  })

  it('affiche au plus 2 genres', () => {
    const tags = mountCard(makeWebtoon()).findAll('.app-genre-tag')
    expect(tags.map((tag) => tag.text())).toEqual(['Action', 'Romance'])
  })

  it('aucun bloc de genres si le webtoon n en a pas', () => {
    const wrapper = mountCard(makeWebtoon({ genres: [] }))
    expect(wrapper.find('.wt-card__genres').exists()).toBe(false)
  })

  it.each(['completed', 'on_hold', 'dropped', 'plan_to_read'] as const)(
    'pas de +1 pour le statut %s',
    (status) => {
      expect(mountCard(makeEntry({ status })).find(PLUS).exists()).toBe(false)
    }
  )

  it('serie terminee : pas de +1 quand le total est atteint', () => {
    const entry = makeEntry({ chaptersRead: 50 }, makeWebtoon({ publicationStatus: 'finished' }))
    expect(mountCard(entry).find(PLUS).exists()).toBe(false)
  })

  it('serie en cours au-dela des chapitres parus : +1, "(N parus)", barre a 100 %', () => {
    const wrapper = mountCard(makeEntry({ chaptersRead: 52 }))
    expect(wrapper.find(PLUS).exists()).toBe(true)
    expect(wrapper.find('.wt-card__chapters').text()).toBe('Ch. 52 (50 parus)')
    expect(wrapper.find('.wt-card__progress-bar').attributes('style')).toContain('width: 100%')
  })

  it('le +1 a un nom accessible qui contient le titre', () => {
    const plus = mountCard(makeEntry()).find(PLUS)
    expect(plus.attributes('type')).toBe('button')
    expect(plus.attributes('aria-label')).toContain('Tower of God')
    expect(plus.attributes('aria-disabled')).toBe('false')
  })

  it('le clic sur +1 emet increment sans emettre open', async () => {
    const wrapper = mountCard(makeEntry(), { openMode: 'event' })
    await wrapper.find(PLUS).trigger('click')
    expect(wrapper.emitted('increment')).toHaveLength(1)
    expect(wrapper.emitted('open')).toBeUndefined()
  })

  it('busy : le +1 reste focusable mais n emet rien', async () => {
    const wrapper = mountCard(makeEntry(), { busy: true })
    const plus = wrapper.find(PLUS)
    expect(plus.attributes('disabled')).toBeUndefined()
    expect(plus.attributes('aria-disabled')).toBe('true')
    await plus.trigger('click')
    expect(wrapper.emitted('increment')).toBeUndefined()
  })

  it('mode event : le titre est un bouton qui emet open', async () => {
    const wrapper = mountCard(makeEntry(), { openMode: 'event' })
    expect(wrapper.find('a').exists()).toBe(false)
    const open = wrapper.find('button.wt-card__open')
    expect(open.text()).toBe('Tower of God')
    await open.trigger('click')
    expect(wrapper.emitted('open')).toHaveLength(1)
  })

  // NuxtLink a besoin du routeur Nuxt : mountSuspended le fournit.
  it('mode link (defaut) : le titre pointe vers la fiche', async () => {
    const wrapper = await mountSuspended(WebtoonCard, { props: { item: makeWebtoon() } })
    const link = wrapper.find('a.wt-card__open')
    expect(link.text()).toBe('Tower of God')
    expect(link.attributes('href')).toBe('/catalogue/webtoon-1')
  })
})

// Rythme de parution (roadmap etape 17).
describe('WebtoonCard : badges de parution', () => {
  const badges = (item: Webtoon | UserWebtoon) =>
    mountCard(item)
      .findAll('.wt-card__flags .app-badge')
      .map((badge) => badge.text())

  it('aucun badge par defaut', () => {
    expect(badges(makeEntry())).toEqual([])
    expect(mountCard(makeEntry()).find('.wt-card__flags').exists()).toBe(false)
  })

  it('nouveau chapitre probable, pastille doree', () => {
    const wrapper = mountCard(makeEntry({ newChapterLikely: true }))
    const badge = wrapper.get('.wt-card__flags .app-badge')
    expect(badge.text()).toBe('Nouveau chapitre probable')
    expect(badge.classes()).toContain('is-new_chapter')
    expect(badge.get('.app-badge__dot').attributes('style')).toContain('var(--color-accent)')
  })

  it('serie en pause (hiatus), sur une entree comme sur un webtoon du catalogue', () => {
    const hiatus = makeWebtoon({ publicationStatus: 'hiatus' })
    expect(badges(makeEntry({}, hiatus))).toEqual(['Série en pause'])
    expect(badges(hiatus)).toEqual(['Série en pause'])
  })
})

