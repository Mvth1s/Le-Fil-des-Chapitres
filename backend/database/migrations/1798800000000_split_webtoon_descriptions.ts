import { BaseSchema } from '@adonisjs/lucid/schema'
import { splitDescription } from '#services/webtoon_description'

/**
 * Resume par langue et identifiants des sources (fiches en francais et en
 * anglais). L'ancienne colonne description reste en base, inutilisee, pour
 * un retour arriere : a supprimer dans une version suivante. Sa valeur
 * d'avant est donc intacte. webtoons.link, gardee pour la meme raison
 * depuis la 0.4.0, est supprimee.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('webtoons', (table) => {
      table.text('description_fr').nullable()
      table.text('description_en').nullable()
      // Identifiants d'adresse : mangaupdates.com/series/<id>, mangadex.org/title/<id>.
      table.string('mangaupdates_id', 12).nullable().index()
      table.string('mangadex_id', 36).nullable()
      table.dropColumn('link')
    })
    this.defer(async (db) => {
      const rows: { id: string; description: string }[] = await db
        .from('webtoons')
        .whereNotNull('description')
        .select('id', 'description')
      for (const { id, description } of rows) {
        const split = splitDescription(description)
        await db.from('webtoons').where('id', id).update({
          description_fr: split.descriptionFr,
          description_en: split.descriptionEn,
          mangaupdates_id: split.mangaupdatesId,
          mangadex_id: split.mangadexId,
        })
      }
    })
  }

  async down() {
    this.schema.alterTable('webtoons', (table) => {
      table.dropColumns('description_fr', 'description_en', 'mangaupdates_id', 'mangadex_id')
      table.string('link', 500).nullable()
    })
  }
}
