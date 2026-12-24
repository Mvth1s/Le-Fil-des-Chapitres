import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import AuthUnavailableNotice from '~/components/AuthUnavailableNotice.vue'

const { fetchMock, navigateToMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  navigateToMock: vi.fn(),
}))
mockNuxtImport('useRequestFetch', () => () => fetchMock)
mockNuxtImport('navigateTo', () => navigateToMock)

beforeEach(() => {
  fetchMock.mockReset()
  navigateToMock.mockReset()
})

describe('AuthUnavailableNotice', () => {
  it('rien sans panne', async () => {
    const wrapper = await mountSuspended(AuthUnavailableNotice)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('annonce la panne, puis Reessayer renvoie a la connexion si la session a expire', async () => {
    const wrapper = await mountSuspended(AuthUnavailableNotice, { route: '/statistiques' })
    // Apres le montage : la navigation de mountSuspended rejoue le middleware.
    useState('auth-user').value = undefined
    useState('auth-unavailable').value = true
    await nextTick()

    expect(wrapper.get('[role="alert"]').text()).toContain('Le serveur ne répond pas')
    fetchMock.mockRejectedValue(Object.assign(new Error('401'), { statusCode: 401 }))
    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(navigateToMock).toHaveBeenCalledWith({
      path: '/connexion',
      query: { redirect: '/statistiques' },
    })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('panne persistante : l alerte reste, pas de redirection', async () => {
    const wrapper = await mountSuspended(AuthUnavailableNotice)
    useState('auth-user').value = undefined
    useState('auth-unavailable').value = true
    await nextTick()

    fetchMock.mockRejectedValue(Object.assign(new Error('502'), { statusCode: 502 }))
    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(navigateToMock).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })
})
