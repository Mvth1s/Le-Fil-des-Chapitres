import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import TrashPage from '~/pages/catalogue/corbeille.vue'
import type { TrashedWebtoon } from '~/types/webtoon'

function makeItem(id: string, title: string): TrashedWebtoon {
  return {
    id,
    title,
    author: 'Auteur',
    description: null,
    coverUrl: null,
    chaptersTotal: null,
    link: null,
    publicationStatus: 'ongoing',
    releaseDay: null,
    releaseFrequency: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: '2026-12-10T10:00:00.000+00:00',
    purgeAt: '2027-01-09T10:00:00.000+00:00',
    genres: [],
  }
}

const { state, fetchMock, refreshNuxtDataMock } = vi.hoisted(() => ({
  state: {
    items: [] as TrashedWebtoon[],
    error: null as { statusCode: number } | null,
  },
  fetchMock: vi.fn(),
  refreshNuxtDataMock: vi.fn(),
}))

mockNuxtImport('useFetch', () => () =>
  Promise.resolve({
    data: ref(state.error ? null : state.items),
    pending: ref(false),
    error: ref(state.error),
    refresh: vi.fn(),
  })
)
mockNuxtImport('$fetch', () => fetchMock)
mockNuxtImport('refreshNuxtData', () => refreshNuxtDataMock)

beforeEach(() => {
  state.items = []
  state.error = null
  fetchMock.mockReset()
  refreshNuxtDataMock.mockReset()
  useToast().toasts.value = []
})

afterEach(() => {
  document.body.innerHTML = ''
})

function mountPage() {
  return mountSuspended(TrashPage, { attachTo: document.body })
}

