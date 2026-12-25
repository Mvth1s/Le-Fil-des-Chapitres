import { describe, expect, it } from 'vitest'
import {
  ADMIN_ONLY_MESSAGE,
  adminActionErrorMessage,
  adminFallbackPath,
  isAdminUser,
  isForbiddenError,
  isAuthEndpoint,
  isAuthPage,
  loginLocation,
  newPasswordErrors,
  safeRedirect,
} from '~/utils/auth'

describe('safeRedirect', () => {
  it.each([
    ['/', '/'],
    ['/liste', '/liste'],
    ['/liste?statut=reading', '/liste?statut=reading'],
    ['/catalogue/abc#notes', '/catalogue/abc#notes'],
    ['/catalogue?q=tower%20of%20god', '/catalogue?q=tower%20of%20god'],
  ])('garde le chemin interne %s', (value, expected) => {
    expect(safeRedirect(value)).toBe(expected)
  })

  it.each([
    [undefined],
    [null],
    [42],
    [''],
    ['liste'],
    ['https://evil.example/'],
    ['http:/evil.example'],
    ['javascript:alert(1)'],
    ['//evil.example'],
    ['//evil.example/liste'],
    ['/\\evil.example'],
    ['/%5Cevil.example'],
    ['/\tevil'],
    ['/liste%0d%0aSet-Cookie:x=1'],
    ['/' + 'a'.repeat(3000)],
    ['/connexion'],
    ['/connexion?redirect=/liste'],
    ['/inscription?token=x'],
    ['/reinitialisation'],
    // Normalisation des segments "." et ".." qui ramene a "//hote".
    ['/.//evil.com'],
    ['/a/..//evil.com'],
    ['/..//evil.com'],
    ['/%2e//evil.com'],
    ['/%2E//evil.com'],
    ['/a/%2e%2e//evil.com'],
    ['/a/%2E%2E//evil.com/x?y=1'],
    ['/./%2e//evil.com'],
  ])('refuse %j et renvoie /', (value) => {
    expect(safeRedirect(value)).toBe('/')
  })

  it('garde un chemin interne normalise sans double barre', () => {
    expect(safeRedirect('/a/../liste')).toBe('/liste')
    expect(safeRedirect('/./statistiques')).toBe('/statistiques')
  })

  it('prend la premiere valeur d un parametre repete', () => {
    expect(safeRedirect(['/stats', '//evil.example'])).toBe('/stats')
    expect(safeRedirect(['//evil.example', '/stats'])).toBe('/')
  })
})

describe('isAuthPage', () => {
  it('reconnait les trois pages publiques, avec ou sans barre finale', () => {
    expect(isAuthPage('/connexion')).toBe(true)
    expect(isAuthPage('/inscription/')).toBe(true)
    expect(isAuthPage('/reinitialisation')).toBe(true)
    expect(isAuthPage('/')).toBe(false)
    expect(isAuthPage('/liste')).toBe(false)
    expect(isAuthPage('/connexion-bis')).toBe(false)
  })
})

describe('isAuthEndpoint', () => {
  it('ne vise que /api/auth/*', () => {
    expect(isAuthEndpoint('/api/auth/me')).toBe(true)
    expect(isAuthEndpoint('http://localhost:3000/api/auth/login')).toBe(true)
    expect(isAuthEndpoint('/api/user/list')).toBe(false)
    expect(isAuthEndpoint('/api/authors')).toBe(false)
  })
})

describe('loginLocation', () => {
  it('porte la page demandee dans ?redirect', () => {
    expect(loginLocation('/liste?statut=reading')).toEqual({
      path: '/connexion',
      query: { redirect: '/liste?statut=reading' },
    })
  })

  it('sans cible utile, pas de ?redirect', () => {
    expect(loginLocation('/')).toEqual({ path: '/connexion', query: {} })
    expect(loginLocation('//evil.example')).toEqual({ path: '/connexion', query: {} })
  })
})

describe('newPasswordErrors', () => {
  it('accepte 12 caracteres identiques a la confirmation', () => {
    expect(newPasswordErrors('abcdefabcdef', 'abcdefabcdef')).toEqual({})
  })

  it('signale un mot de passe trop court, trop long ou mal confirme', () => {
    expect(newPasswordErrors('court', 'court')).toHaveProperty('password')
    expect(newPasswordErrors('a'.repeat(129), 'a'.repeat(129))).toHaveProperty('password')
    expect(newPasswordErrors('abcdefabcdef', 'b'.repeat(12))).toEqual({
      confirmation: 'Les deux mots de passe ne correspondent pas.',
    })
  })

  it('signale un mot de passe facile a deviner, comme le backend', () => {
    const errors = (password: string, owner = {}) => newPasswordErrors(password, password, owner)
    expect(errors('a'.repeat(12)).password).toContain('trop facile')
    expect(errors('webtoon12345').password).toContain('trop facile')
    expect(errors('lectrice1234')).toEqual({})
    expect(errors('lectrice1234', { username: 'lectrice', email: null }).password).toContain(
      'trop facile'
    )
  })
})

describe('roles (roadmap etape 25)', () => {
  it('isAdminUser : seul le role admin', () => {
    expect(isAdminUser({ role: 'admin' })).toBe(true)
    expect(isAdminUser({ role: 'user' })).toBe(false)
    expect(isAdminUser(null)).toBe(false)
    expect(isAdminUser(undefined)).toBe(false)
    expect(isAdminUser({})).toBe(false)
  })

  it('une 403 donne le message reserve, toute autre erreur le message de repli', () => {
    expect(isForbiddenError({ statusCode: 403 })).toBe(true)
    expect(isForbiddenError({ status: 403 })).toBe(true)
    expect(isForbiddenError({ statusCode: 404 })).toBe(false)
    expect(adminActionErrorMessage({ statusCode: 403 }, 'Echec.')).toBe(ADMIN_ONLY_MESSAGE)
    expect(adminActionErrorMessage({ statusCode: 500 }, 'Echec.')).toBe('Echec.')
    expect(adminActionErrorMessage(new TypeError('fetch failed'), 'Echec.')).toBe('Echec.')
    expect(ADMIN_ONLY_MESSAGE).toBe("Action réservée à l'administrateur.")
  })

  it('page de repli : la fiche pour une modification, le catalogue sinon', () => {
    expect(adminFallbackPath({ id: 'w-1' })).toBe('/catalogue/w-1')
    expect(adminFallbackPath({})).toBe('/catalogue')
    expect(adminFallbackPath({ id: ['a', 'b'] })).toBe('/catalogue')
  })
})
