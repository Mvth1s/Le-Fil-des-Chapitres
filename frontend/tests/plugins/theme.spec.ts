import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { THEME_STORAGE_KEY } from '~/utils/theme'

// plugins/theme.client.ts est charge par l'environnement nuxt de Vitest.
// L'evenement storage n'est emis par le navigateur que dans les AUTRES
// onglets : on le simule ici.
function storageEvent(key: string | null, newValue: string | null) {
  window.dispatchEvent(new StorageEvent('storage', { key, newValue }))
}

beforeEach(async () => {
  useState('theme-choice').value = 'light'
  await nextTick()
})

afterEach(() => {
  document.documentElement.removeAttribute('data-theme')
})

describe('theme plugin, cross-tab sync', () => {
  it('applies a choice made in another tab', async () => {
    storageEvent(THEME_STORAGE_KEY, 'dark')
    expect(useState('theme-choice').value).toBe('dark')
    await nextTick()
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('ignores other keys', () => {
    storageEvent('other-key', 'dark')
    expect(useState('theme-choice').value).toBe('light')
  })

  it('falls back to light on an invalid value or a cleared storage', () => {
    storageEvent(THEME_STORAGE_KEY, 'dark')
    storageEvent(THEME_STORAGE_KEY, 'garbage')
    expect(useState('theme-choice').value).toBe('light')

    storageEvent(THEME_STORAGE_KEY, 'dark')
    storageEvent(null, null)
    expect(useState('theme-choice').value).toBe('light')
  })
})
