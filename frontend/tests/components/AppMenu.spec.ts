import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { h } from 'vue'
import AppMenu from '~/components/AppMenu.vue'

let wrapper: VueWrapper

async function mountOpen() {
  wrapper = await mountSuspended(AppMenu, {
    route: '/',
    attachTo: document.body,
    props: { label: 'Réglages' },
    slots: {
      button: () => 'R',
      default: () => [h('button', { class: 'inside' }, 'Dedans'), h('a', { href: '#x' }, 'Lien')],
    },
  })
  await wrapper.find('button').trigger('click')
}

const button = () => wrapper.find('button')
const isOpen = () => button().attributes('aria-expanded') === 'true'

afterEach(() => { wrapper.unmount(); })

describe('AppMenu', () => {
  it('ouvre un panneau relie au bouton', async () => {
    await mountOpen()
    expect(button().attributes('aria-label')).toBe('Réglages')
    expect(isOpen()).toBe(true)
    const id = button().attributes('aria-controls')
    expect(wrapper.find(`[id="${String(id)}"] .inside`).exists()).toBe(true)
  })

  it('Echap ferme et rend le focus au bouton', async () => {
    await mountOpen()
    const inside = wrapper.find<HTMLButtonElement>('.inside')
    inside.element.focus()
    await inside.trigger('keydown', { key: 'Escape' })
    expect(isOpen()).toBe(false)
    expect(document.activeElement).toBe(button().element)
  })

  it('se ferme au clic ailleurs et sur un lien, pas sur un bouton du panneau', async () => {
    await mountOpen()
    await wrapper.find('.inside').trigger('pointerdown')
    await wrapper.find('.inside').trigger('click')
    expect(isOpen()).toBe(true)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(isOpen()).toBe(false)

    await button().trigger('click')
    await wrapper.find('a').trigger('click')
    expect(isOpen()).toBe(false)
  })

  it('se ferme quand le focus sort et au changement de page', async () => {
    await mountOpen()
    await wrapper.find('.inside').trigger('focusout', { relatedTarget: document.body })
    expect(isOpen()).toBe(false)

    await button().trigger('click')
    await useRouter().push('/catalogue')
    await flushPromises()
    expect(isOpen()).toBe(false)
  })
})
