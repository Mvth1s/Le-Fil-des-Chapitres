import { randomUUID } from 'node:crypto'
import { BaseSchema } from '@adonisjs/lucid/schema'

// Editions francaises officielles sur WEBTOON, verifiees une a une le
// 24/12/2026 (flux RSS lisible et a jour, titre confirme par MangaUpdates).
const OFFICIAL_LINKS: Record<string, string> = {
  'Absolute Reign': 'action/absolute-reign/list?title_no=7787',
  'Bad Born Blood': 'action/bad-born-blood/list?title_no=7933',
  'Catastrophic Necromancer': 'action/catastrophic-necromancer/list?title_no=6587',
  'Dungeon Odyssey': 'action/dungeon-odyssey/list?title_no=8635',
  'I Obtained a Mythic Item': 'action/mythic-item-obtained/list?title_no=4669',
  'Le Monde Après la Chute': 'action/the-world-after-the-fall/list?title_no=4193',
  'My Daughter Is a Dragon': 'fantasy/my-daughter-is-a-dragon/list?title_no=8937',
  'Nano Machine': 'fantasy/nano-mashin/list?title_no=4341',
  'Overgeared': 'action/overgeared/list?title_no=10269',
  'Player Who Returned 10,000 Years Later':
    'action/player-who-returned-10000-years-later/list?title_no=9922',
  'Return of the Mount Hua Sect': 'fantasy/return-of-the-blossoming-blade/list?title_no=4335',
  'Return to Player': 'fantasy/return-to-player/list?title_no=2558',
  'Solo Max-Level Newbie': 'fantasy/max-level-newbie/list?title_no=3517',
  'Surviving the Game as a Barbarian':
    'action/surviving-the-game-as-a-barbarian/list?title_no=5604',
  'The Late Game Healer Is Way Too Strong':
    'action/the-veteran-healer-is-overpowered/list?title_no=8261',
  'Tomb Raider King': 'action/tomb-raider-king/list?title_no=10073',
}

/**
 * Donnees seulement :
 * - ajoute les liens WEBTOON officiels en francais, apres les liens deja
 *   presents (le lien principal ne change pas) ;
 * - manga-scantrad est passe de .io a .com : meme chemin, nouveau domaine.
 * Sans effet sur une base ou ces titres n'existent pas.
 */
export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      for (const [title, path] of Object.entries(OFFICIAL_LINKS)) {
        await db.rawQuery(
          `INSERT INTO webtoon_links (id, webtoon_id, url, language, position)
           SELECT ?::uuid, w.id, ?, 'fr',
             (SELECT COALESCE(MAX(position) + 1, 0) FROM webtoon_links WHERE webtoon_id = w.id)
           FROM webtoons w WHERE w.title = ? AND w.deleted_at IS NULL
           ON CONFLICT (webtoon_id, url) DO NOTHING`,
          [randomUUID(), `https://www.webtoons.com/fr/${path}`, title]
        )
      }
      await db.rawQuery(
        `UPDATE webtoon_links SET url = replace(url, '//manga-scantrad.io/', '//manga-scantrad.com/')
         WHERE url LIKE 'https://manga-scantrad.io/%'`
      )
    })
  }

  // Rien a defaire : les liens ajoutes restent valides.
  async down() {}
}
