import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import HeaderSearch from '~/components/HeaderSearch.vue'

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
mockNuxtImport('$fetch', () => fetchMock)

const webtoon = (id: string, title: string) => ({
  id,
  title,
  author: 'Autrice',
  coverUrl: null,
  chaptersTotal: 50,
  publicationStatus: 'ongoing',
  genres: [],
})
const ENTRY = { id: 'e1', webtoonId: 'w1', status: 'reading', chaptersRead: 12, tags: [] }
const page = (overrides = {}, meta = {}) => ({
  data: [webtoon('w1', 'Solo Leveling'), webtoon('w2', 'Sweet Home')],
  entries: [ENTRY],
  ...overrides,
  meta: { total: 2, page: 1, perPage: 6, lastPage: 1, approximate: false, ...meta },
})

let wrapper: VueWrapper
beforeEach(async () => {
  fetchMock.mockReset()
  wrapper = await mountSuspended(HeaderSearch, { route: '/', attachTo: document.body })
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  wrapper.unmount()
})

async function type(value: string) {
  await wrapper.get('input').setValue(value)
  await vi.advanceTimersByTimeAsync(300)
  await flushPromises()
}
const panel = () => wrapper.find('.search__panel')
const hrefs = () => panel().findAll('a').map((link) => link.attributes('href'))

describe('HeaderSearch', () => {
  it('rien sans lettre, un apercu des la premiere, plus rien une fois efface', async () => {
    fetchMock.mockResolvedValue(page())
    await type('  ')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(panel().exists()).toBe(false)

    await type('s')
    expect(fetchMock.mock.calls[0]).toMatchObject(['/api/catalogue/preview', { query: { q: 's' } }])
    expect(hrefs()).toEqual(['/catalogue/w1', '/catalogue/w2'])
    expect(panel().text()).toContain('Autrice')
    expect(panel().text()).toContain('Ch. 12 / 50')
    expect(wrapper.get('[role="status"]').text()).toBe('2 titres trouvés')

    await type('')
    expect(panel().exists()).toBe(false)
  })

  it('une reponse en retard ne remplace pas la plus recente', async () => {
    let answerLate = (_: unknown) => {}
    fetchMock.mockReturnValueOnce(new Promise((resolve) => { answerLate = resolve }))
    await type('s')
    fetchMock.mockResolvedValueOnce(page({ data: [webtoon('w9', 'Solo')], entries: [] }, { total: 1 }))
    await type('so')
    answerLate(page())
    await flushPromises()
    expect(hrefs()).toEqual(['/catalogue/w9'])
  })

  it('+1 : apercu et liste deja chargee a jour', async () => {
    fetchMock.mockResolvedValueOnce(page())
    const { data: list } = useNuxtData<unknown[]>('user-list')
    list.value = [{ ...ENTRY, webtoon: webtoon('w1', 'Solo Leveling') }]
    await type('solo')
    expect(panel().findAll('.chapter-plus')).toHaveLength(1)
    fetchMock.mockResolvedValueOnce({ ...ENTRY, chaptersRead: 13 })
    await panel().get('.chapter-plus').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenLastCalledWith('/api/user/list/e1/progress', {
      method: 'PATCH',
      body: { increment: true },
    })
    expect(panel().text()).toContain('Ch. 13 / 50')
    expect(useNuxtData('user-list').data.value).toMatchObject([
      { chaptersRead: 13, webtoon: { title: 'Solo Leveling' } },
    ])
  })

  it('titre absent : proposer de l ajouter, a un compte connecte seulement', async () => {
    fetchMock.mockResolvedValue(page({ data: [], entries: [] }, { total: 0 }))
    await type('Inconnu')
    expect(panel().text()).toContain('Aucun titre trouvé.')
    expect(hrefs()).toEqual(['/catalogue/new?titre=Inconnu'])
    useState('auth-user').value = null
    await flushPromises()
    expect(hrefs()).toEqual([])
  })

  it('titres proches : le dire, et proposer aussi l ajout', async () => {
    fetchMock.mockResolvedValue(page({}, { approximate: true }))
    await type('solo levling')
    expect(panel().text()).toContain('Aucun titre exact.')
    expect(hrefs()).toContain('/catalogue/new?titre=solo+levling')
  })

  it('plus de resultats que de place : lien vers le catalogue', async () => {
    fetchMock.mockResolvedValue(page({}, { total: 23 }))
    await type('s')
    expect(hrefs()).toContain('/catalogue?q=s')
  })

  it('clavier : fleches, puis Echap ferme et rend le focus au champ', async () => {
    fetchMock.mockResolvedValue(page())
    await type('s')
    const input = wrapper.get('input')
    input.element.focus()
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement?.textContent).toBe('Solo Leveling')
    await panel().get('a').trigger('keydown', { key: 'Escape' })
    expect(panel().exists()).toBe(false)
    expect(document.activeElement).toBe(input.element)
  })

  it('serveur en panne : un message', async () => {
    fetchMock.mockRejectedValue(new Error('502'))
    await type('s')
    expect(panel().text()).toContain('La recherche ne répond pas.')
  })
})
