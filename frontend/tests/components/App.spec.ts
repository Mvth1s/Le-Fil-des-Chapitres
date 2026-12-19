import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import App from '~/app.vue'

describe('app.vue', () => {
  it("expose un lien d'evitement vers #contenu, cible focalisable par script", async () => {
    // Pages et header bouchonnes : seul le squelette de app.vue est teste.
    const wrapper = await mountSuspended(App, {
      route: '/',
      global: { stubs: { NuxtPage: true, AppNavbar: true } },
    })
    const skip = wrapper.find('a.skip-link[href="#contenu"]')
    expect(skip.exists()).toBe(true)
    expect(skip.text()).not.toBe('')
    const target = wrapper.find('#contenu')
    expect(target.exists()).toBe(true)
    expect(target.attributes('tabindex')).toBe('-1')
    // Le lien precede le header dans l'ordre de tabulation.
    expect(wrapper.html().indexOf('skip-link')).toBeLessThan(wrapper.html().indexOf('app-navbar'))
  })

  it('un toast avec action survit au changement de page', async () => {
    const wrapper = await mountSuspended(App, {
      route: '/catalogue/webtoon-1',
      global: { stubs: { NuxtPage: true, AppNavbar: true } },
    })
    const { toasts, success, dismiss } = useToast()
    const id = success('Déplacé dans la corbeille.', { label: 'Annuler', handler: () => {} })
    const router = useRouter()
    await router.push('/catalogue')
    await nextTick()

    expect(router.currentRoute.value.path).toBe('/catalogue')
    expect(toasts.value.map((toast) => toast.id)).toContain(id)
    expect(wrapper.find('.app-toast__action').text()).toBe('Annuler')
    dismiss(id)
  })
})
