import { ADMIN_ONLY_MESSAGE } from './auth'

/*
 * Corbeille (roadmap etape 19) : textes et calculs de la page Corbeille et
 * de la restauration, fonctions pures testables sans Nuxt.
 */

// Pas de duree de conservation dupliquee ici : le backend renvoie purgeAt
// pour chaque element (GET /api/trash), seule source de la date de purge.

const DAY_MS = 24 * 60 * 60 * 1000

// Fuseau fixe : l'affichage ne depend ni du serveur (SSR) ni de la machine
// qui lance les tests.
const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** "2027-01-17T10:00:00.000+00:00" => "17/01/2027" (jour civil a Paris). */
export function formatTrashDate(iso: string): string {
  return dateFormat.format(new Date(iso))
}

/**
 * Jours entiers restants avant la purge, arrondis au superieur (il reste
 * "1 jour" jusqu'a la derniere seconde), jamais negatif.
 */
export function daysUntilPurge(purgeAt: string, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((new Date(purgeAt).getTime() - now.getTime()) / DAY_MS))
}

/** "Suppression définitive le 17/01/2027 (dans 12 jours)". */
export function purgeLabel(purgeAt: string, now: Date = new Date()): string {
  const days = daysUntilPurge(purgeAt, now)
  const delay =
    days === 0 ? t("aujourd'hui") : t('dans {0}', [countLabel(days, 'jour', 'jours')])
  return t('Suppression définitive le {0} ({1})', [formatTrashDate(purgeAt), delay])
}

/**
 * Message d'echec d'une restauration : 409 = titre repris entre-temps par
 * un autre webtoon (message explicite du backend), 404 = l'element n'est
 * plus dans la corbeille (deja restaure ou supprime definitivement).
 */
export function restoreErrorMessage(error: unknown): string {
  const { statusCode, data } = (error ?? {}) as {
    statusCode?: number
    data?: { errors?: Array<{ message?: string }> }
  }
  if (statusCode === 409) {
    const message = data?.errors?.find((entry) => entry.message)?.message
    if (message) return translateMessage(message)
  }
  if (statusCode === 403) return t(ADMIN_ONLY_MESSAGE)
  if (statusCode === 404) return t("Ce webtoon n'est plus dans la corbeille.")
  return t('La restauration a échoué. Réessaie dans un instant.')
}
