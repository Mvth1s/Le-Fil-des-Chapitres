import { describe, expect, it } from 'vitest'
import { formatReadingLogDate } from '~/utils/reading-history'

describe('formatReadingLogDate', () => {
  it('JJ/MM/AAAA a HH:MM, heure de Paris (hiver, UTC+1)', () => {
    expect(formatReadingLogDate('2026-12-18T21:23:16.470+00:00')).toBe('18/12/2026 à 22:23')
  })

  it('heure d ete (UTC+2) et changement de jour', () => {
    expect(formatReadingLogDate('2026-07-03T22:05:00Z')).toBe('04/07/2026 à 00:05')
  })
})
