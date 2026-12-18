import { describe, expect, it } from 'vitest'
import {
  CATALOGUE_INCREMENT_STATUSES,
  DEFAULT_INCREMENT_STATUSES,
  canIncrementEntry,
  chapterProgressLabel,
  chaptersLimit,
  progressPercent,
} from '~/utils/chapter-increment'

const finished = (chaptersTotal: number | null) =>
  ({ chaptersTotal, publicationStatus: 'finished' }) as const
const ongoing = (chaptersTotal: number | null) =>
  ({ chaptersTotal, publicationStatus: 'ongoing' }) as const

describe('canIncrementEntry', () => {
  it('par defaut : en cours seulement', () => {
    expect(canIncrementEntry({ status: 'reading', chaptersRead: 1 }, finished(10))).toBe(true)
    expect(canIncrementEntry({ status: 'plan_to_read', chaptersRead: 0 }, finished(10))).toBe(false)
    expect(DEFAULT_INCREMENT_STATUSES).toEqual(['reading'])
  })

  it('catalogue : a lire et en cours, jamais termine, en pause ou abandonne', () => {
    const allowed = (status: Parameters<typeof canIncrementEntry>[0]['status']) =>
      canIncrementEntry({ status, chaptersRead: 0 }, finished(10), CATALOGUE_INCREMENT_STATUSES)
    expect(allowed('plan_to_read')).toBe(true)
    expect(allowed('reading')).toBe(true)
    expect(allowed('completed')).toBe(false)
    expect(allowed('on_hold')).toBe(false)
    expect(allowed('dropped')).toBe(false)
  })

  it('serie terminee au total : pas de +1 ; total inconnu : +1 propose', () => {
    expect(canIncrementEntry({ status: 'reading', chaptersRead: 10 }, finished(10))).toBe(false)
    expect(canIncrementEntry({ status: 'reading', chaptersRead: 999 }, finished(null))).toBe(true)
  })

  it('serie non terminee : +1 propose meme au-dela des chapitres parus', () => {
    expect(canIncrementEntry({ status: 'reading', chaptersRead: 10 }, ongoing(10))).toBe(true)
    expect(canIncrementEntry({ status: 'reading', chaptersRead: 12 }, ongoing(10))).toBe(true)
    for (const publicationStatus of ['hiatus', 'cancelled'] as const) {
      expect(
        canIncrementEntry({ status: 'reading', chaptersRead: 10 }, { chaptersTotal: 10, publicationStatus })
      ).toBe(true)
    }
  })
})

describe('chaptersLimit', () => {
  it('borne seulement les series terminees', () => {
    expect(chaptersLimit(finished(10))).toBe(10)
    expect(chaptersLimit(ongoing(10))).toBeNull()
  })
})

describe('chapterProgressLabel', () => {
  it.each([
    [5, 10, '5 / 10'],
    [10, 10, '10 / 10'],
    [12, 10, '12 (10 parus)'],
    [7, null, '7'],
  ] as const)('%i lus, total %s -> %s', (read, total, expected) => {
    expect(chapterProgressLabel(read, total)).toBe(expected)
  })
})

describe('progressPercent', () => {
  it('arrondi, plafonne a 100, null sans total', () => {
    expect(progressPercent(1, 3)).toBe(33)
    expect(progressPercent(12, 10)).toBe(100)
    expect(progressPercent(5, null)).toBeNull()
    expect(progressPercent(5, 0)).toBeNull()
  })
})
