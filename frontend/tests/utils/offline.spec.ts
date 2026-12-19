import { afterEach, describe, expect, it, vi } from 'vitest'
import { isNetworkError, isOffline, OFFLINE_WRITE_MESSAGE } from '~/utils/offline'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('isOffline', () => {
  it('suit navigator.onLine', () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get')
    onLine.mockReturnValue(false)
    expect(isOffline()).toBe(true)
    onLine.mockReturnValue(true)
    expect(isOffline()).toBe(false)
  })
})

describe('isNetworkError', () => {
  it('reconnait la TypeError de fetch(), brute ou enveloppee par ofetch', () => {
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true)
    expect(
      isNetworkError(Object.assign(new Error('fetch failed'), { cause: new TypeError('x') }))
    ).toBe(true)
  })

  it('ignore les erreurs HTTP (le serveur a repondu) et les autres erreurs', () => {
    expect(
      isNetworkError({ statusCode: 502, response: {}, cause: new TypeError('x') })
    ).toBe(false)
    expect(isNetworkError({ statusCode: 422, data: {} })).toBe(false)
    expect(isNetworkError(new Error('autre'))).toBe(false)
    expect(isNetworkError(undefined)).toBe(false)
  })
})

describe('OFFLINE_WRITE_MESSAGE', () => {
  it('dit clairement que rien n a ete enregistre', () => {
    expect(OFFLINE_WRITE_MESSAGE).toBe("Pas de connexion : la progression n'a pas été enregistrée.")
  })
})
