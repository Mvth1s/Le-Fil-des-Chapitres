import { DateTime } from 'luxon'
import type { UserWebtoonStatus } from '#models/user_webtoon'
import type { PublicationStatus, ReleaseFrequency } from '#models/webtoon'

/**
 * "Nouveau chapitre probable" (roadmap etape 17), sans scraping : deduit du
 * rythme de parution declare sur le webtoon et de la date de la derniere
 * progression du lecteur. Fonctions pures, "now" injectable pour les tests.
 *
 * Les jours sont compares en dates calendaires a l'heure de Paris (fuseau
 * de l'utilisateur, comme les stats d'activite) : une progression lundi a
 * 23 h 30 a Paris (22 h 30 UTC) compte pour lundi.
 */
export const RELEASE_TIMEZONE = 'Europe/Paris'

export interface NewChapterLikelyInput {
  status: UserWebtoonStatus
  chaptersRead: number
  chaptersTotal: number | null
  publicationStatus: PublicationStatus
  // 0 = lundi ... 6 = dimanche.
  releaseDay: number | null
  releaseFrequency: ReleaseFrequency | null
  // Date du dernier reading_logs de l'entree, sinon updated_at de l'entree.
  lastProgressAt: DateTime
}

// Ecart minimal entre la derniere progression et maintenant pour une serie
// bimensuelle : une parution sur deux ne peut pas etre devinee depuis le
// seul jour de la semaine.
const BIWEEKLY_MIN_DAYS = 14

/**
 * Vrai si toutes les conditions sont reunies :
 * - entree "reading", serie "ongoing" ;
 * - lecteur a jour (chapters_total connu et > 0, chapters_read >= chapters_total ;
 *   un total de 0 ne dit rien des parutions) ;
 * - jour de parution connu et rythme weekly, biweekly ou monthly
 *   (irregular ou inconnu : jamais) ;
 * - au moins une parution attendue strictement apres le jour de la derniere
 *   progression, jusqu'a aujourd'hui inclus :
 *   - weekly : un jour de parution ;
 *   - biweekly : au moins 14 jours ecoules (une periode de 14 jours contient
 *     forcement un jour de parution) ;
 *   - monthly : le premier jour de parution du mois (jour 1 a 7).
 */
export function isNewChapterLikely(input: NewChapterLikelyInput, now: DateTime = DateTime.now()) {
  if (input.status !== 'reading' || input.publicationStatus !== 'ongoing') return false
  if (input.chaptersTotal === null || input.chaptersTotal <= 0) return false
  if (input.chaptersRead < input.chaptersTotal) return false
  if (input.releaseDay === null || input.releaseFrequency === null) return false

  const lastDay = input.lastProgressAt.setZone(RELEASE_TIMEZONE).startOf('day')
  const today = now.setZone(RELEASE_TIMEZONE).startOf('day')
  if (today <= lastDay) return false

  switch (input.releaseFrequency) {
    case 'weekly':
      return firstReleaseDayAfter(lastDay, input.releaseDay) <= today
    case 'biweekly':
      return (
        daysBetween(lastDay, today) >= BIWEEKLY_MIN_DAYS &&
        firstReleaseDayAfter(lastDay, input.releaseDay) <= today
      )
    case 'monthly':
      return hasMonthlyReleaseBetween(lastDay, today, input.releaseDay)
    default:
      return false
  }
}

// Convention du projet (0 = lundi ... 6 = dimanche) vers Luxon (1 = lundi ... 7 = dimanche).
export function toLuxonWeekday(releaseDay: number) {
  return releaseDay + 1
}

// Premier jour de parution strictement apres `day` (1 a 7 jours plus tard).
function firstReleaseDayAfter(day: DateTime, releaseDay: number) {
  const offset = (toLuxonWeekday(releaseDay) - day.weekday + 7) % 7 || 7
  return day.plus({ days: offset })
}

function daysBetween(from: DateTime, to: DateTime) {
  return Math.round(to.diff(from, 'days').days)
}

// Premier jour `releaseDay` du mois de `day` (entre le 1 et le 7).
function firstReleaseDayOfMonth(day: DateTime, releaseDay: number) {
  const first = day.startOf('month')
  const offset = (toLuxonWeekday(releaseDay) - first.weekday + 7) % 7
  return first.plus({ days: offset })
}

// Une parution mensuelle tombe-t-elle dans ]lastDay, today] ? On examine le
// mois de lastDay puis les suivants jusqu'a celui de today.
function hasMonthlyReleaseBetween(lastDay: DateTime, today: DateTime, releaseDay: number) {
  for (let month = lastDay.startOf('month'); month <= today; month = month.plus({ months: 1 })) {
    const release = firstReleaseDayOfMonth(month, releaseDay)
    if (release > lastDay && release <= today) return true
  }
  return false
}
