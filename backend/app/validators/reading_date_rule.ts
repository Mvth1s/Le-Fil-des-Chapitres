import vine from '@vinejs/vine'
import { DateTime } from 'luxon'

/** Fuseau des jours de lecture, comme les statistiques et l'import. */
const TIMEZONE = 'Europe/Paris'

/**
 * Jour courant a Paris, pour les dates remplies automatiquement : le serveur
 * est en UTC, une lecture finie a 0 h 30 serait sinon datee de la veille.
 */
export function todayInParis() {
  return DateTime.now().setZone(TIMEZONE).startOf('day')
}

/**
 * startedAt et finishedAt : pas apres aujourd'hui. Meme regle qu'a l'import
 * (validators/import_data.ts), sinon un export ne se reimporte pas.
 */
const notFuture = vine.createRule((value, _options, field) => {
  if (!(value instanceof Date)) return
  // vine.date() lit AAAA-MM-JJ a minuit dans le fuseau du processus.
  if (DateTime.fromJSDate(value).toISODate()! > todayInParis().toISODate()!) {
    field.report('The {{ field }} field must not be in the future', 'notFuture', field)
  }
})

export const readingDateSchema = () => vine.date().use(notFuture())
