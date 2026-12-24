import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Rythme de parution (roadmap etape 17). Trois colonnes sur webtoons : ce
 * sont des donnees du titre, partagees, independantes de tout lecteur
 * (regle d'architecture 1). Listes fermees dupliquees de
 * PUBLICATION_STATUSES et RELEASE_FREQUENCIES (models/webtoon.ts), en
 * varchar + CHECK comme les autres enums du schema.
 *
 * - publication_status : etat de la serie chez l'editeur. Le passage
 *   automatique d'une entree de liste en "completed" n'a lieu que pour une
 *   serie "finished" (voir models/user_webtoon.ts).
 * - release_day : jour de parution habituel, 0 = lundi ... 6 = dimanche
 *   (convention ISO decalee de 1, independante de getDay() de JavaScript ou
 *   0 = dimanche). NULL = inconnu.
 * - release_frequency : rythme de parution. NULL = inconnu.
 *
 * Backfill : avant cette etape, atteindre chapters_total passait toujours
 * l'entree en "completed". Pour ne pas changer ce comportement sur les
 * donnees existantes, un webtoon dont le total est connu est considere
 * comme termine ("finished"), les autres comme en cours ("ongoing"). Les
 * nouveaux webtoons sont "ongoing" par defaut.
 */
export default class extends BaseSchema {
  protected tableName = 'webtoons'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table
        .enum('publication_status', ['ongoing', 'hiatus', 'finished', 'cancelled'])
        .notNullable()
        .defaultTo('ongoing')
      table.smallint('release_day').nullable().checkBetween([0, 6])
      table.enum('release_frequency', ['weekly', 'biweekly', 'monthly', 'irregular']).nullable()
    })

    // defer : execute apres l'ajout des colonnes, et pas en mode --dry-run.
    this.defer(async (db) => {
      await db
        .from(this.tableName)
        .whereNotNull('chapters_total')
        .update({ publication_status: 'finished' })
    })
  }

  async down() {
    // Les contraintes CHECK disparaissent avec leurs colonnes.
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('release_frequency')
      table.dropColumn('release_day')
      table.dropColumn('publication_status')
    })
  }
}
