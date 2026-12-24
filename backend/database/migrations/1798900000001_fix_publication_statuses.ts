import { BaseSchema } from '@adonisjs/lucid/schema'
import { PUBLICATION_STATUS_FIXES } from '#database/data/publication_status_fixes'

/**
 * Series en pause, annulees ou terminees restees "en cours"
 * (database/data/publication_status_fixes.ts). Un etat deja change a la main
 * n'est jamais remplace. Donnees seules : rien a defaire.
 */
export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      for (const [status, ids] of Object.entries(PUBLICATION_STATUS_FIXES)) {
        await db
          .from('webtoons')
          .whereIn('mangaupdates_id', ids)
          .where('publication_status', 'ongoing')
          .update({ publication_status: status, updated_at: new Date() })
      }
    })
  }

  async down() {}
}
