import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ComptePage from '~/pages/compte.vue'
import ConfidentialitePage from '~/pages/confidentialite.vue'
import CookiesPage from '~/pages/cookies.vue'
import MentionsPage from '~/pages/mentions-legales.vue'
import SignalementPage from '~/pages/signalement.vue'

const { fetchMock, navigateToMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  navigateToMock: vi.fn(),
}))
mockNuxtImport('$fetch', () => fetchMock)
mockNuxtImport('navigateTo', () => navigateToMock)

const USER = {
  id: 'u-1',
  username: 'lectrice',
  email: 'lectrice@example.com',
  role: 'user',
  createdAt: '2026-12-23T23:30:00.000Z',
}
const PASSWORD = 'lanterne brume violon'

beforeEach(() => {
  useState('auth-user').value = { ...USER }
  fetchMock.mockReset()
  navigateToMock.mockReset()
})
afterEach(() => {
  document.body.innerHTML = ''
})

async function fill(wrapper: VueWrapper, name: string, value: string) {
  await wrapper.get(`input[name="${name}"]`).setValue(value)
}

async function openPassword(wrapper: VueWrapper) {
  const open = wrapper.findAll('button').find((b) => b.text() === 'Changer le mot de passe')!
  await open.trigger('click')
  await flushPromises()
}

describe('page /compte', () => {
  it("affiche le compte, date d'inscription a l'heure de Paris", async () => {
    const wrapper = await mountSuspended(ComptePage, { route: '/compte' })
    const text = wrapper.get('dl').text()
    expect(text).toContain('lectrice@example.com')
    expect(text).toContain('24 décembre 2026')
    expect(text).toContain('Membre')
  })

  it('change le mot de passe, referme et vide le formulaire', async () => {
    fetchMock.mockResolvedValue(undefined)
    const wrapper = await mountSuspended(ComptePage, { route: '/compte' })
    await openPassword(wrapper)
    await fill(wrapper, 'current-password', 'ancien')
    await fill(wrapper, 'new-password', PASSWORD)
    await fill(wrapper, 'confirm-password', PASSWORD)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/user/password', {
      method: 'PUT',
      body: { currentPassword: 'ancien', password: PASSWORD },
    })
    expect(wrapper.find('form').exists()).toBe(false)
    await openPassword(wrapper)
    expect(wrapper.get<HTMLInputElement>('input[name="new-password"]').element.value).toBe('')
  })

  it("affiche les erreurs du backend et n'envoie rien si la confirmation differe", async () => {
    const wrapper = await mountSuspended(ComptePage, { route: '/compte' })
    await openPassword(wrapper)
    await fill(wrapper, 'current-password', 'ancien')
    await fill(wrapper, 'new-password', PASSWORD)
    await fill(wrapper, 'confirm-password', 'autre')
    await wrapper.get('form').trigger('submit')
    expect(fetchMock).not.toHaveBeenCalled()

    fetchMock.mockRejectedValue(
      Object.assign(new Error('422'), {
        statusCode: 422,
        data: { errors: [{ field: 'currentPassword', message: 'Pas le bon.' }] },
      })
    )
    await fill(wrapper, 'confirm-password', PASSWORD)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Pas le bon.')
  })

  it('formulaire de mot de passe : focus a l ouverture, rendu au bouton par Annuler', async () => {
    const wrapper = await mountSuspended(ComptePage, { route: '/compte', attachTo: document.body })
    await openPassword(wrapper)
    expect(document.activeElement).toBe(wrapper.get('input[name="current-password"]').element)
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Annuler')!
      .trigger('click')
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
    expect(document.activeElement?.textContent.trim()).toBe('Changer le mot de passe')
    wrapper.unmount()
  })

  it('supprime le compte apres confirmation par mot de passe', async () => {
    fetchMock.mockResolvedValue(undefined)
    const wrapper = await mountSuspended(ComptePage, { route: '/compte' })
    const open = wrapper.findAll('button').find((b) => b.text() === 'Supprimer mon compte')!
    await open.trigger('click')
    const dialog = document.querySelector('[role="dialog"]')!
    const input = dialog.querySelector<HTMLInputElement>('input[type="password"]')!
    input.value = 'ancien'
    input.dispatchEvent(new Event('input'))
    await flushPromises()
    dialog.querySelector('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/user/account', {
      method: 'DELETE',
      body: { currentPassword: 'ancien' },
    })
    expect(useState('auth-user').value).toBeNull()
    expect(navigateToMock).toHaveBeenCalledWith('/catalogue')
  })

  it("l'administrateur n'a pas de bouton de suppression", async () => {
    useState('auth-user').value = { ...USER, role: 'admin' }
    const wrapper = await mountSuspended(ComptePage, { route: '/compte' })
    expect(wrapper.findAll('button').map((b) => b.text())).not.toContain('Supprimer mon compte')
    expect(wrapper.text()).toContain('ne peut pas être supprimé')
  })
})

describe('pages legales', () => {
  it('mentions legales : hebergeurs, adresses et contact', async () => {
    const wrapper = await mountSuspended(MentionsPage, { route: '/mentions-legales' })
    for (const expected of ['Mvth1s', '75008 Paris', 'Covina', '@pm.me', 'non professionnel']) {
      expect(wrapper.text()).toContain(expected)
    }
  })

  it('cookies : chaque nom utilise par le site est liste', async () => {
    const wrapper = await mountSuspended(CookiesPage, { route: '/cookies' })
    for (const name of ['lfdc_session', LOCALE_COOKIE, THEME_STORAGE_KEY]) {
      expect(wrapper.text()).toContain(name)
    }
  })

  it('signalement : e-mail prerempli avec les elements demandes', async () => {
    const wrapper = await mountSuspended(SignalementPage, { route: '/signalement' })
    const href = wrapper.get('a.app-button').attributes('href') ?? ''
    expect(href).toContain(`mailto:${CONTACT_EMAIL}?subject=`)
    expect(decodeURIComponent(href)).toContain('Je déclare de bonne foi')
  })

  it('sont toutes lisibles sans compte', () => {
    for (const page of LEGAL_PAGES) expect(isPublicPage(page.to)).toBe(true)
  })
})

describe('page /confidentialite', () => {
  it('nomme les hebergeurs, le contact et la CNIL', async () => {
    const wrapper = await mountSuspended(ConfidentialitePage, { route: '/confidentialite' })
    for (const expected of ['alwaysdata', 'Vercel', 'CNIL', '@pm.me', 'Mvth1s']) {
      expect(wrapper.text()).toContain(expected)
    }
  })
})
