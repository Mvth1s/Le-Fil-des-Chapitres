import { describe, expect, it } from 'vitest'
import {
  CATALOGUE_INCREMENT_STATUSES,
  DEFAULT_INCREMENT_STATUSES,
  canIncrementEntry,
} from '~/utils/chapter-increment'

describe('canIncrementEntry', () => {
  it('par defaut : en cours seulement', () => {
    expect(canIncrementEntry({ status: 'reading', chaptersRead: 1 }, 10)).toBe(true)
    expect(canIncrementEntry({ status: 'plan_to_read', chaptersRead: 0 }, 10)).toBe(false)
    expect(DEFAULT_INCREMENT_STATUSES).toEqual(['reading'])
  })

  it('catalogue : a lire et en cours, jamais termine, en pause ou abandonne', () => {
    const allowed = (status: Parameters<typeof canIncrementEntry>[0]['status']) =>
      canIncrementEntry({ status, chaptersRead: 0 }, 10, CATALOGUE_INCREMENT_STATUSES)
    expect(allowed('plan_to_read')).toBe(true)
    expect(allowed('reading')).toBe(true)
    expect(allowed('completed')).toBe(false)
    expect(allowed('on_hold')).toBe(false)
    expect(allowed('dropped')).toBe(false)
  })

  it('total atteint : pas de +1 ; total inconnu : +1 propose', () => {
    expect(canIncrementEntry({ status: 'reading', chaptersRead: 10 }, 10)).toBe(false)
    expect(canIncrementEntry({ status: 'reading', chaptersRead: 999 }, null)).toBe(true)
  })
})
