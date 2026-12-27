import { BaseSchema } from '@adonisjs/lucid/schema'
import { cleanSummary } from '#services/webtoon_description'

const BOSS_IN_SCHOOL =
  "Seth Kwon est né pour se battre. Mais il a promis à sa mère de ne plus lever la main sur personne, même pour se défendre. Tout change à la mort de son père, qui ne lui laisse qu'un message : « Arrête de te faire botter les fesses. »"

/**
 * Donnees seules : un resume fait uniquement de liens ("Link: - Official
 * French - Piccoma") est retire. "Boss in School" recoit un texte redige pour
 * le site. Un vrai resume, meme saisi a la main, n'est pas touche.
 */
export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      const rows = await db
        .from('webtoons')
        .where((query) => query.whereNotNull('description_fr').orWhereNotNull('description_en'))
        .select('id', 'title', 'description_fr', 'description_en')
      for (const row of rows) {
        const changes: Record<string, string | boolean | null> = {}
        if (row.description_fr && cleanSummary(row.description_fr) === null) {
          changes.description_fr = row.title === 'Boss in School' ? BOSS_IN_SCHOOL : null
          changes.description_fr_by_site = row.title === 'Boss in School'
        }
        if (row.description_en && cleanSummary(row.description_en) === null) {
          changes.description_en = null
        }
        if (Object.keys(changes).length > 0) {
          await db.from('webtoons').where('id', row.id).update(changes)
        }
      }
    })
  }

  async down() {}
}
