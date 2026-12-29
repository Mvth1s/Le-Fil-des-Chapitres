import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import AppNavbar from '~/components/AppNavbar.vue'

// navigateTo est un auto-import Nuxt : on remplace l'import pour observer
// l'appel sans naviguer.
const { navigateToMock, fetchMock } = vi.hoisted(() => ({
  navigateToMock: vi.fn(),
  fetchMock: vi.fn(),
}))
mockNuxtImport('navigateTo', () => navigateToMock)
// Deconnexion (roadmap etape 24).
mockNuxtImport('$fetch', () => fetchMock)

beforeEach(() => {
  navigateToMock.mockReset()
})

type Wrapper = VueWrapper

function navLinks(wrapper: Wrapper) {
  return wrapper.findAll('nav[aria-label="Navigation principale"] a')
}

function linkByLabel(wrapper: Wrapper, label: string) {
  const link = navLinks(wrapper).find((a) => a.text() === label)
  if (!link) throw new Error(`Lien "${label}" introuvable`)
  return link
}

describe('AppNavbar', () => {
  it('affiche les 4 liens de navigation principale avec leurs href', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    expect(navLinks(wrapper).map((a) => [a.text(), a.attributes('href')])).toEqual([
      ['Accueil', '/'],
      ['Catalogue', '/catalogue'],
      ['Ma liste', '/liste'],
      ['Statistiques', '/statistiques'],
    ])
  })

  it('sur / : seul Accueil est la page courante', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    expect(navLinks(wrapper).map((a) => a.attributes('aria-current'))).toEqual([
      'page',
      undefined,
      undefined,
      undefined,
    ])
  })

  it('sur /catalogue : aria-current="page" sur Catalogue', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/catalogue' })
    expect(linkByLabel(wrapper, 'Catalogue').attributes('aria-current')).toBe('page')
    expect(linkByLabel(wrapper, 'Accueil').attributes('aria-current')).toBeUndefined()
  })

  it('sur une sous-page /catalogue/123 : aria-current="true" sur Catalogue, rien sur Accueil', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/catalogue/123' })
    expect(linkByLabel(wrapper, 'Catalogue').attributes('aria-current')).toBe('true')
    expect(linkByLabel(wrapper, 'Accueil').attributes('aria-current')).toBeUndefined()
    expect(linkByLabel(wrapper, 'Ma liste').attributes('aria-current')).toBeUndefined()
  })

  it('expose un formulaire de recherche dont le champ est relie a un label', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    const form = wrapper.find('form[role="search"]')
    expect(form.exists()).toBe(true)
    const input = form.find('input')
    const id = input.attributes('id')
    expect(id).toBeTruthy()
    const label = form.find(`label[for="${String(id)}"]`)
    expect(label.exists()).toBe(true)
    expect(label.text()).not.toBe('')
  })

  it('soumettre "solo" navigue vers /catalogue?q=solo', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    await wrapper.find('form[role="search"] input').setValue('  solo ')
    await wrapper.find('form[role="search"]').trigger('submit')
    expect(navigateToMock).toHaveBeenCalledWith({ path: '/catalogue', query: { q: 'solo' } })
  })

  it('soumettre des espaces navigue vers /catalogue sans q', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    await wrapper.find('form[role="search"] input').setValue('   ')
    await wrapper.find('form[role="search"]').trigger('submit')
    expect(navigateToMock).toHaveBeenCalledWith({ path: '/catalogue', query: {} })
  })

  it('le bouton menu bascule aria-expanded et son libelle, et pointe vers le panneau', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    const toggle = wrapper.find('.nav__toggle')
    const panelId = toggle.attributes('aria-controls')
    expect(panelId).toBeTruthy()
    const panel = wrapper.find(`[id="${String(panelId)}"]`)
    expect(panel.exists()).toBe(true)
    // Le panneau contient la navigation et la recherche.
    expect(panel.find('nav[aria-label="Navigation principale"]').exists()).toBe(true)
    expect(panel.find('form[role="search"]').exists()).toBe(true)

    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-label')).toBe('Ouvrir le menu')

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(toggle.attributes('aria-label')).toBe('Fermer le menu')

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })

  it('Echap ferme le menu et rend le focus au bouton', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/', attachTo: document.body })
    const toggle = wrapper.find('.nav__toggle')
    await toggle.trigger('click')
    const input = wrapper.find('form[role="search"] input')
    ;(input.element as HTMLInputElement).focus()

    await input.trigger('keydown', { key: 'Escape' })
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle.element)
    wrapper.unmount()
  })

  it('un clic sur un lien ferme le menu', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    const toggle = wrapper.find('.nav__toggle')
    await toggle.trigger('click')
    await linkByLabel(wrapper, 'Ma liste').trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })

  it('un changement de route ferme le menu', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    const toggle = wrapper.find('.nav__toggle')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')

    await useRouter().push('/statistiques')
    await flushPromises()
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })

  it('images decoratives seulement : logo et drapeau de la langue, sans photo de profil', async () => {
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    expect(wrapper.findAll('img').map((img) => img.attributes('alt'))).toEqual(['', ''])
  })
})

