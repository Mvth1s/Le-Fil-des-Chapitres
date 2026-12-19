import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useToast, ACTION_TOAST_DURATION_MS } from '~/composables/useToast'
import AppToast from '~/components/AppToast.vue'

beforeEach(() => {
  vi.useFakeTimers()
  useToast().toasts.value = []
})

afterEach(() => {
  // paused et les minuteurs vivent au niveau du module, hors useState.
  const { toasts, dismiss, resume } = useToast()
  resume()
  for (const toast of toasts.value) dismiss(toast.id)
  vi.useRealTimers()
})

const ALERT = '[aria-live="assertive"][role="alert"]'
const STATUS = '[aria-live="polite"][role="status"]'

describe('AppToast', () => {
  it('rend les deux regions live des le rendu initial', () => {
    const wrapper = mount(AppToast)
    for (const selector of [ALERT, STATUS]) {
      const region = wrapper.find(selector)
      expect(region.exists()).toBe(true)
      expect(region.attributes('aria-atomic')).toBe('false')
      expect(region.attributes('aria-relevant')).toBe('additions')
    }
  })

  it('place les erreurs en region assertive et les succes en region polite', async () => {
    const wrapper = mount(AppToast)
    const { success, error } = useToast()
    success('Enregistre')
    error('Echec')
    await nextTick()

    const alert = wrapper.find(ALERT)
    const status = wrapper.find(STATUS)
    expect(alert.find('.is-error').text()).toContain('Echec')
    expect(alert.find('.is-success').exists()).toBe(false)
    expect(status.find('.is-success').text()).toContain('Enregistre')
    expect(status.find('.is-error').exists()).toBe(false)
  })

  it('retire le toast au clic sur le bouton de fermeture', async () => {
    const wrapper = mount(AppToast)
    useToast().error('Echec')
    await nextTick()

    const close = wrapper.find('.app-toast__close')
    expect(close.attributes('aria-label')).toBe('Fermer le message')
    await close.trigger('click')
    expect(wrapper.find('.app-toast').exists()).toBe(false)
    expect(useToast().toasts.value).toHaveLength(0)
  })

  it('suspend la disparition au survol et la reprend en sortie', async () => {
    const wrapper = mount(AppToast)
    useToast().success('Enregistre')
    await nextTick()
    const container = wrapper.find('.app-toast__container')

    await container.trigger('mouseenter')
    vi.advanceTimersByTime(10_000)
    await nextTick()
    expect(wrapper.find('.app-toast').exists()).toBe(true)

    await container.trigger('mouseleave')
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(wrapper.find('.app-toast').exists()).toBe(false)
  })

  it('ne reprend pas sur un focusout vers un element du conteneur', async () => {
    const wrapper = mount(AppToast, { attachTo: document.body })
    const { success } = useToast()
    success('A')
    success('B')
    await nextTick()
    const container = wrapper.find('.app-toast__container')
    const second = wrapper.findAll('.app-toast__close')[1]
    if (!second) throw new Error('second close button missing')

    await container.trigger('focusin')
    await container.trigger('focusout', { relatedTarget: second.element })
    vi.advanceTimersByTime(10_000)
    await nextTick()
    expect(wrapper.findAll('.app-toast')).toHaveLength(2)

    await container.trigger('focusout', { relatedTarget: null })
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(wrapper.findAll('.app-toast')).toHaveLength(0)
    wrapper.unmount()
  })

  it('affiche le bouton d action d un succes et le declenche au clic', async () => {
    const handler = vi.fn()
    const wrapper = mount(AppToast)
    useToast().success('Deplace dans la corbeille.', { label: 'Annuler', handler })
    await nextTick()

    const action = wrapper.find('.app-toast__action')
    expect(action.text()).toBe('Annuler')
    expect(action.attributes('type')).toBe('button')
    await action.trigger('click')
    expect(handler).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.app-toast').exists()).toBe(false)
  })

  it('pas de bouton d action sans action', async () => {
    const wrapper = mount(AppToast)
    useToast().success('Enregistre')
    await nextTick()
    expect(wrapper.find('.app-toast__action').exists()).toBe(false)
  })

  it('le bouton d action est decrit par le message et suspend la fermeture au focus', async () => {
    const handler = vi.fn()
    const wrapper = mount(AppToast, { attachTo: document.body })
    useToast().success('Deplace dans la corbeille.', { label: 'Annuler', handler })
    await nextTick()

    const action = wrapper.get('.app-toast__action')
    const message = wrapper.get(`#${action.attributes('aria-describedby')!}`)
    expect(message.text()).toBe('Deplace dans la corbeille.')

    // Focus clavier sur le bouton : le toast ne disparait pas, meme apres le delai.
    await action.trigger('focusin')
    vi.advanceTimersByTime(ACTION_TOAST_DURATION_MS * 2)
    await nextTick()
    expect(wrapper.find('.app-toast__action').exists()).toBe(true)
    wrapper.unmount()
  })
})
