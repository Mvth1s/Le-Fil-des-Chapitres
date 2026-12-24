import { describe, expect, it } from 'vitest'
import {
  partialDateLabel,
  releasePeriodLabel,
  remainingChaptersLabel,
} from '~/utils/webtoon-details'

describe('partialDateLabel', () => {
  it('garde la precision connue', () => {
    expect(partialDateLabel('2020')).toBe('2020')
    expect(partialDateLabel('2020-05')).toBe('mai 2020')
    expect(partialDateLabel('2020-05-12')).toBe('12 mai 2020')
  })
})

describe('releasePeriodLabel', () => {
  const label = (releaseStart: string | null, releaseEnd: string | null, finished = false) =>
    releasePeriodLabel({
      releaseStart,
      releaseEnd,
      publicationStatus: finished ? 'finished' : 'ongoing',
    })

  it('debut, fin, les deux ou rien', () => {
    expect(label('2019', '2023')).toBe('2019 à 2023')
    expect(label('2019', '2019')).toBe('2019')
    expect(label('2019', null)).toBe('Depuis 2019')
    expect(label('2019', null, true)).toBe('Début : 2019')
    expect(label(null, '2023')).toBe('Terminé : 2023')
    expect(label(null, null)).toBeNull()
  })
})

describe('remainingChaptersLabel', () => {
  const latest = { latestChapterFr: 62, latestChapterEn: 70 }
  const reading = { status: 'reading' as const, chaptersRead: 50 }

  it('une progression, un reste par langue', () => {
    expect(remainingChaptersLabel(reading, latest)).toBe('12 à lire en FR, 20 en EN')
    expect(remainingChaptersLabel({ ...reading, chaptersRead: 65 }, latest)).toBe('5 à lire en EN')
  })

  it('rien si a jour, inconnu ou lecture non commencee', () => {
    expect(remainingChaptersLabel({ ...reading, chaptersRead: 70 }, latest)).toBeNull()
    expect(remainingChaptersLabel(reading, {})).toBeNull()
    expect(remainingChaptersLabel({ ...reading, status: 'plan_to_read' }, latest)).toBeNull()
  })
})
