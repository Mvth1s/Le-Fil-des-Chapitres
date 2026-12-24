// Fuseau fixe : l'affichage ne depend ni du serveur (SSR) ni de la machine
// qui lance les tests.
const dateTimeFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/**
 * "2026-12-18T21:23:16.470+00:00" => "18/12/2026 à 22:23".
 * Assemble a partir de formatToParts : le separateur date/heure de Intl
 * varie selon la version d'ICU (espace, virgule).
 */
export function formatReadingLogDate(iso: string): string {
  const parts = dateTimeFormat.formatToParts(new Date(iso))
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''
  const day = `${get('day')}/${get('month')}/${get('year')}`
  return t('{0} à {1}', [day, `${get('hour')}:${get('minute')}`])
}

/** Nombre de lignes chargees a chaque appel ("Voir plus" charge la page suivante). */
export const READING_HISTORY_PAGE_SIZE = 5
