import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import IssuesPage from '~/pages/a-verifier.vue'

const state = vi.hoisted(() => ({
  items: [] as { id: string; title: string; issues: string[] }[],
}))
mockNuxtImport('useFetch', () => (url: string) =>
  Promise.resolve({
    data: ref(url.endsWith('/catalogue-issues') ? state.items : []),
    error: ref(null),
    refresh: vi.fn(),
  })
)
mockNuxtImport('useAuth', () => () => ({ user: ref({ username: 'Mvth1s' }), isAdmin: ref(true), refresh: vi.fn() }))

beforeEach(() => {
  state.items = []
})

describe('page Fiches à vérifier', () => {
  it('dit ce qui manque et mène à la modification', async () => {
    state.items = [{ id: 'w1', title: 'Boss in School', issues: ['source', 'cover'] }]
    const wrapper = await mountSuspended(IssuesPage)
    expect(wrapper.text()).toContain('1 fiche')
    expect(wrapper.get('.incomplete__issues').text()).toBe('Sans source, Sans couverture')
    const edit = wrapper.get('a[href="/catalogue/w1/edit"]')
    expect(edit.attributes('aria-label')).toBe('Compléter Boss in School')
  })

  it('annonce un catalogue complet', async () => {
    const wrapper = await mountSuspended(IssuesPage)
    expect(wrapper.text()).toContain('Toutes les fiches sont complètes.')
    expect(wrapper.find('ul.incomplete').exists()).toBe(false)
  })
})
