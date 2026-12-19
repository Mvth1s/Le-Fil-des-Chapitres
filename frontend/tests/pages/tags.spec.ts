import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import TagsPage from '~/pages/liste/tags.vue'
import type { TagWithCount } from '~/types/tag'

function makeTag(id: string, name: string, entriesCount = 0): TagWithCount {
  return {
    id,
    userId: 'user-1',
    name,
    color: 'blue',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    entriesCount,
  }
}

const { state, fetchMock } = vi.hoisted(() => ({
  state: { tags: [] as TagWithCount[] },
  fetchMock: vi.fn(),
}))

mockNuxtImport('useFetch', () => () =>
  Promise.resolve({
    data: ref(state.tags),
    pending: ref(false),
    error: ref(null),
    refresh: vi.fn(),
  })
)
mockNuxtImport('$fetch', () => fetchMock)

beforeEach(() => {
  state.tags = []
  fetchMock.mockReset()
  useToast().toasts.value = []
})

afterEach(() => {
  document.body.innerHTML = ''
})

function mountPage() {
  return mountSuspended(TagsPage, { attachTo: document.body })
}

function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"]')
}

function dialogButton(label: string) {
  const button = Array.from(dialog()?.querySelectorAll<HTMLElement>('button') ?? []).find(
    (b) => b.textContent.trim() === label
  )
  if (!button) throw new Error(`bouton de modale introuvable : ${label}`)
  return button
}

function rows(wrapper: Awaited<ReturnType<typeof mountPage>>) {
  return wrapper.findAll('.tag-row').map((row) => [
    row.get('.tag-pill').text(),
    row.get('.tag-row__count').text(),
  ])
}

async function fillAndSubmit(name: string) {
  const input = dialog()!.querySelector<HTMLInputElement>('input[type="text"]')!
  input.value = name
  input.dispatchEvent(new Event('input'))
  await flushPromises()
  dialog()!.querySelector('form')!.dispatchEvent(new Event('submit'))
  await flushPromises()
}

describe('page tags', () => {
  it('etat vide : invitation a creer un tag et lien de retour vers la liste', async () => {
    const wrapper = await mountPage()
    expect(wrapper.text()).toContain('Aucun tag pour le moment')
    expect(wrapper.find('a[href="/liste"]').exists()).toBe(true)
  })

  it('liste les tags avec leur nombre de titres', async () => {
    state.tags = [makeTag('t-1', 'Favori', 1), makeTag('t-2', 'Relecture', 3)]
    const wrapper = await mountPage()
    expect(rows(wrapper)).toEqual([
      ['Favori', '1 titre'],
      ['Relecture', '3 titres'],
    ])
  })

  it('cree un tag par POST et l insere a sa place alphabetique', async () => {
    state.tags = [makeTag('t-1', 'Favori'), makeTag('t-2', 'Relecture')]
    fetchMock.mockResolvedValueOnce(makeTag('t-3', 'Lu en VO'))
    const wrapper = await mountPage()

    await wrapper.findAll('button').find((b) => b.text() === 'Nouveau tag')!.trigger('click')
    await flushPromises()
    await fillAndSubmit('Lu en VO')

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/user\/tags$/),
      expect.objectContaining({ method: 'POST', body: { name: 'Lu en VO', color: 'primary' } })
    )
    expect(rows(wrapper).map(([name]) => name)).toEqual(['Favori', 'Lu en VO', 'Relecture'])
    expect(dialog()).toBeNull()
    expect(useToast().toasts.value.map((t) => t.message)).toContain('Le tag a été créé.')
  })

  it('renomme un tag par PUT', async () => {
    state.tags = [makeTag('t-1', 'Favori', 2)]
    fetchMock.mockResolvedValueOnce(makeTag('t-1', 'Coup de coeur', 2))
    const wrapper = await mountPage()

    await wrapper.get('button[aria-label="Modifier le tag Favori"]').trigger('click')
    await flushPromises()
    await fillAndSubmit('Coup de coeur')

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/user/tags/t-1'),
      expect.objectContaining({ method: 'PUT', body: { name: 'Coup de coeur', color: 'blue' } })
    )
    expect(rows(wrapper)).toEqual([['Coup de coeur', '2 titres']])
  })

  it('erreur 422 du serveur : message sous le champ, modale ouverte', async () => {
    state.tags = []
    fetchMock.mockRejectedValueOnce({
      statusCode: 422,
      data: { errors: [{ field: 'name', message: 'Tu as déjà un tag avec ce nom.' }] },
    })
    const wrapper = await mountPage()
    await wrapper.findAll('button').find((b) => b.text() === 'Créer un tag')!.trigger('click')
    await flushPromises()
    await fillAndSubmit('Doublon')

    expect(dialog()?.textContent).toContain('Tu as déjà un tag avec ce nom.')
  })

  it('supprime un tag apres confirmation (DELETE)', async () => {
    state.tags = [makeTag('t-1', 'Favori', 2), makeTag('t-2', 'Relecture')]
    fetchMock.mockResolvedValueOnce(undefined)
    const wrapper = await mountPage()

    await wrapper.get('button[aria-label="Supprimer le tag Favori"]').trigger('click')
    await flushPromises()
    expect(dialog()?.textContent).toContain('Les titres restent dans ta liste.')

    dialogButton('Supprimer').click()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/user/tags/t-1'),
      expect.objectContaining({ method: 'DELETE' })
    )
    expect(rows(wrapper).map(([name]) => name)).toEqual(['Relecture'])
  })

  it('annuler la suppression ne supprime rien', async () => {
    state.tags = [makeTag('t-1', 'Favori')]
    const wrapper = await mountPage()
    await wrapper.get('button[aria-label="Supprimer le tag Favori"]').trigger('click')
    await flushPromises()
    dialogButton('Annuler').click()
    await flushPromises()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(rows(wrapper)).toHaveLength(1)
  })
})
