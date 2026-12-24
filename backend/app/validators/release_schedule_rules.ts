import vine from '@vinejs/vine'
import { PUBLICATION_STATUSES, RELEASE_FREQUENCIES } from '#models/webtoon'

/**
 * Rythme de parution (roadmap etape 17), communs a la creation et a la
 * modification d'un webtoon. Tous optionnels : absent = valeur par defaut a
 * la creation ("ongoing", NULL, NULL), inchange a la modification.
 * releaseDay et releaseFrequency acceptent null pour effacer la valeur
 * (rythme devenu inconnu). publicationStatus est NOT NULL en base : comme
 * pour les autres champs optionnels sans nullable(), VineJS traite null
 * comme absent (defaut a la creation, inchange a la modification).
 * releaseDay : 0 = lundi ... 6 = dimanche.
 */
export const releaseScheduleRules = {
  publicationStatus: vine.enum(PUBLICATION_STATUSES).optional(),
  releaseDay: vine.number().withoutDecimals().range([0, 6]).nullable().optional(),
  releaseFrequency: vine.enum(RELEASE_FREQUENCIES).nullable().optional(),
}
