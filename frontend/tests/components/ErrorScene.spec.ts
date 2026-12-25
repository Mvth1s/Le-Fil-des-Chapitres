import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ErrorScene from '~/components/ErrorScene.vue'

describe('ErrorScene', () => {
  it.each([
    [404, 'Tu as perdu le fil', 'Yoo Joonghyuk'],
    [403, 'Chapitre réservé', 'Khun'],
    [503, 'Pause entre deux saisons', 'Sung Jinwoo'],
    [500, 'Rebondissement', 'Regis'],
  ])('%i : titre, replique et credit', async (status, title, character) => {
    const wrapper = await mountSuspended(ErrorScene, { props: { status } })
    expect(wrapper.get('h1').text()).toContain(title)
    expect(wrapper.get('figcaption').text()).toContain(character)
    expect(wrapper.get('[lang="en"]').text()).toBe(errorScene(status).quoteEn)
  })
})
