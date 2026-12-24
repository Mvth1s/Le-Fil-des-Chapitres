import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import WebtoonLookup from '~/components/WebtoonLookup.vue'

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
mockNuxtImport('$fetch', () => fetchMock)
beforeEach(() => {
  fetchMock.mockReset()
})

const RESULTS = [
  { sourceId: 'abc1234', title: 'Nouveau', type: 'Manhwa', year: '2019', webtoonId: null },
  { sourceId: '17', title: 'Connu', type: 'Manhua', year: null, webtoonId: 'webtoon-1' },
]

async function searched() {
  const wrapper = await mountSuspended(WebtoonLookup)
  await wrapper.get('input').setValue('titre')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  return wrapper
}

describe('WebtoonLookup', () => {
  it('propose les resultats, renvoie vers une fiche existante, transmet le choix', async () => {
    fetchMock.mockResolvedValueOnce(RESULTS).mockResolvedValueOnce({
      title: 'Nouveau',
      author: null,
      genres: [],
      duplicates: [],
      mangaupdatesId: 'abc1234',
    })
    const wrapper = await searched()
    expect(wrapper.get('a[href="/catalogue/webtoon-1"]').text()).toBe('Déjà au catalogue')

    await wrapper.get('button[aria-label="Utiliser Nouveau"]').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('pick')).toEqual([
      [{ title: 'Nouveau', author: '', genres: [], mangaupdatesId: 'abc1234' }],
    ])
  })

  it('site en panne : message du backend', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error('502'), { statusCode: 502, data: { message: 'Ne répond pas.' } })
    )
    const wrapper = await searched()
    expect(wrapper.get('[role="alert"]').text()).toBe('Ne répond pas.')
  })
})
