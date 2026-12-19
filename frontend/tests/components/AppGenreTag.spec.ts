import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AppGenreTag from '~/components/AppGenreTag.vue'

// Les couleurs sont des tokens CSS (theme clair ou sombre) : le style
// inline porte les var() de la teinte et de l'encre de la famille.
function colors(name: string) {
  const el = mount(AppGenreTag, { props: { name } }).element as HTMLElement
  return { text: el.textContent.trim(), bg: el.style.backgroundColor, fg: el.style.color }
}

describe('AppGenreTag', () => {
  it('affiche un genre connu dans sa teinte', () => {
    const { text, bg, fg } = colors('Romance')
    expect(text).toBe('Romance')
    expect(bg).toBe('var(--color-rose-tint)')
    expect(fg).toBe('var(--color-rose-ink)')
  })

  it('replie un genre inconnu sur la teinte neutre', () => {
    const { text, bg, fg } = colors('Inconnu')
    expect(text).toBe('Inconnu')
    expect(bg).toBe('var(--color-bg-sunken)')
    expect(fg).toBe('var(--color-text)')
  })
})
