import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ThemeSwitcher from '~/components/ThemeSwitcher.vue'
import { THEME_STORAGE_KEY } from '~/utils/theme'

beforeEach(() => {
  window.localStorage.clear()
  useState('theme-choice').value = 'light'
  useState('theme-ready').value = true
})

afterEach(() => {
  document.documentElement.removeAttribute('data-theme')
})

describe('ThemeSwitcher', () => {
  it('is a labelled radio group with Clair / Sombre / Systeme', async () => {
    const wrapper = await mountSuspended(ThemeSwitcher)
    expect(wrapper.find('fieldset legend').text()).toBe('Thème')
    const radios = wrapper.findAll('input[type="radio"]')
    expect(radios).toHaveLength(3)
    // Un seul nom de groupe : fleches du clavier natives entre les options.
    expect(new Set(radios.map((r) => r.attributes('name'))).size).toBe(1)
    expect(wrapper.findAll('label').map((l) => l.text())).toEqual(['Clair', 'Sombre', 'Système'])
  })

  // Avant la relecture du choix memorise (montage de l'app), le selecteur
  // est masque mais garde sa place : pas de "Clair" coche en theme sombre.
  it('stays hidden until the stored choice is read', async () => {
    useState('theme-ready').value = false
    const wrapper = await mountSuspended(ThemeSwitcher)
    expect(wrapper.find('fieldset').classes()).toContain('is-pending')

    useState('theme-ready').value = true
    await nextTick()
    expect(wrapper.find('fieldset').classes()).not.toContain('is-pending')
  })

  it('checks Clair by default', async () => {
    const wrapper = await mountSuspended(ThemeSwitcher)
    const checked = wrapper.findAll<HTMLInputElement>('input').filter((r) => r.element.checked)
    expect(checked.map((r) => r.element.value)).toEqual(['light'])
  })

  it('applies and stores the chosen theme', async () => {
    const wrapper = await mountSuspended(ThemeSwitcher)
    await wrapper.find('input[value="dark"]').setValue(true)
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')

    await wrapper.find('input[value="light"]').setValue(true)
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })
})
