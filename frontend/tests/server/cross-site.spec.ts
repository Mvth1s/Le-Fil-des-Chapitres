import { describe, expect, it } from 'vitest'
import { isCrossSiteWrite } from '../../server/utils/cross-site'

describe('isCrossSiteWrite', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s depuis un autre site : refuse', (method) => {
    expect(isCrossSiteWrite(method, 'cross-site')).toBe(true)
    expect(isCrossSiteWrite(method, 'same-origin')).toBe(false)
    expect(isCrossSiteWrite(method, undefined)).toBe(false)
  })

  it('lecture depuis un autre site : acceptee', () => {
    expect(isCrossSiteWrite('GET', 'cross-site')).toBe(false)
  })
})
