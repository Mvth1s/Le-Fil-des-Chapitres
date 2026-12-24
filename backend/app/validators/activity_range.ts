import vine, { errors } from '@vinejs/vine'
import { DateTime } from 'luxon'

/**
 * Fuseau de reference des statistiques d'activite (roadmap etape 15) : un
 * "jour" de lecture est un jour civil a Paris, quel que soit le fuseau du
 * serveur ou du navigateur. Fixe cote backend, jamais envoye par le client.
 */
export const ACTIVITY_TIMEZONE = 'Europe/Paris'

// Plage par defaut : 365 jours, aujourd'hui compris. Plage maximale : 366
// jours (une annee bissextile complete).
export const ACTIVITY_DEFAULT_DAYS = 365
export const ACTIVITY_MAX_DAYS = 366

const ISO_DAY = 'yyyy-MM-dd'

/**
 * Jour civil strict au format YYYY-MM-DD : rejette 2026-02-30 ou 2026-1-5.
 * vine.date() n'est pas utilise : il convertit en Date dans le fuseau du
 * processus, et sa regle afterOrSameAs compare a "maintenant" quand l'autre
 * champ est absent.
 */
const isoDay = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string') return
  if (!DateTime.fromFormat(value, ISO_DAY, { zone: ACTIVITY_TIMEZONE }).isValid) {
    field.report('The {{ field }} field must be a valid date (YYYY-MM-DD)', 'isoDay', field)
  }
})

/** Query de GET /api/stats/activity : from et to facultatifs. */
export const activityRangeValidator = vine.compile(
  vine.object({
    from: vine.string().trim().use(isoDay()).optional(),
    to: vine.string().trim().use(isoDay()).optional(),
  })
)

export interface ActivityRange {
  from: string
  to: string
}

/**
 * Complete les bornes absentes puis verifie la coherence de la plage.
 * - to absent : aujourd'hui a Paris.
 * - from absent : to moins 364 jours (365 jours au total).
 * Les erreurs sont levees au format de VineJS pour donner la meme reponse
 * 422 qu'un champ invalide.
 */
export function resolveActivityRange(payload: { from?: string; to?: string }): ActivityRange {
  const to = payload.to
    ? DateTime.fromFormat(payload.to, ISO_DAY, { zone: ACTIVITY_TIMEZONE })
    : DateTime.now().setZone(ACTIVITY_TIMEZONE).startOf('day')
  const from = payload.from
    ? DateTime.fromFormat(payload.from, ISO_DAY, { zone: ACTIVITY_TIMEZONE })
    : to.minus({ days: ACTIVITY_DEFAULT_DAYS - 1 })

  if (from > to) {
    throw new errors.E_VALIDATION_ERROR([
      {
        field: 'from',
        rule: 'beforeOrSameAs',
        message: 'The from field must be a date before or same as to',
      },
    ])
  }

  // Nombre de jours bornes comprises. Calcul sur les jours civils : le
  // passage a l'heure d'ete ne fausse pas le compte.
  const days = Math.round(to.diff(from, 'days').days) + 1
  if (days > ACTIVITY_MAX_DAYS) {
    throw new errors.E_VALIDATION_ERROR([
      {
        field: 'from',
        rule: 'maxRange',
        message: `The date range must not exceed ${ACTIVITY_MAX_DAYS} days`,
      },
    ])
  }

  return { from: from.toISODate()!, to: to.toISODate()! }
}
