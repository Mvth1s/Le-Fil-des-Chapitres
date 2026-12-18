import { describe, expect, it } from 'vitest'
import type { UserWebtoon } from '~/types/user-webtoon'
import type { Webtoon } from '~/types/webtoon'
import { releaseScheduleLabel, toReadThisWeek } from '~/utils/release-schedule'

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

function makeEntry(
  id: string,
  title: string,
  releaseDay: number | null,
  newChapterLikely: boolean
): UserWebtoon {
  const webtoon = { title, releaseDay } as Webtoon
  return { id, newChapterLikely, webtoon } as UserWebtoon
}

describe('toReadThisWeek', () => {
  it('garde les entrees probables, triees par jour (lundi d abord) puis titre', () => {
    const entries = [
      makeEntry('a', 'Zeta', 4, true),
      makeEntry('b', 'Alpha', 4, true),
      makeEntry('c', 'Beta', 0, true),
      makeEntry('d', 'Gamma', 1, false),
    ]
    expect(toReadThisWeek(entries).map((entry) => entry.id)).toEqual(['c', 'b', 'a'])
  })

  it('ne modifie pas le tableau recu', () => {
    const entries = [makeEntry('a', 'B', 2, true), makeEntry('b', 'A', 1, true)]
    toReadThisWeek(entries)
    expect(entries.map((entry) => entry.id)).toEqual(['a', 'b'])
  })
})
