import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ConnexionPage from '~/pages/connexion.vue'
import InscriptionPage from '~/pages/inscription.vue'
import ReinitialisationPage from '~/pages/reinitialisation.vue'

const { fetchMock, navigateToMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  navigateToMock: vi.fn(),
}))
mockNuxtImport('$fetch', () => fetchMock)
mockNuxtImport('navigateTo', () => navigateToMock)

const USER = { id: 'u-1', username: 'lectrice', email: 'lectrice@example.com' }
const PASSWORD = 'un mot de passe solide'

function httpError(statusCode: number, data?: unknown) {
  return Object.assign(new Error(String(statusCode)), { statusCode, data })
}

beforeEach(() => {
  // Pages publiques : aucune session.
  useState('auth-user').value = null
  fetchMock.mockReset()
  navigateToMock.mockReset()
})

afterEach(() => {
  document.body.innerHTML = ''
})

function input(wrapper: VueWrapper, label: string) {
  const labelEl = wrapper.findAll('label').find((l) => l.text() === label)
  if (!labelEl) throw new Error(`champ introuvable : ${label}`)
  return wrapper.get(`#${labelEl.attributes('for')!}`)
}

async function submit(wrapper: VueWrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('page /connexion', () => {
  it('champs etiquetes avec autocomplete username et current-password', async () => {
    const wrapper = await mountSuspended(ConnexionPage, { route: '/connexion' })

    expect(input(wrapper, 'Pseudo ou adresse e-mail').attributes('autocomplete')).toBe('username')
    const password = input(wrapper, 'Mot de passe')
    expect(password.attributes('type')).toBe('password')
    expect(password.attributes('autocomplete')).toBe('current-password')
  })

  it('connexion reussie : compte memorise, retour vers ?redirect valide', async () => {
    fetchMock.mockResolvedValue(USER)
    const wrapper = await mountSuspended(ConnexionPage, {
      route: '/connexion?redirect=/liste%3Fstatut%3Dreading',
    })

    await input(wrapper, 'Pseudo ou adresse e-mail').setValue('lectrice')
    await input(wrapper, 'Mot de passe').setValue(PASSWORD)
    await submit(wrapper)

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'lectrice', password: PASSWORD },
    })
    expect(useState('auth-user').value).toEqual(USER)
    expect(navigateToMock).toHaveBeenCalledWith('/liste?statut=reading')
  })

  it('redirect externe ignore : retour a l accueil', async () => {
    fetchMock.mockResolvedValue(USER)
    const wrapper = await mountSuspended(ConnexionPage, {
      route: '/connexion?redirect=https://evil.example',
    })

    await input(wrapper, 'Pseudo ou adresse e-mail').setValue('lectrice')
    await input(wrapper, 'Mot de passe').setValue(PASSWORD)
    await submit(wrapper)

    expect(navigateToMock).toHaveBeenCalledWith('/')
  })

  it('trop d essais (429) : le delai donne par le serveur est affiche', async () => {
    const message = 'Trop de tentatives. Réessaie dans 15 minutes.'
    fetchMock.mockRejectedValue(httpError(429, { message }))
    const wrapper = await mountSuspended(ConnexionPage, { route: '/connexion' })
    await input(wrapper, 'Pseudo ou adresse e-mail').setValue('lectrice')
    await input(wrapper, 'Mot de passe').setValue('mauvais')
    await submit(wrapper)

    expect(wrapper.get('[role="alert"]').text()).toBe(message)
  })

  it('echec : message generique annonce, mot de passe vide, focus sur le premier champ', async () => {
    fetchMock.mockRejectedValue(httpError(400, { message: 'Identifiants invalides' }))
    const wrapper = await mountSuspended(ConnexionPage, {
      route: '/connexion',
      attachTo: document.body,
    })

    await input(wrapper, 'Pseudo ou adresse e-mail').setValue('lectrice')
    await input(wrapper, 'Mot de passe').setValue('mauvais')
    await submit(wrapper)

    expect(wrapper.get('[role="alert"]').text()).toBe('Identifiants invalides.')
    expect((input(wrapper, 'Mot de passe').element as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(input(wrapper, 'Pseudo ou adresse e-mail').element)
    expect(useState('auth-user').value).toBeNull()
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('apres une reinitialisation : message de confirmation', async () => {
    const wrapper = await mountSuspended(ConnexionPage, { route: '/connexion?reinitialise=1' })
    expect(wrapper.get('[role="status"]').text()).toContain('Ton mot de passe a été changé')
  })
})

describe('page /inscription', () => {
  it('sans jeton : la demande part avec le mot, sans ouvrir de session', async () => {
    fetchMock.mockResolvedValue({ status: 'pending' })
    const wrapper = await mountSuspended(InscriptionPage, { route: '/inscription' })
    await fill(wrapper)
    await input(wrapper, 'Qui es-tu ? (facultatif)').setValue('Amie de Paul')
    await submit(wrapper)

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'lectrice',
        email: 'lectrice@example.com',
        password: PASSWORD,
        note: 'Amie de Paul',
        website: '',
      },
    })
    expect(wrapper.get('[role="status"]').text()).toContain('Ta demande est envoyée')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(useState('auth-user').value).toBeNull()
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('demandes suspendues (503) : le message du serveur est affiché', async () => {
    const message = 'Trop de demandes sont en attente. Réessaie dans quelques jours.'
    fetchMock.mockRejectedValue(httpError(503, { message }))
    const wrapper = await mountSuspended(InscriptionPage, { route: '/inscription' })
    await fill(wrapper)
    await submit(wrapper)
    expect(wrapper.get('[role="alert"]').text()).toBe(message)
  })

  it('autocomplete username, email et new-password', async () => {
    const wrapper = await mountSuspended(InscriptionPage, { route: '/inscription?token=abc' })

    expect(input(wrapper, 'Pseudo').attributes('autocomplete')).toBe('username')
    expect(input(wrapper, 'Adresse e-mail').attributes('autocomplete')).toBe('email')
    expect(input(wrapper, 'Mot de passe').attributes('autocomplete')).toBe('new-password')
    expect(input(wrapper, 'Confirme le mot de passe').attributes('autocomplete')).toBe(
      'new-password'
    )
  })

  async function fill(wrapper: VueWrapper, confirmation = PASSWORD) {
    await input(wrapper, 'Pseudo').setValue('lectrice')
    await input(wrapper, 'Adresse e-mail').setValue('lectrice@example.com')
    await input(wrapper, 'Mot de passe').setValue(PASSWORD)
    await input(wrapper, 'Confirme le mot de passe').setValue(confirmation)
  }

  it('envoie le jeton du lien et connecte le nouveau compte', async () => {
    fetchMock.mockResolvedValue(USER)
    const replace = vi.spyOn(useRouter(), 'replace')
    const wrapper = await mountSuspended(InscriptionPage, { route: '/inscription?token=abc' })
    await flushPromises()
    // Jeton retire de l'URL au montage, garde en memoire pour l'envoi.
    expect(replace).toHaveBeenCalledWith({ query: {} })
    replace.mockRestore()

    await fill(wrapper)
    await submit(wrapper)

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/register', {
      method: 'POST',
      body: {
        token: 'abc',
        username: 'lectrice',
        email: 'lectrice@example.com',
        password: PASSWORD,
      },
    })
    expect(useState('auth-user').value).toEqual(USER)
    expect(navigateToMock).toHaveBeenCalledWith('/')
  })

  it('confirmation differente : erreur liee au champ, aucun envoi', async () => {
    const wrapper = await mountSuspended(InscriptionPage, { route: '/inscription?token=abc' })

    await fill(wrapper, 'autre chose encore')
    await submit(wrapper)

    expect(fetchMock).not.toHaveBeenCalled()
    const field = input(wrapper, 'Confirme le mot de passe')
    expect(field.attributes('aria-invalid')).toBe('true')
    const errorId = field.attributes('aria-describedby')!
    expect(wrapper.get(`#${errorId}`).text()).toBe('Les deux mots de passe ne correspondent pas.')
  })

  it('erreurs du serveur : sur les champs, et jeton invalide en message global', async () => {
    fetchMock.mockRejectedValue(
      httpError(422, {
        errors: [{ field: 'username', message: 'Ce pseudo est déjà pris.' }],
      })
    )
    const wrapper = await mountSuspended(InscriptionPage, { route: '/inscription?token=abc' })
    await fill(wrapper)
    await submit(wrapper)
    expect(input(wrapper, 'Pseudo').attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain('Ce pseudo est déjà pris.')

    fetchMock.mockRejectedValue(
      httpError(422, {
        errors: [{ field: 'token', message: "Cette invitation n'est pas valide ou a expiré." }],
      })
    )
    await submit(wrapper)
    expect(wrapper.get('[role="alert"]').text()).toBe(
      "Cette invitation n'est pas valide ou a expiré."
    )
    expect(navigateToMock).not.toHaveBeenCalled()
  })
})

