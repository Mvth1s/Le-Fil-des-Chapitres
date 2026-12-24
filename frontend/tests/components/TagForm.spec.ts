import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import TagForm from '~/components/TagForm.vue'
import type { Tag } from '~/types/tag'

const TAG: Tag = {
  id: 't-1',
  userId: 'u1',
  name: 'Relecture',
  color: 'blue',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

function mountForm(props: Record<string, unknown> = {}) {
  return mount(TagForm, { props, attachTo: document.body })
}

async function submit(wrapper: ReturnType<typeof mountForm>) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('TagForm', () => {
  it('creation : vert olive par defaut, cinq couleurs en boutons radio dans un fieldset', () => {
    const wrapper = mountForm()
    expect(wrapper.get('legend').text()).toBe('Couleur')
    const radios = wrapper.findAll('input[type="radio"]')
    expect(radios.map((radio) => radio.element.closest('label')?.textContent.trim())).toEqual([
      'Vert olive',
      'Bleu poudré',
      'Rose poudré',
      'Beige',
      'Doré',
    ])
    expect((radios[0]!.element as HTMLInputElement).checked).toBe(true)
    expect(wrapper.get('button[type="submit"]').text()).toBe('Créer le tag')
    wrapper.unmount()
  })

  it('emet le nom nettoye et la couleur choisie', async () => {
    const wrapper = mountForm()
    await wrapper.get('input[type="text"]').setValue('  Coup de coeur ')
    await wrapper.findAll('input[type="radio"]')[4]!.setValue(true)
    await submit(wrapper)
    expect(wrapper.emitted('submit')).toEqual([[{ name: 'Coup de coeur', color: 'accent' }]])
    wrapper.unmount()
  })

  it('modification : pre-remplit le tag et refuse le nom d un autre tag', async () => {
    const wrapper = mountForm({ tag: TAG, existingNames: ['Favori'] })
    const input = wrapper.get('input[type="text"]')
    expect((input.element as HTMLInputElement).value).toBe('Relecture')
    expect((wrapper.findAll('input[type="radio"]')[1]!.element as HTMLInputElement).checked).toBe(
      true
    )

    await input.setValue('FAVORI')
    await submit(wrapper)
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Tu as déjà un tag avec ce nom.')
    expect(document.activeElement).toBe(input.element)
    wrapper.unmount()
  })

  it('nom vide : erreur sous le champ, rien n est emis', async () => {
    const wrapper = mountForm()
    await submit(wrapper)
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.get('input[type="text"]').attributes('aria-invalid')).toBe('true')
    wrapper.unmount()
  })

  it('affiche les erreurs serveur et l erreur globale', () => {
    const wrapper = mountForm({
      errors: { color: 'Choisis une couleur parmi celles proposées.' },
      globalError: 'Tu as atteint la limite de 50 tags.',
    })
    expect(wrapper.get('[role="alert"]').text()).toBe('Tu as atteint la limite de 50 tags.')
    expect(wrapper.text()).toContain('Choisis une couleur parmi celles proposées.')
    wrapper.unmount()
  })
})
