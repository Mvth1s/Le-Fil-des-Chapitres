import { describe, expect, it } from 'vitest'
import { frontendSetCookie, relaysSetCookie, sessionCookieHeader } from '../../server/utils/session-cookie'

describe('sessionCookieHeader', () => {
  it('ne transmet au backend que le cookie de session', () => {
    expect(sessionCookieHeader('autre=1; lfdc_session=s%3Aabc.sig; theme=dark')).toBe(
      'lfdc_session=s%3Aabc.sig'
    )
  })

  it('rien sans cookie de session', () => {
    expect(sessionCookieHeader(undefined)).toBeUndefined()
    expect(sessionCookieHeader('autre=1; lfdc_session_x=2')).toBeUndefined()
  })
})

describe('frontendSetCookie', () => {
  it('retire Domain et garde les autres attributs', () => {
    expect(
      frontendSetCookie(
        'lfdc_session=abc; Max-Age=1209600; Domain=backend.example; Path=/; HttpOnly; Secure; SameSite=Lax'
      )
    ).toBe('lfdc_session=abc; Max-Age=1209600; Path=/; HttpOnly; Secure; SameSite=Lax')
  })

  it('laisse intact un cookie sans Domain', () => {
    const value = 'lfdc_session=abc; Path=/; HttpOnly; SameSite=Lax'
    expect(frontendSetCookie(value)).toBe(value)
  })
})

describe('relaysSetCookie', () => {
  it('aucun cookie pose a un visiteur qui lit', () => {
    expect(relaysSetCookie('GET', undefined)).toBe(false)
    expect(relaysSetCookie('POST', undefined)).toBe(true)
    expect(relaysSetCookie('GET', 'lfdc_session=abc')).toBe(true)
  })
})
