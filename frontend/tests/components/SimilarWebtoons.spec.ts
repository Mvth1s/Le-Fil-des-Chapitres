import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import SimilarWebtoons from '~/components/SimilarWebtoons.vue'
import type { UserWebtoon } from '~/types/user-webtoon'
import type { Webtoon } from '~/types/webtoon'

const { state } = vi.hoisted(() => ({ state: { data: null as Webtoon[] | null, url: '' } }))
mockNuxtImport('useFetch', () => (url: string) => {
  state.url = url
  return { data: ref(state.data) }
})

const webtoon = (id: string) => ({ id, title: `Titre ${id}`, author: 'A', genres: [] }) as unknown as Webtoon

beforeEach(() => {
  state.data = null
})

describe('SimilarWebtoons', () => {
  it('rien a proposer (ou chargement, ou erreur) : pas de section', async () => {
    const wrapper = await mountSuspended(SimilarWebtoons, { props: { webtoonId: 'x' } })
    expect(state.url).toBe('/api/webtoons/x/similar')
    expect(wrapper.find('section').exists()).toBe(false)
  })

  it('cartes dans l ordre recu, avec le statut des titres deja suivis, sans +1', async () => {
    state.data = [webtoon('a'), webtoon('b')]
    const entry = { id: 'e', webtoonId: 'b', status: 'reading', chaptersRead: 3, tags: [], webtoon: webtoon('b') }
    const wrapper = await mountSuspended(SimilarWebtoons, {
      props: { webtoonId: 'x', entries: [entry as unknown as UserWebtoon] },
    })
    const cards = wrapper.findAll('.wt-card')
    expect(cards.map((card) => card.get('.wt-card__open').text())).toEqual(['Titre a', 'Titre b'])
    expect(cards.map((card) => card.find('.app-status-chip').exists())).toEqual([false, true])
    expect(wrapper.find('.chapter-plus').exists()).toBe(false)
  })
})