function titles(wrapper: VueWrapper) {
  return wrapper.findAll('.trash-row__title').map((title) => title.text())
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

describe('page Corbeille', () => {
  it('etat vide : message et lien vers le catalogue', async () => {
    const wrapper = await mountPage()
    expect(wrapper.text()).toContain('La corbeille est vide')
    expect(wrapper.find('a[href="/catalogue"]').exists()).toBe(true)
  })

  it('erreur de chargement : message et bouton Reessayer', async () => {
    state.error = { statusCode: 500 }
    const wrapper = await mountPage()
    expect(wrapper.text()).toContain('Impossible de charger la corbeille')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Réessayer')).toBe(true)
  })

  it('liste les webtoons avec la date de suppression et la date de purge', async () => {
    state.items = [makeItem('w-1', 'Solo Leveling'), makeItem('w-2', 'Lore Olympus')]
    const wrapper = await mountPage()
    expect(titles(wrapper)).toEqual(['Solo Leveling', 'Lore Olympus'])
    const row = wrapper.get('.trash-row').text()
    expect(row).toContain('Supprimé le 10/12/2026')
    expect(row).toContain('Suppression définitive le 09/01/2027')
  })

  it('restaurer : POST restore, rafraichit catalogue et liste, retire la ligne', async () => {
    state.items = [makeItem('w-1', 'Solo Leveling'), makeItem('w-2', 'Lore Olympus')]
    fetchMock.mockResolvedValueOnce({})
    const wrapper = await mountPage()

    await wrapper.get('button[aria-label="Restaurer Solo Leveling"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/webtoons/w-1/restore', { method: 'POST' })
    expect(refreshNuxtDataMock).toHaveBeenCalledWith(['webtoons-list', 'user-list'])
    expect(titles(wrapper)).toEqual(['Lore Olympus'])
    expect(useToast().toasts.value.map((t) => t.message)).toEqual([
      'Solo Leveling a été restauré.',
    ])
  })

  it('restauration refusee (409) : message du backend, la ligne reste', async () => {
    state.items = [makeItem('w-1', 'Solo Leveling')]
    fetchMock.mockRejectedValueOnce({
      statusCode: 409,
      data: { errors: [{ message: 'Le titre est déjà utilisé.' }] },
    })
    const wrapper = await mountPage()

    await wrapper.get('button[aria-label="Restaurer Solo Leveling"]').trigger('click')
    await flushPromises()

    expect(titles(wrapper)).toEqual(['Solo Leveling'])
    expect(refreshNuxtDataMock).not.toHaveBeenCalled()
    expect(useToast().toasts.value).toEqual([
      expect.objectContaining({ type: 'error', message: 'Le titre est déjà utilisé.' }),
    ])
  })

  it('suppression definitive apres confirmation (DELETE /api/trash/:id)', async () => {
    state.items = [makeItem('w-1', 'Solo Leveling'), makeItem('w-2', 'Lore Olympus')]
    fetchMock.mockResolvedValueOnce(undefined)
    const wrapper = await mountPage()

    await wrapper
      .get('button[aria-label="Supprimer définitivement Solo Leveling"]')
      .trigger('click')
    await flushPromises()
    expect(dialog()?.textContent).toContain('Cette action est irréversible.')

    dialogButton('Supprimer définitivement').click()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/trash/w-1', { method: 'DELETE' })
    expect(titles(wrapper)).toEqual(['Lore Olympus'])
  })

  it('annuler la confirmation ne supprime rien', async () => {
    state.items = [makeItem('w-1', 'Solo Leveling')]
    const wrapper = await mountPage()

    await wrapper
      .get('button[aria-label="Supprimer définitivement Solo Leveling"]')
      .trigger('click')
    await flushPromises()
    dialogButton('Annuler').click()
    await flushPromises()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(titles(wrapper)).toEqual(['Solo Leveling'])
  })

  it('focus apres restauration : ligne suivante, sinon titre de la page', async () => {
    state.items = [makeItem('w-1', 'Solo Leveling'), makeItem('w-2', 'Lore Olympus')]
    fetchMock.mockResolvedValue({})
    const wrapper = await mountPage()

    await wrapper.get('button[aria-label="Restaurer Solo Leveling"]').trigger('click')
    await flushPromises()
    expect(document.activeElement?.classList.contains('trash-row')).toBe(true)
    expect(document.activeElement?.textContent).toContain('Lore Olympus')

    await wrapper.get('button[aria-label="Restaurer Lore Olympus"]').trigger('click')
    await flushPromises()
    expect(document.activeElement?.tagName).toBe('H1')
    expect(document.activeElement?.textContent).toBe('Corbeille')
  })

  it('focus apres suppression definitive de la derniere ligne : ligne precedente', async () => {
    state.items = [makeItem('w-1', 'Solo Leveling'), makeItem('w-2', 'Lore Olympus')]
    fetchMock.mockResolvedValueOnce(undefined)
    const wrapper = await mountPage()

    await wrapper
      .get('button[aria-label="Supprimer définitivement Lore Olympus"]')
      .trigger('click')
    await flushPromises()
    dialogButton('Supprimer définitivement').click()
    await flushPromises()

    expect(dialog()).toBeNull()
    expect(document.activeElement?.classList.contains('trash-row')).toBe(true)
    expect(document.activeElement?.textContent).toContain('Solo Leveling')
  })

  it('la date de purge affichee vient de purgeAt renvoye par le backend', async () => {
    state.items = [{ ...makeItem('w-1', 'Solo Leveling'), purgeAt: '2027-03-01T10:00:00.000Z' }]
    const wrapper = await mountPage()
    expect(wrapper.get('.trash-row').text()).toContain('Suppression définitive le 01/03/2027')
  })
})

describe('page Corbeille : refus de l administrateur (roadmap etape 25)', () => {
  it('chargement refuse (403) : message dedie, sans Reessayer', async () => {
    state.error = { statusCode: 403 }
    const wrapper = await mountPage()
    expect(wrapper.get('.error-box').text()).toBe("Action réservée à l'administrateur.")
    expect(wrapper.findAll('button').some((b) => b.text() === 'Réessayer')).toBe(false)
  })

  it('suppression definitive refusee (403) : toast dedie, la ligne reste', async () => {
    state.items = [makeItem('w-1', 'Solo Leveling')]
    fetchMock.mockRejectedValueOnce({ statusCode: 403 })
    const wrapper = await mountPage()

    await wrapper
      .get('button[aria-label="Supprimer définitivement Solo Leveling"]')
      .trigger('click')
    await flushPromises()
    dialogButton('Supprimer définitivement').click()
    await flushPromises()

    expect(titles(wrapper)).toEqual(['Solo Leveling'])
    expect(useToast().toasts.value).toEqual([
      expect.objectContaining({ type: 'error', message: "Action réservée à l'administrateur." }),
    ])
  })
})