/** Ouvre le menu du compte. */
async function openAccount(wrapper: Wrapper) {
  await wrapper.find('.nav__account button').trigger('click')
}

function buttonByText(wrapper: Wrapper, text: string) {
  return wrapper.findAll('button').find((button) => button.text() === text)
}

describe('AppNavbar - compte (etape 24)', () => {
  it('rond de profil aux initiales, menu ferme au depart, puis deconnexion', async () => {
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(undefined)
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })

    const avatar = wrapper.find('.nav__account button')
    expect(avatar.text()).toBe('LE')
    expect(avatar.attributes('aria-label')).toBe('Menu du compte de lectrice, LE')
    expect(avatar.attributes('aria-expanded')).toBe('false')
    expect(buttonByText(wrapper, 'Se déconnecter')).toBeUndefined()

    await openAccount(wrapper)
    expect(avatar.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('.nav__account').text()).toContain('lectrice')
    expect(wrapper.find('.nav__account a[href="/compte"]').exists()).toBe(true)
    await buttonByText(wrapper, 'Se déconnecter')!.trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
    expect(useState('auth-user').value).toBeNull()
    expect(navigateToMock).toHaveBeenCalledWith('/connexion')
  })

  it('administrateur : demandes en attente sur le rond et dans le menu', async () => {
    useState('auth-user').value = {
      id: '1',
      username: 'lou.martin',
      role: 'admin',
      pendingSignups: 2,
    }
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    const avatar = wrapper.find('.nav__account button')
    expect(avatar.attributes('aria-label')).toBe(
      "Menu du compte de lou.martin, LM, 2 demandes d'inscription à traiter"
    )
    expect(avatar.text()).toContain('LM')
    await openAccount(wrapper)
    expect(wrapper.find('a[href="/demandes"]').text()).toContain('2')
  })

  it('administrateur : chapitres a confirmer, ajoutes au compteur', async () => {
    useState('auth-user').value = {
      id: '1',
      username: 'lou.martin',
      role: 'admin',
      pendingSignups: 1,
      pendingChapterReports: 3,
    }
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    expect(wrapper.find('.nav__account button').attributes('aria-label')).toBe(
      "Menu du compte de lou.martin, LM, 1 demande d'inscription à traiter, 3 chapitres à confirmer"
    )
    expect(wrapper.find('.nav__badge').attributes('data-count')).toBe('4')
    await openAccount(wrapper)
    expect(wrapper.find('a[href="/a-verifier"]').text()).toContain('3')
  })

  it('membre : pas de lien vers les demandes', async () => {
    useState('auth-user').value = { id: '2', username: 'lectrice', role: 'user' }
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })
    await openAccount(wrapper)
    expect(wrapper.find('.nav__identity').text()).toContain('Membre')
    expect(wrapper.find('a[href="/demandes"]').exists()).toBe(false)
  })

  it('deconnexion en echec : le compte reste affiche, avec un message', async () => {
    useState('auth-user').value = { id: '1', username: 'lectrice' }
    useToast().toasts.value = []
    navigateToMock.mockClear()
    fetchMock.mockReset()
    fetchMock.mockRejectedValue(Object.assign(new Error('HTTP'), { statusCode: 502 }))
    const wrapper = await mountSuspended(AppNavbar, { route: '/' })

    await openAccount(wrapper)
    await buttonByText(wrapper, 'Se déconnecter')!.trigger('click')
    await flushPromises()

    expect(useState('auth-user').value).not.toBeNull()
    expect(navigateToMock).not.toHaveBeenCalled()
    expect(useToast().toasts.value.map((toast) => toast.message)).toEqual([
      'La déconnexion a échoué, ton compte est encore ouvert. Réessaie dans un instant.',
    ])
  })

  it('sans session : catalogue, recherche et connexion avec retour a la page', async () => {
    useState('auth-user').value = null
    const wrapper = await mountSuspended(AppNavbar, { route: '/catalogue?q=solo' })

    expect(navLinks(wrapper).map((link) => link.text())).toEqual(['Catalogue'])
    expect(wrapper.find('form[role="search"]').exists()).toBe(true)
    expect(wrapper.find('.nav__account').exists()).toBe(false)
    const login = wrapper.findAll('a').find((link) => link.text() === 'Se connecter')
    expect(decodeURIComponent(login!.attributes('href')!)).toBe(
      '/connexion?redirect=/catalogue?q=solo'
    )
  })

  it('sur la page de connexion : pas de bouton Se connecter', async () => {
    useState('auth-user').value = null
    const wrapper = await mountSuspended(AppNavbar, { route: '/connexion' })
    expect(wrapper.text()).not.toContain('Se connecter')
  })
})
