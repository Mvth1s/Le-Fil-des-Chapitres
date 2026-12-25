import { describe, expect, it } from 'vitest'
import { releaseScheduleLabel } from '~/utils/release-schedule'

describe('releaseScheduleLabel', () => {
  it.each([
    [{ releaseFrequency: 'weekly', releaseDay: 1 }, 'Hebdomadaire, le mardi'],
    [{ releaseFrequency: 'biweekly', releaseDay: 6 }, 'Toutes les deux semaines, le dimanche'],
    [{ releaseFrequency: 'monthly', releaseDay: 0 }, 'Mensuelle, le premier lundi du mois'],
    [{ releaseFrequency: 'irregular', releaseDay: 3 }, 'Irrégulière'],
    [{ releaseFrequency: 'weekly', releaseDay: null }, 'Hebdomadaire'],
    [{ releaseFrequency: null, releaseDay: 4 }, 'Le vendredi'],
    [{ releaseFrequency: null, releaseDay: null }, null],
  ] as const)('%o -> %s', (schedule, expected) => {
    expect(releaseScheduleLabel(schedule)).toBe(expected)
  })
})
