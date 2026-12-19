import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import TagPill from '~/components/TagPill.vue'

describe('TagPill', () => {
  it('affiche le nom sur la teinte claire, point decoratif de la couleur pleine', () => {
    const wrapper = mount(TagPill, { props: { name: 'Relecture', color: 'rose' } })
    expect(wrapper.text()).toBe('Relecture')
    expect(wrapper.attributes('style')).toContain('var(--color-rose-tint)')
    const dot = wrapper.get('.tag-pill__dot')
    expect(dot.attributes('aria-hidden')).toBe('true')
    expect(dot.attributes('style')).toContain('var(--color-rose)')
  })
})
