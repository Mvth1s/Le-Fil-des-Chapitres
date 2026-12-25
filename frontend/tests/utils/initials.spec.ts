import { describe, expect, it } from 'vitest'
import { initials } from '~/utils/initials'

describe('initials', () => {
  it.each([
    ['Mvth1s', 'MV'],
    ['lou.martin', 'LM'],
    ['a_b-c', 'AB'],
    ['_max_', 'MA'],
    ['---', ''],
  ])('%s : %s', (username, expected) => {
    expect(initials(username)).toBe(expected)
  })
})
