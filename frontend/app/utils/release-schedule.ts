import type { PublicationStatus, ReleaseFrequency, Webtoon } from '~/types/webtoon'
import type { UserWebtoon } from '~/types/user-webtoon'

/*
 * Rythme de parution (roadmap etape 17) : libelles francais et textes de la
 * fiche, fonctions pures testables sans Nuxt.
 */

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  ongoing: 'En cours de parution',
  hiatus: 'En pause',
  finished: 'Terminée',
  cancelled: 'Annulée',
}

export const RELEASE_FREQUENCY_LABELS: Record<ReleaseFrequency, string> = {
  weekly: 'Hebdomadaire',
  biweekly: 'Toutes les deux semaines',
  monthly: 'Mensuelle',
  irregular: 'Irrégulière',
}

// Index = releaseDay du backend (0 = lundi ... 6 = dimanche).
export const RELEASE_DAY_LABELS = [
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
] as const

// "Hebdomadaire, le mardi", "Mensuelle, le premier lundi du mois",
// "Irrégulière", "Le mardi" (frequence inconnue). null si rien n'est connu.
export function releaseScheduleLabel(
  webtoon: Pick<Webtoon, 'releaseDay' | 'releaseFrequency'>
): string | null {
  const { releaseDay, releaseFrequency } = webtoon
  const day = releaseDay === null ? null : RELEASE_DAY_LABELS[releaseDay]?.toLowerCase()
  if (releaseFrequency === null) return day ? `Le ${day}` : null
  const frequency = RELEASE_FREQUENCY_LABELS[releaseFrequency]
  if (!day || releaseFrequency === 'irregular') return frequency
  if (releaseFrequency === 'monthly') return `${frequency}, le premier ${day} du mois`
  return `${frequency}, le ${day}`
}

// Section "A lire cette semaine" de l'accueil : entrees avec un nouveau
// chapitre probable, par jour de parution (lundi d'abord) puis par titre.
// Meme tri que GET /api/user/list/to-read-this-week.
export function toReadThisWeek(entries: UserWebtoon[]): UserWebtoon[] {
  return entries
    .filter((entry) => entry.newChapterLikely)
    .sort(
      (a, b) =>
        (a.webtoon.releaseDay ?? 7) - (b.webtoon.releaseDay ?? 7) ||
        a.webtoon.title.localeCompare(b.webtoon.title, 'fr')
    )
}
