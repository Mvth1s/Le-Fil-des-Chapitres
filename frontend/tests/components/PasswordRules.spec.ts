import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PasswordRules from '~/components/PasswordRules.vue'

const states = (props: { password: string; username?: string; email?: string }) => {
  const wrapper = mount(PasswordRules, { props })
  return wrapper.findAll('li').map((item) => item.classes('is-ok'))
}

describe('PasswordRules', () => {
  it('memes regles que le backend', () => {
    expect(readFileSync('app/utils/password_rules.ts', 'utf8')).toBe(
      readFileSync('../backend/app/services/password_rules.ts', 'utf8')
    )
  })

  it('suit la saisie regle par regle', () => {
    expect(states({ password: '' })).toEqual([false, false, false])
    expect(states({ password: 'corail tam' })).toEqual([false, true, true])
    expect(states({ password: 'corail tambour givre' })).toEqual([true, true, true])
    expect(states({ password: 'lectrice1234', username: 'lectrice' })).toEqual([true, true, false])
  })

  it('compte les caracteres et annonce les regles respectees', async () => {
    const wrapper = mount(PasswordRules, { props: { password: 'corail tam' } })
    expect(wrapper.text()).toContain('10 / 12')
    expect(wrapper.get('[role="status"]').text()).toBe('2 règles sur 3 respectées')
    await wrapper.setProps({ password: 'corail tambour givre' })
    expect(wrapper.text()).toContain('20 caractères')
    expect(wrapper.get('[role="status"]').text()).toBe('3 règles sur 3 respectées')
  })

  it('sans compte connu : ne promet que ce que le backend verifie', () => {
    const wrapper = mount(PasswordRules, { props: { password: '' } })
    expect(wrapper.text()).toContain('Pas construit sur le nom du site')
    expect(wrapper.text()).not.toContain('pseudo')
  })
})
