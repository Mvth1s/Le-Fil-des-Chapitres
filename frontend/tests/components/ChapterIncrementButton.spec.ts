import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ChapterIncrementButton from '~/components/ChapterIncrementButton.vue'

describe('ChapterIncrementButton', () => {
  it('nom accessible avec le titre, clic qui emet increment', async () => {
    const wrapper = mount(ChapterIncrementButton, { props: { title: 'Solo Leveling' } })
    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe('+1 chapitre, Solo Leveling')
    expect(button.text()).toBe('+1 chapitre')
    await button.trigger('click')
    expect(wrapper.emitted('increment')).toHaveLength(1)
  })

  it('busy : reste focusable mais n emet rien', async () => {
    const wrapper = mount(ChapterIncrementButton, { props: { title: 'X', busy: true } })
    const button = wrapper.get('button')
    expect(button.attributes('disabled')).toBeUndefined()
    expect(button.attributes('aria-disabled')).toBe('true')
    await button.trigger('click')
    expect(wrapper.emitted('increment')).toBeUndefined()
  })
})
