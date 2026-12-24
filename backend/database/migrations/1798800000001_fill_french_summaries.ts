import { BaseSchema } from '@adonisjs/lucid/schema'
import { FRENCH_SUMMARIES } from '#database/data/french_summaries'

/**
 * Resumes francais manquants (database/data/french_summaries.ts). Un resume
 * deja present n'est jamais remplace. Donnees seules : rien a defaire.
 */
export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      // "Doom Breaker", titre anglais officiel : la fiche n'avait pas de source.
      await db
        .from('webtoons')
        .where('title', 'Reincarnation of the Suicidal Battle God')
        .whereNull('mangaupdates_id')
        .whereNull('mangadex_id')
        .update({ mangaupdates_id: '1qs65a6' })
      for (const [id, summary] of Object.entries(FRENCH_SUMMARIES)) {
        await db
          .from('webtoons')
          .whereNull('description_fr')
          .where((query) => query.where('mangaupdates_id', id).orWhere('mangadex_id', id))
          .update({ description_fr: summary })
      }
    })
  }

  async down() {}
}
