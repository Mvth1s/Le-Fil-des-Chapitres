import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Langue dans laquelle un membre lit un titre. Les entrees existantes passent
 * en francais, modifiable sur chaque fiche.
 *
 * dismissed_chapter : nombre de chapitres lus que l'administrateur a refuse
 * d'ajouter a la fiche (services/chapter_reports.ts).
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('user_webtoons', (table) => {
      table
        .string('reading_language', 2)
        .notNullable()
        .defaultTo('fr')
        .checkIn(['fr', 'en'], 'user_webtoons_reading_language_check')
      table.integer('dismissed_chapter').nullable()
    })
  }

  async down() {
    this.schema.alterTable('user_webtoons', (table) => {
      table.dropColumns('reading_language', 'dismissed_chapter')
    })
  }
}
