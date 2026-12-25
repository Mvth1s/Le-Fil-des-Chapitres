import { BaseSchema } from '@adonisjs/lucid/schema'

// Copie figee de OFFICIAL_SITES (services/official_sites.ts) au 25/12/2026.
const OFFICIAL_SITES = [
  'webtoons.com',
  'ono.live',
  'lezhin.fr',
  'lezhin.com',
  'lezhinus.com',
  'allskreen.com',
  'tapas.io',
  'tappytoon.com',
  'manta.net',
  'toomics.com',
  'pocketcomics.com',
  'webnovel.com',
  'inkr.com',
  'izneo.com',
  'mangas.io',
  'mangaplus.shueisha.co.jp',
  'crunchyroll.com',
  'comic.naver.com',
  'webtoon.kakao.com',
  'page.kakao.com',
]
const HOST = `lower(split_part(split_part(url, '/', 3), ':', 1))`
const OFFICIAL = `(^|\\.)(${OFFICIAL_SITES.map((site) => site.replaceAll('.', '\\.')).join('|')})$`

/**
 * Le catalogue partage ne garde que les liens officiels.
 *
 * Aucun lien n'est perdu : les autres sont ranges dans archived_webtoon_links,
 * que l'API ne lit jamais. Le premier de chaque fiche (francais d'abord)
 * devient le lien personnel de l'administrateur, sur ses propres entrees de
 * liste. Les autres membres ne recoivent rien : le site ne distribue pas ces
 * liens. down() remet tout en place.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('user_webtoons', (table) => {
      table.string('personal_link', 500).nullable()
    })
    this.schema.createTable('archived_webtoon_links', (table) => {
      table.uuid('id').primary()
      table
        .uuid('webtoon_id')
        .notNullable()
        .references('id')
        .inTable('webtoons')
        .onDelete('CASCADE')
      table.string('url', 500).notNullable()
      table.string('language', 10).notNullable()
      table.integer('position').notNullable()
    })
    this.defer(async (db) => {
      await db.rawQuery(
        `INSERT INTO archived_webtoon_links (id, webtoon_id, url, language, position)
         SELECT id, webtoon_id, url, language, position FROM webtoon_links WHERE ${HOST} !~ ?`,
        [OFFICIAL]
      )
      await db.rawQuery(
        `UPDATE user_webtoons entry SET personal_link = link.url
         FROM (SELECT DISTINCT ON (webtoon_id) webtoon_id, url FROM archived_webtoon_links
               ORDER BY webtoon_id, (language = 'fr') DESC, position) link, users
         WHERE link.webtoon_id = entry.webtoon_id AND users.id = entry.user_id
           AND users.role = 'admin'`
      )
      await db.rawQuery(
        `DELETE FROM webtoon_links WHERE id IN (SELECT id FROM archived_webtoon_links)`
      )
    })
  }

  async down() {
    this.defer(async (db) => {
      await db.rawQuery(
        `INSERT INTO webtoon_links (id, webtoon_id, url, language, position)
         SELECT id, webtoon_id, url, language, position FROM archived_webtoon_links
         ON CONFLICT (webtoon_id, url) DO NOTHING`
      )
      await db.rawQuery('DROP TABLE archived_webtoon_links')
      await db.rawQuery('ALTER TABLE user_webtoons DROP COLUMN personal_link')
    })
  }
}
