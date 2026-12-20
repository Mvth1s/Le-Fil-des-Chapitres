import { describe, expect, it } from 'vitest'
import { ADMIN_ONLY_MESSAGE } from '~/utils/auth'
import { daysUntilPurge, formatTrashDate, purgeLabel, restoreErrorMessage } from '~/utils/trash'

const NOW = new Date('2026-12-18T12:00:00.000Z')

describe('formatTrashDate', () => {
  it('formate en JJ/MM/AAAA, jour civil a Paris', () => {
    expect(formatTrashDate('2027-01-17T10:00:00.000+00:00')).toBe('17/01/2027')
    // 23h30 UTC le 31/12 = 00h30 le 01/01 a Paris.
    expect(formatTrashDate('2026-12-31T23:30:00.000Z')).toBe('01/01/2027')
  })
})

describe('daysUntilPurge', () => {
  it('arrondit au jour superieur et ne descend pas sous 0', () => {
    expect(daysUntilPurge('2026-12-28T12:00:00.000Z', NOW)).toBe(10)
    expect(daysUntilPurge('2026-12-18T13:00:00.000Z', NOW)).toBe(1)
    expect(daysUntilPurge('2026-12-17T12:00:00.000Z', NOW)).toBe(0)
  })
})

describe('purgeLabel', () => {
  it('donne la date et le delai restant', () => {
    expect(purgeLabel('2026-12-28T12:00:00.000Z', NOW)).toBe(
      'Suppression définitive le 28/12/2026 (dans 10 jours)'
    )
    expect(purgeLabel('2026-12-19T11:00:00.000Z', NOW)).toBe(
      'Suppression définitive le 19/12/2026 (dans 1 jour)'
    )
    expect(purgeLabel('2026-12-18T11:00:00.000Z', NOW)).toBe(
      "Suppression définitive le 18/12/2026 (aujourd'hui)"
    )
  })
})

describe('restoreErrorMessage', () => {
  it('409 : message du backend', () => {
    expect(
      restoreErrorMessage({ statusCode: 409, data: { errors: [{ message: 'Titre repris.' }] } })
    ).toBe('Titre repris.')
  })

  it('404 : plus dans la corbeille', () => {
    expect(restoreErrorMessage({ statusCode: 404 })).toBe(
      "Ce webtoon n'est plus dans la corbeille."
    )
  })

  it('autre erreur : message generique', () => {
    expect(restoreErrorMessage(new Error('reseau'))).toBe(
      'La restauration a échoué. Réessaie dans un instant.'
    )
    expect(restoreErrorMessage({ statusCode: 409 })).toBe(
      'La restauration a échoué. Réessaie dans un instant.'
    )
  })
})

describe('restoreErrorMessage : refus de l administrateur (roadmap etape 25)', () => {
  it('403 : action reservee', () => {
    expect(restoreErrorMessage({ statusCode: 403 })).toBe(ADMIN_ONLY_MESSAGE)
  })
})
