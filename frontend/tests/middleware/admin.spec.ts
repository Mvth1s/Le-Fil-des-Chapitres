import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import type { RouteLocationNormalized } from 'vue-router'
import adminMiddleware from '~/middleware/admin'
import { TEST_USER } from '../setup'

// Pages reservees a l'administrateur (roadmap etape 25) : corbeille et
// modification d'une fiche.
const { navigateToMock } = vi.hoisted(() => ({
  navigateToMock: vi.fn((target: unknown) => target),
}))
mockNuxtImport('navigateTo', () => navigateToMock)

function route(path: string, params: Record<string, string> = {}) {
  return { path, params, query: {}, fullPath: path } as unknown as RouteLocationNormalized
}

function run(to: RouteLocationNormalized) {
  return adminMiddleware(to, route('/'))
}

beforeEach(() => {
  navigateToMock.mockClear()
  useToast().toasts.value = []
})

describe('middleware admin', () => {
  it('admin : laisse passer, sans message', () => {
    expect(run(route('/catalogue/corbeille'))).toBeUndefined()
    expect(run(route('/catalogue/w-1/edit', { id: 'w-1' }))).toBeUndefined()
    expect(navigateToMock).not.toHaveBeenCalled()
    expect(useToast().toasts.value).toEqual([])
  })

  it('compte non admin sur la corbeille : vers le catalogue, avec un message', () => {
    useState('auth-user').value = { ...TEST_USER, role: 'user' }

    run(route('/catalogue/corbeille'))

    expect(navigateToMock).toHaveBeenCalledWith('/catalogue')
    expect(useToast().toasts.value).toEqual([
      expect.objectContaining({ type: 'error', message: "Action réservée à l'administrateur." }),
    ])
  })

  it('compte non admin sur la modification : vers la fiche', () => {
    useState('auth-user').value = { ...TEST_USER, role: 'user' }

    run(route('/catalogue/w-1/edit', { id: 'w-1' }))

    expect(navigateToMock).toHaveBeenCalledWith('/catalogue/w-1')
  })

  it.each([
    ['sans session (le middleware auth redirige deja)', null],
    ['etat inconnu (serveur injoignable)', undefined],
  ])('%s : ne decide rien', (_label, value) => {
    useState('auth-user').value = value

    expect(run(route('/catalogue/corbeille'))).toBeUndefined()
    expect(navigateToMock).not.toHaveBeenCalled()
  })
})
