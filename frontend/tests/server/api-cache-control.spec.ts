import { describe, expect, it } from 'vitest'
import { proxiedCacheControl } from '../../server/utils/api-cache-control'

describe('proxiedCacheControl', () => {
  it('no-store par defaut sur les reponses /api', () => {
    expect(proxiedCacheControl('user/list', null)).toBe('no-store')
    expect(proxiedCacheControl('auth/me', null)).toBe('no-store')
  })

  it('garde l en-tete du backend (export en no-store)', () => {
    expect(proxiedCacheControl('user/export', 'no-store')).toBe('no-store')
  })

  it('couvertures : public reecrit en private, rien ajoute sans en-tete', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e'
    expect(
      proxiedCacheControl(`covers/${id}.webp`, 'public, max-age=31536000, immutable')
    ).toBe('private, max-age=31536000, immutable')
    expect(proxiedCacheControl(`covers/${id}.webp`, null)).toBeNull()
  })
})