describe('page /reinitialisation', () => {
  it('sans jeton : message, pas de formulaire', async () => {
    const wrapper = await mountSuspended(ReinitialisationPage, { route: '/reinitialisation' })
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('succes : retour a la connexion avec confirmation', async () => {
    fetchMock.mockResolvedValue(undefined)
    const replace = vi.spyOn(useRouter(), 'replace')
    const wrapper = await mountSuspended(ReinitialisationPage, {
      route: '/reinitialisation?token=xyz',
    })
    await flushPromises()
    expect(replace).toHaveBeenCalledWith({ query: {} })
    replace.mockRestore()

    expect(input(wrapper, 'Nouveau mot de passe').attributes('autocomplete')).toBe('new-password')
    await input(wrapper, 'Nouveau mot de passe').setValue(PASSWORD)
    await input(wrapper, 'Confirme le mot de passe').setValue(PASSWORD)
    await submit(wrapper)

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/reset-password', {
      method: 'POST',
      body: { token: 'xyz', password: PASSWORD },
    })
    expect(navigateToMock).toHaveBeenCalledWith({
      path: '/connexion',
      query: { reinitialise: '1' },
    })
  })

  it('lien expire : message global', async () => {
    fetchMock.mockRejectedValue(
      httpError(422, {
        errors: [{ field: 'token', message: "Ce lien de réinitialisation n'est pas valide ou a expiré." }],
      })
    )
    const wrapper = await mountSuspended(ReinitialisationPage, {
      route: '/reinitialisation?token=xyz',
    })
    await input(wrapper, 'Nouveau mot de passe').setValue(PASSWORD)
    await input(wrapper, 'Confirme le mot de passe').setValue(PASSWORD)
    await submit(wrapper)

    expect(wrapper.get('[role="alert"]').text()).toContain("n'est pas valide ou a expiré")
    expect(navigateToMock).not.toHaveBeenCalled()
  })
})
