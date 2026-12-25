import { BaseSchema } from '@adonisjs/lucid/schema'
import { FRENCH_SUMMARIES } from '#database/data/french_summaries'

/**
 * Resumes francais rediges pour le site (FRENCH_SUMMARIES) : la fiche le dit,
 * et le releve de nuit les remplace des que MangaDex a un resume francais.
 * Un texte retouche depuis n'est pas marque. synced_at recule : les series
 * terminees sont relues au prochain passage au lieu d'attendre 30 jours.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('webtoons', (table) => {
      table.boolean('description_fr_by_site').notNullable().defaultTo(false)
    })
    this.defer(async (db) => {
      await db.rawQuery(
        `UPDATE webtoons SET description_fr_by_site = true,
           synced_at = LEAST(synced_at, now() - interval '31 days')
         WHERE description_fr = ANY(?::text[])`,
        [Object.values(FRENCH_SUMMARIES)]
      )
    })
  }

  async down() {
    this.schema.alterTable('webtoons', (table) => {
      table.dropColumn('description_fr_by_site')
    })
  }
}
