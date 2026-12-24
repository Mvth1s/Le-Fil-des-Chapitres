/*
 * Calendrier d'activite de la page Statistiques (roadmap etape 15), fonctions
 * pures testables sans Nuxt.
 *
 * Les dates arrivent du backend en jours civils de Paris ("YYYY-MM-DD"). Tous
 * les calculs se font en UTC sur ces chaines : aucun fuseau du navigateur ou
 * du serveur SSR ne peut decaler un jour, et le rendu serveur est identique a
 * l'hydratation.
 */
import type { ActivityDay } from '~/types/stats'
import { countLabel } from '~/utils/home'

export type ActivityLevel = 0 | 1 | 2 | 3 | 4

// Nombre de niveaux d'intensite, 0 (aucun chapitre) compris.
export const ACTIVITY_LEVELS: ActivityLevel[] = [0, 1, 2, 3, 4]

export interface ActivityCell {
  date: string
  chapters: number
  level: ActivityLevel
  // Nom accessible et infobulle : "3 chapitres le 12/12/2026".
  label: string
}

export interface ActivityWeek {
  // Date du lundi : cle stable pour v-for.
  key: string
  // 7 cases, du lundi au dimanche ; null = jour hors de la plage (debut de
  // la premiere semaine, fin de la derniere).
  cells: Array<ActivityCell | null>
}

export interface ActivityMonthLabel {
  label: string
  // Index (base 0) de la semaine ou le libelle est affiche.
  column: number
}

export interface ActivityCalendarGrid {
  weeks: ActivityWeek[]
  months: ActivityMonthLabel[]
  activeDays: number
  totalChapters: number
}

const DAY_MS = 24 * 60 * 60 * 1000

// Un libelle de mois ("sept.") occupe environ 3 colonnes : en dessous, deux
// libelles se chevaucheraient.
const MIN_MONTH_LABEL_GAP = 3


// "YYYY-MM-DD" (format garanti par le backend) => minuit UTC de ce jour.
function parseDay(day: string): number {
  return Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
}

function toDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10)
}

/** "2026-12-12" => "12/12/2026". */
export function formatActivityDate(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`
}

/** "3 chapitres le 12/12/2026", "1 chapitre le ...", "Aucun chapitre le ...". */
export function activityCellLabel(chapters: number, day: string): string {
  const count = chapters === 0 ? t('Aucun chapitre') : countLabel(chapters, 'chapitre', 'chapitres')
  return t('{0} le {1}', [count, formatActivityDate(day)])
}

/**
 * Niveau d'intensite relatif au jour le plus charge de la plage : 0 sans
 * lecture, puis 4 tranches egales de 1 a max. Un seul gros jour ecrase donc
 * les autres vers le niveau 1, mais l'echelle reste lisible sans reglage.
 */
export function activityLevel(chapters: number, max: number): ActivityLevel {
  if (chapters <= 0 || max <= 0) return 0
  return Math.min(4, Math.max(1, Math.ceil((chapters / max) * 4))) as ActivityLevel
}

/**
 * Grille du calendrier : une colonne par semaine (lundi en haut), de la
 * semaine de from a celle de to. Les jours absents de "days" valent 0.
 */
export function buildActivityCalendar(
  from: string,
  to: string,
  days: ActivityDay[]
): ActivityCalendarGrid {
  const chaptersByDay = new Map(days.map((day) => [day.date, day.chapters]))
  const max = Math.max(0, ...days.map((day) => day.chapters))
  const start = parseDay(from)
  const end = parseDay(to)
  // getUTCDay : 0 = dimanche. Decalage pour que la semaine commence lundi.
  const firstMonday = start - ((new Date(start).getUTCDay() + 6) % 7) * DAY_MS

  const monthFormat = new Intl.DateTimeFormat(dateLocale(), { month: 'short', timeZone: 'UTC' })
  const weeks: ActivityWeek[] = []
  const months: ActivityMonthLabel[] = []
  let activeDays = 0
  let totalChapters = 0

  for (let monday = firstMonday; monday <= end; monday += 7 * DAY_MS) {
    const cells: Array<ActivityCell | null> = []
    for (let offset = 0; offset < 7; offset += 1) {
      const time = monday + offset * DAY_MS
      if (time < start || time > end) {
        cells.push(null)
        continue
      }
      const date = toDay(time)
      const chapters = chaptersByDay.get(date) ?? 0
      if (chapters > 0) {
        activeDays += 1
        totalChapters += chapters
      }
      cells.push({
        date,
        chapters,
        level: activityLevel(chapters, max),
        label: activityCellLabel(chapters, date),
      })

      // Libelle de mois sur la semaine qui contient le 1er du mois, et sur
      // la premiere semaine pour le mois de depart.
      const isFirstOfMonth = date.endsWith('-01')
      if (isFirstOfMonth || time === start) {
        const column = weeks.length
        const previous = months.at(-1)
        const label = monthFormat.format(new Date(time))
        if (!previous || column - previous.column >= MIN_MONTH_LABEL_GAP) {
          months.push({ label, column })
        } else if (isFirstOfMonth && previous.column === 0) {
          // Le mois de depart, entame, cede sa place au mois suivant.
          months[months.length - 1] = { label, column }
        }
      }
    }
    weeks.push({ key: toDay(monday), cells })
  }

  return { weeks, months, activeDays, totalChapters }
}

/**
 * Detail pour lecteurs d'ecran : les derniers jours lus, du plus recent au
 * plus ancien ("3 chapitres le 12/12/2026"), plutot que 366 cases a parcourir.
 */
export function recentActivityLabels(days: ActivityDay[], count = 10): string[] {
  return days
    .filter((day) => day.chapters > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, count)
    .map((day) => activityCellLabel(day.chapters, day.date))
}

/** Resume textuel du calendrier (visible et lu par les lecteurs d'ecran). */
export function activitySummary(
  from: string,
  to: string,
  grid: Pick<ActivityCalendarGrid, 'activeDays' | 'totalChapters'>
): string {
  const period = t('du {0} au {1}', [formatActivityDate(from), formatActivityDate(to)])
  if (grid.totalChapters === 0) return t('Aucun chapitre lu {0}.', [period])
  const chapters = countLabel(grid.totalChapters, 'chapitre lu', 'chapitres lus')
  const days = countLabel(grid.activeDays, 'jour de lecture', 'jours de lecture')
  return t('{0} en {1} {2}.', [chapters, days, period])
}
