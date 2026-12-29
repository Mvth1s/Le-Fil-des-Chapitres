import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import WebtoonLookup from '~/components/WebtoonLookup.vue'
import { lookupPayload, personalLinkError } from '~/utils/webtoon-details'

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
mockNuxtImport('$fetch', () => fetchMock)
beforeEach(() => {
  fetchMock.mockReset()
})

const found = { type: 'Manhwa', year: '2019', coverUrl: null }
const RESULTS = [
  { ...found, sourceId: 'abc1234', title: 'Nouveau', webtoonId: null },
  { ...found, sourceId: '17', title: 'Connu', webtoonId: 'webtoon-1' },
]

async function searched() {
  const wrapper = await mountSuspended(WebtoonLookup)
  await wrapper.get('input').setValue('titre')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  return wrapper
}

describe('WebtoonLookup', () => {
  it('un titre connu mene a sa fiche, un nouveau a la page d ajout', async () => {
    fetchMock.mockResolvedValueOnce(RESULTS)
    const wrapper = await searched()
    expect(wrapper.get('a[href="/catalogue/webtoon-1"]').text()).toBe('Voir la fiche')
    expect(wrapper.get('a[href="/catalogue/new?source=abc1234"]').text()).toBe('Ajouter')
    expect(wrapper.find('a[href="/catalogue/new?manuel=1"]').exists()).toBe(true)
  })

  it('?titre= : champ rempli et recherche lancee', async () => {
    fetchMock.mockResolvedValueOnce(RESULTS)
    const wrapper = await mountSuspended(WebtoonLookup, { route: '/catalogue/new?titre=Nouveau' })
    await flushPromises()
    expect(wrapper.get('input').element.value).toBe('Nouveau')
    expect(fetchMock).toHaveBeenCalledWith('/api/catalogue-lookup', { query: { title: 'Nouveau' } })
    expect(wrapper.find('a[href="/catalogue/new?source=abc1234"]').exists()).toBe(true)
  })

  it('site en panne : message du backend', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error('502'), { statusCode: 502, data: { message: 'Ne répond pas.' } })
    )
    const wrapper = await searched()
    expect(wrapper.get('[role="alert"]').text()).toBe('Ne répond pas.')
  })
})

describe('ajout depuis une fiche trouvee', () => {
  it('garde les champs, remplace les genres par leurs identifiants', () => {
    const genre = { id: 'g1', name: 'Action', slug: 'action', kind: 'genre' as const }
    const payload = lookupPayload({
      title: 'Titre',
      author: 'Autrice',
      coverUrl: null,
      publicationStatus: 'hiatus',
      mangaupdatesId: 'abc1234',
      chaptersTotal: 12,
      alternativeTitles: [{ title: '새벽', language: 'ko' }],
      genres: [genre],
      duplicates: [{ id: 'x', title: 'Y', matchedTitle: 'Y' }],
    })
    expect(payload).toMatchObject({ title: 'Titre', author: 'Autrice', genreIds: ['g1'] })
    expect(payload.alternativeTitles).toEqual([{ title: '새벽', language: 'ko' }])
    expect(payload).not.toHaveProperty('duplicates')
    expect(payload).not.toHaveProperty('genres')
  })

  it.each([
    ['', true],
    ['https://exemple.fr/1', true],
    ['exemple.fr', false],
    ['javascript:alert(1)', false],
  ])('lien personnel %s', (link, valid) => {
    expect(personalLinkError(link) === '').toBe(valid)
  })
})
