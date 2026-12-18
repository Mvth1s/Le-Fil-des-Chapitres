import { describe, expect, it } from 'vitest'
import {
  activityCellLabel,
  activityLevel,
  activitySummary,
  buildActivityCalendar,
  formatActivityDate,
  recentActivityLabels,
} from '~/utils/activity-calendar'

describe('formatActivityDate / activityCellLabel', () => {
  it('JJ/MM/AAAA', () => {
    expect(formatActivityDate('2026-03-07')).toBe('07/03/2026')
  })

  it.each([
    [0, 'Aucun chapitre le 12/12/2026'],
    [1, '1 chapitre le 12/12/2026'],
    [3, '3 chapitres le 12/12/2026'],
  ])('%i chapitre(s)', (chapters, label) => {
    expect(activityCellLabel(chapters, '2026-12-12')).toBe(label)
  })
})

describe('activityLevel', () => {
  it('0 sans lecture ou sans maximum', () => {
    expect(activityLevel(0, 10)).toBe(0)
    expect(activityLevel(3, 0)).toBe(0)
  })

  it('4 tranches egales jusqu au maximum', () => {
    expect([1, 2, 3, 5, 6, 8, 10].map((n) => activityLevel(n, 8))).toEqual([1, 1, 2, 3, 3, 4, 4])
  })

  it('le jour maximum est au niveau 4, un petit jour au moins au niveau 1', () => {
    expect(activityLevel(100, 100)).toBe(4)
    expect(activityLevel(1, 100)).toBe(1)
  })
})

describe('buildActivityCalendar', () => {
  it('colonnes de semaines du lundi au dimanche, jours hors plage a null', () => {
    // 2026-12-02 est un mercredi, 2026-12-15 un mardi.
    const grid = buildActivityCalendar('2026-12-02', '2026-12-15', [])
    expect(grid.weeks.map((week) => week.key)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14'])
    expect(grid.weeks.every((week) => week.cells.length === 7)).toBe(true)
    expect(grid.weeks[0]!.cells.map((cell) => cell?.date ?? null)).toEqual([
      null,
      null,
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ])
    expect(grid.weeks[2]!.cells.map((cell) => cell?.date ?? null)).toEqual([
      '2026-12-14',
      '2026-12-15',
      null,
      null,
      null,
      null,
      null,
    ])
  })

  it('reporte chapitres, niveau et nom accessible, compte les jours actifs', () => {
    const grid = buildActivityCalendar('2026-12-07', '2026-12-13', [
      { date: '2026-12-08', chapters: 2 },
      { date: '2026-12-12', chapters: 8 },
    ])
    const cells = grid.weeks[0]!.cells
    expect(cells[1]).toEqual({
      date: '2026-12-08',
      chapters: 2,
      level: 1,
      label: '2 chapitres le 08/12/2026',
    })
    expect(cells[5]!.level).toBe(4)
    expect(cells[0]).toMatchObject({ chapters: 0, level: 0, label: 'Aucun chapitre le 07/12/2026' })
    expect(grid.activeDays).toBe(2)
    expect(grid.totalChapters).toBe(10)
  })

  it('ignore le fuseau local : changement d heure de mars sans decalage', () => {
    const grid = buildActivityCalendar('2026-03-23', '2026-04-05', [])
    const dates = grid.weeks.flatMap((week) => week.cells.map((cell) => cell!.date))
    expect(dates).toHaveLength(14)
    expect(dates[6]).toBe('2026-03-29')
    expect(dates[7]).toBe('2026-03-30')
  })

  it('12 mois : 53 semaines, la derniere contient to', () => {
    const grid = buildActivityCalendar('2025-12-19', '2026-12-18', [])
    expect(grid.weeks).toHaveLength(53)
    const last = grid.weeks.at(-1)!.cells
    expect(last.some((cell) => cell?.date === '2026-12-18')).toBe(true)
  })

  it('libelles de mois sur la semaine du 1er, mois de depart entame remplace', () => {
    const grid = buildActivityCalendar('2025-12-19', '2026-12-18', [])
    // Decembre 2025 n'a que 2 semaines avant janvier : son libelle cede la place.
    expect(grid.months[0]).toEqual({ label: 'janv.', column: 2 })
    expect(grid.months.map((month) => month.label)).toHaveLength(12)
    expect(grid.months.at(-1)!.label).toBe('déc.')
    // Jamais deux libelles a moins de 3 colonnes.
    for (let i = 1; i < grid.months.length; i += 1) {
      expect(grid.months[i]!.column - grid.months[i - 1]!.column).toBeGreaterThanOrEqual(3)
    }
  })

  it('mois de depart garde quand il a la place', () => {
    const grid = buildActivityCalendar('2026-01-01', '2026-03-31', [])
    expect(grid.months.map((month) => [month.label, month.column])).toEqual([
      ['janv.', 0],
      ['févr.', 4],
      ['mars', 8],
    ])
  })
})

describe('recentActivityLabels', () => {
  it('10 jours au plus, du plus recent au plus ancien, jours nuls exclus', () => {
    const days = Array.from({ length: 12 }, (_, i) => ({
      date: `2026-12-${String(i + 1).padStart(2, '0')}`,
      chapters: i + 1,
    }))
    days.push({ date: '2026-12-15', chapters: 0 })
    const labels = recentActivityLabels(days)
    expect(labels).toHaveLength(10)
    expect(labels[0]).toBe('12 chapitres le 12/12/2026')
    expect(labels.at(-1)).toBe('3 chapitres le 03/12/2026')
  })

  it('ne modifie pas le tableau recu', () => {
    const days = [
      { date: '2026-12-01', chapters: 1 },
      { date: '2026-12-02', chapters: 2 },
    ]
    recentActivityLabels(days)
    expect(days[0]!.date).toBe('2026-12-01')
  })
})

describe('activitySummary', () => {
  it('periode sans lecture', () => {
    expect(
      activitySummary('2025-12-19', '2026-12-18', { activeDays: 0, totalChapters: 0 })
    ).toBe('Aucun chapitre lu du 19/12/2025 au 18/12/2026.')
  })

  it('accords singulier et pluriel', () => {
    expect(
      activitySummary('2026-12-01', '2026-12-18', { activeDays: 1, totalChapters: 1 })
    ).toBe('1 chapitre lu en 1 jour de lecture du 01/12/2026 au 18/12/2026.')
    expect(
      activitySummary('2026-12-01', '2026-12-18', { activeDays: 3, totalChapters: 12 })
    ).toBe('12 chapitres lus en 3 jours de lecture du 01/12/2026 au 18/12/2026.')
  })
})
