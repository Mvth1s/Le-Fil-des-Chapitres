import vine from '@vinejs/vine'
import { IMPORT_MAX_CHAPTERS } from '#validators/import_data'

/**
 * CAHIER_DES_CHARGES.md US-06 : mise a jour rapide de la progression.
 * Deux formes, exclusives :
 * - { increment: true } : bouton "+1 chapitre". Le serveur ajoute 1 a la
 *   valeur en base, donc un onglet pas a jour ne fait jamais reculer la
 *   progression (#117) ;
 * - { chaptersRead: N } : valeur exacte.
 * Si increment est present, chaptersRead est ignore.
 */
const progress = vine.group([
  vine.group.if((data) => 'increment' in data, { increment: vine.literal(true) }),
  vine.group.else({
    chaptersRead: vine.number().withoutDecimals().min(0).max(IMPORT_MAX_CHAPTERS),
  }),
])

export const updateProgressValidator = vine.compile(vine.object({}).merge(progress))
