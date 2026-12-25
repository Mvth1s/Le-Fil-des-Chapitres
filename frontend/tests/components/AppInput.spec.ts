import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import AppInput from '~/components/AppInput.vue'

describe('AppInput : aide et erreur', () => {
  it('rend le hint et le lie au champ', () => {
    const wrapper = mount(AppInput, { props: { label: 'URL', hint: 'Adresse https' } })
    const hint = wrapper.get('.app-input__hint')
    expect(hint.text()).toBe('Adresse https')
    expect(wrapper.get('input').attributes('aria-describedby')).toBe(hint.attributes('id'))
  })

  it('aria-describedby contient l id de l aide et celui de l erreur', () => {
    const wrapper = mount(AppInput, {
      props: { label: 'URL', hint: 'Adresse https', error: 'URL invalide' },
    })
    const ids = wrapper.get('input').attributes('aria-describedby')?.split(' ')
    expect(ids).toEqual([
      wrapper.get('.app-input__hint').attributes('id'),
      wrapper.get('.app-input__error').attributes('id'),
    ])
    expect(wrapper.get('input').attributes('aria-invalid')).toBe('true')
  })

  it('sans aide ni erreur : pas d aria-describedby', () => {
    const wrapper = mount(AppInput, { props: { label: 'URL' } })
    expect(wrapper.find('.app-input__hint').exists()).toBe(false)
    expect(wrapper.get('input').attributes('aria-describedby')).toBeUndefined()
  })
})

describe('AppInput : mot de passe', () => {
  it('affiche puis masque le mot de passe, sans toucher a la valeur', async () => {
    const wrapper = mount(AppInput, {
      props: { label: 'Mot de passe', type: 'password', modelValue: 'lanterne' },
    })
    const reveal = wrapper.get('button')
    expect(reveal.attributes('type')).toBe('button')
    expect(reveal.attributes('aria-label')).toBe('Afficher le mot de passe')
    expect(reveal.attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('input').attributes('type')).toBe('password')

    await reveal.trigger('click')
    expect(reveal.attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('input').attributes('type')).toBe('text')
    expect(wrapper.get('input').element.value).toBe('lanterne')

    await reveal.trigger('click')
    expect(wrapper.get('input').attributes('type')).toBe('password')
  })

  it('masque le mot de passe a l envoi du formulaire', async () => {
    const wrapper = mount(
      () => h('form', [h(AppInput, { type: 'password' })]),
      { attachTo: document.body }
    )
    await wrapper.get('button').trigger('click')
    expect(wrapper.get('input').attributes('type')).toBe('text')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('input').attributes('type')).toBe('password')
    wrapper.unmount()
  })

  it('pas de bouton sur un autre champ', () => {
    expect(mount(AppInput, { props: { type: 'email' } }).find('button').exists()).toBe(false)
  })
})
