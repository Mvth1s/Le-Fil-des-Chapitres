import { afterEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ActivityCalendar from '~/components/ActivityCalendar.vue'

const props = {
  from: '2025-12-19',
  to: '2026-12-18',
  days: [
    { date: '2026-12-12', chapters: 3 },
    { date: '2026-12-18', chapters: 1 },
  ],
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('ActivityCalendar', () => {
  it('titre et resume textuel relies a la figure', async () => {
    const wrapper = await mountSuspended(ActivityCalendar, { props })
    const figure = wrapper.find('figure')
    const summary = wrapper.find(`#${figure.attributes('aria-describedby')!}`)
    expect(summary.text()).toBe(
      '4 chapitres lus en 2 jours de lecture du 19/12/2025 au 18/12/2026.'
    )
    expect(wrapper.find('figcaption h3').text()).toBe('Calendrier de lecture')
  })

  it('grille decorative : une case par jour avec infobulle, hors plage invisible', async () => {
    const wrapper = await mountSuspended(ActivityCalendar, { props })
    const grid = wrapper.find('.calendar__grid')
    expect(grid.attributes('aria-hidden')).toBe('true')
    expect(grid.find('[role]').exists()).toBe(false)
    expect(grid.find('[aria-label]').exists()).toBe(false)
    // 365 jours du 19/12/2025 au 18/12/2026 ; 53 semaines x 7 cases au total.
    expect(grid.findAll('[data-date]')).toHaveLength(365)
    expect(grid.findAll('.calendar__cell')).toHaveLength(53 * 7)
    expect(grid.findAll('.calendar__cell--outside')).toHaveLength(53 * 7 - 365)
    const busy = grid.find('[data-date="2026-12-12"]')
    expect(busy.classes()).toContain('calendar__cell--4')
    expect(busy.attributes('title')).toBe('3 chapitres le 12/12/2026')
    expect(grid.find('[data-date="2026-12-18"]').classes()).toContain('calendar__cell--2')
    expect(grid.find('[data-date="2026-12-17"]').attributes('title')).toBe(
      'Aucun chapitre le 17/12/2026'
    )
  })

  it('liste masquee des derniers jours lus, du plus recent au plus ancien', async () => {
    const wrapper = await mountSuspended(ActivityCalendar, { props })
    const list = wrapper.find('ul.sr-only')
    expect(list.attributes('aria-label')).toBe('Derniers jours de lecture')
    expect(list.findAll('li').map((li) => li.text())).toEqual([
      '1 chapitre le 18/12/2026',
      '3 chapitres le 12/12/2026',
    ])
  })

  it('sans lecture : pas de liste vide', async () => {
    const wrapper = await mountSuspended(ActivityCalendar, { props: { ...props, days: [] } })
    expect(wrapper.find('ul.sr-only').exists()).toBe(false)
  })

  it('legende Moins / Plus avec les 5 niveaux, decorative', async () => {
    const wrapper = await mountSuspended(ActivityCalendar, { props })
    const legend = wrapper.find('.calendar__legend')
    expect(legend.attributes('aria-hidden')).toBe('true')
    expect(legend.text()).toBe('MoinsPlus')
    expect(legend.findAll('.calendar__cell').map((cell) => cell.classes().at(-1))).toEqual([
      'calendar__cell--0',
      'calendar__cell--1',
      'calendar__cell--2',
      'calendar__cell--3',
      'calendar__cell--4',
    ])
  })

  it('libelles des mois et zone defilante atteignable au clavier', async () => {
    const wrapper = await mountSuspended(ActivityCalendar, { props })
    const months = wrapper.findAll('.calendar__month').map((month) => month.text())
    expect(months[0]).toBe('janv.')
    expect(months).toHaveLength(12)
    expect(wrapper.find('.calendar__scroller').attributes('tabindex')).toBe('0')
  })
})
