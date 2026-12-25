import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import type { RouteLocationNormalized } from 'vue-router'
import authMiddleware from '~/middleware/auth.global'

const { navigateToMock, fetchMock } = vi.hoisted(() => ({
  navigateToMock: vi.fn((target: unknown) => target),
  fetchMock: vi.fn(),
}))
mockNuxtImport('navigateTo', () => navigateToMock)
mockNuxtImport('useRequestFetch', () => () => fetchMock)

function route(path: string, query: Record<string, string> = {}) {
  const search = new URLSearchParams(query).toString()
  return {
    path,
    matched: [{}],
    query,
    fullPath: search ? `${path}?${search}` : path,
  } as unknown as RouteLocationNormalized
}

async function run(to: RouteLocationNormalized) {
  return authMiddleware(to, route('/'))
}

beforeEach(() => {
  navigateToMock.mockClear()
  fetchMock.mockReset()
})

describe('middleware auth.global', () => {
  it('adresse inconnue : laisse la page 404 s afficher, meme sans session', async () => {
    useState('auth-user').value = null
    await run({ ...route('/nulle-part'), matched: [] })
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('sans session : vers /connexion avec la page demandee', async () => {
    useState('auth-user').value = undefined
    fetchMock.mockRejectedValue(Object.assign(new Error('401'), { statusCode: 401 }))

    await run(route('/liste', { statut: 'reading' }))

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me')
    expect(navigateToMock).toHaveBeenCalledWith({
      path: '/connexion',
      query: { redirect: '/liste?statut=reading' },
    })
    expect(useState('auth-user').value).toBeNull()
  })

  it.each([
    ['502', Object.assign(new Error('502'), { statusCode: 502 })],
    ['504', Object.assign(new Error('504'), { statusCode: 504 })],
    ['reseau', new TypeError('fetch failed')],
  ])('serveur injoignable (%s) : pas de redirection, erreur signalee', async (_label, error) => {
    useState('auth-user').value = undefined
    fetchMock.mockRejectedValue(error)

    const result = await run(route('/liste'))

    expect(result).toBeUndefined()
    expect(navigateToMock).not.toHaveBeenCalled()
    expect(useState('auth-user').value).toBeUndefined()
    expect(useState('auth-unavailable').value).toBe(true)
  })

  it('une 401 apres une panne leve l alerte et redirige', async () => {
    useState('auth-user').value = undefined
    useState('auth-unavailable').value = true
    fetchMock.mockRejectedValue(Object.assign(new Error('401'), { statusCode: 401 }))

    await run(route('/liste'))

    expect(useState('auth-unavailable').value).toBe(false)
    expect(navigateToMock).toHaveBeenCalledWith({ path: '/connexion', query: { redirect: '/liste' } })
  })

  it('avec session : laisse passer, sans redemander /me une fois l etat connu', async () => {
    useState('auth-user').value = undefined
    fetchMock.mockResolvedValue({ id: 'u', username: 'lectrice', email: null })

    await run(route('/statistiques'))
    await run(route('/liste'))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('sans session : catalogue et fiches accessibles, accueil vers le catalogue', async () => {
    useState('auth-user').value = null

    for (const path of ['/catalogue', '/catalogue/42']) {
      expect(await run(route(path))).toBeUndefined()
    }
    expect(navigateToMock).not.toHaveBeenCalled()

    await run(route('/'))
    expect(navigateToMock).toHaveBeenLastCalledWith('/catalogue')

    for (const path of ['/catalogue/new', '/catalogue/corbeille', '/catalogue/42/edit', '/liste']) {
      await run(route(path))
      expect(navigateToMock).toHaveBeenLastCalledWith({
        path: '/connexion',
        query: { redirect: path },
      })
    }
  })

  it('les pages d authentification restent accessibles sans session', async () => {
    useState('auth-user').value = null

    for (const path of ['/connexion', '/inscription', '/reinitialisation']) {
      expect(await run(route(path, { token: 'x' }))).toBeUndefined()
    }
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('deja connecte, /connexion renvoie vers la cible validee', async () => {
    await run(route('/connexion', { redirect: '/statistiques' }))
    expect(navigateToMock).toHaveBeenLastCalledWith('/statistiques')

    await run(route('/connexion', { redirect: '//evil.example' }))
    expect(navigateToMock).toHaveBeenLastCalledWith('/')
  })
})
