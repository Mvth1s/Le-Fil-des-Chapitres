import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ChapterReports from '~/components/ChapterReports.vue'

const state = vi.hoisted(() => ({
  items: [] as object[],
  refresh: vi.fn(),
  refreshUser: vi.fn(),
  fetch: vi.fn(),
}))
mockNuxtImport('useFetch', () => () =>
  Promise.resolve({ data: ref(state.items), error: ref(null), refresh: state.refresh })
)
mockNuxtImport('useAuth', () => () => ({ refresh: state.refreshUser }))
mockNuxtImport('$fetch', () => state.fetch)

const report = (webtoonId: string, extra = {}) => ({
  webtoonId,
  title: `Titre ${webtoonId}`,
  language: 'fr',
  chapter: 55,
  known: 40,
  chaptersTotal: 40,
  ...extra,
})
beforeEach(() => {
  state.items = []
  for (const mock of [state.refresh, state.refreshUser, state.fetch]) mock.mockReset()
})

describe('ChapterReports', () => {
  it('confirme ou refuse un signalement, puis met a jour la liste et le compteur', async () => {
    state.items = [report('w1', { language: 'en', known: null })]
    const wrapper = await mountSuspended(ChapterReports, { attachTo: document.body })
    expect(wrapper.text()).toContain('Lu en EN : 55. Connu : aucun.')
    expect(wrapper.text()).not.toContain('Tout confirmer')
    const body = { reports: [{ webtoonId: 'w1', language: 'en', chapter: 55 }] }
    for (const [name, path] of [
      ['Confirmer le chapitre 55 de Titre w1', 'approve'],
      ['Refuser le chapitre 55 de Titre w1', 'dismiss'],
    ]) {
      await wrapper.get(`[aria-label="${String(name)}"]`).trigger('click')
      await flushPromises()
      expect(state.fetch).toHaveBeenLastCalledWith(`/api/chapter-reports/${String(path)}`, {
        method: 'POST',
        body,
      })
    }
    expect(state.refresh).toHaveBeenCalledTimes(2)
    expect(state.refreshUser).toHaveBeenCalledTimes(2)
    expect(document.activeElement?.id).toBe('reports-title')
    wrapper.unmount()
  })

  it('tout confirmer en une requete', async () => {
    state.items = [report('w1'), report('w2')]
    const wrapper = await mountSuspended(ChapterReports)
    await wrapper.get('.reports__all').trigger('click')
    await flushPromises()
    expect(state.fetch).toHaveBeenCalledTimes(1)
    const [, options] = state.fetch.mock.calls[0] as [string, { body: { reports: object[] } }]
    expect(options.body.reports).toHaveLength(2)
  })

  it('rien a confirmer', async () => {
    const wrapper = await mountSuspended(ChapterReports)
    expect(wrapper.text()).toContain('Aucun chapitre à confirmer.')
  })
})
