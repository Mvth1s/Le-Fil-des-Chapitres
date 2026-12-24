import { randomUUID } from 'node:crypto'
import { BaseSchema } from '@adonisjs/lucid/schema'

// Copies figees des listes des modeles (webtoon.ts, webtoon_link.ts, genre.ts).
const COUNTRIES = [
  'KR',
  'CN',
  'JP',
  'TW',
  'TH',
  'ID',
  'VN',
  'FR',
  'BE',
  'ES',
  'IT',
  'GB',
  'US',
  'CA',
]
const LANGUAGES = ['fr', 'en', 'ko', 'ja', 'zh', 'other']
const FRENCH_HOSTS = /scantrad|bentomanga|frscan|scan-fr|scan-vf|jpscan|japscan|phenix|\.fr$/i

/**
 * Informations des fiches, genres classes, liens de lecture multiples.
 *
 * - release_start / release_end : texte "AAAA", "AAAA-MM" ou "AAAA-MM-JJ",
 *   car les sources ne donnent souvent que l'annee.
 * - latest_chapter_fr / _en : dernier chapitre connu par langue. La
 *   progression, elle, reste unique (user_webtoons.chapters_read).
 * - synced_at : dernier passage de webtoons:sync, NULL = jamais completee.
 * - webtoon_links remplace webtoons.link, recopie ici. L'ancienne colonne
 *   reste en base, inutilisee, pour qu'un retour arriere garde les liens :
 *   a supprimer dans une version suivante.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('genres', (table) => {
      table.enum('kind', ['genre', 'public', 'theme']).notNullable().defaultTo('genre')
    })
    this.schema.alterTable('webtoons', (table) => {
      table.string('artist', 255).nullable()
      table.enum('origin_country', COUNTRIES).nullable()
      table.string('release_start', 10).nullable()
      table.string('release_end', 10).nullable()
      table.integer('latest_chapter_fr').nullable()
      table.integer('latest_chapter_en').nullable()
      table.timestamp('synced_at').nullable()
    })
    this.schema.createTable('webtoon_links', (table) => {
      table.uuid('id').primary()
      table
        .uuid('webtoon_id')
        .notNullable()
        .references('id')
        .inTable('webtoons')
        .onDelete('CASCADE')
      table.string('url', 500).notNullable()
      table.enum('language', LANGUAGES).notNullable()
      // 0 = lien principal.
      table.integer('position').notNullable()
      table.unique(['webtoon_id', 'url'])
    })

    this.defer(async (db) => {
      const rows: { id: string; link: string }[] = await db
        .from('webtoons')
        .whereNotNull('link')
        .select('id', 'link')
      for (const { id, link } of rows) {
        const host = URL.canParse(link) ? new URL(link).hostname : ''
        await db.table('webtoon_links').insert({
          id: randomUUID(),
          webtoon_id: id,
          url: link,
          language: FRENCH_HOSTS.test(host) ? 'fr' : 'en',
          position: 0,
        })
      }
    })
  }

  async down() {
    this.schema.dropTable('webtoon_links')
    this.schema.alterTable('webtoons', (table) => {
      table.dropColumns(
        'artist',
        'origin_country',
        'release_start',
        'release_end',
        'latest_chapter_fr',
        'latest_chapter_en',
        'synced_at'
      )
    })
    this.schema.alterTable('genres', (table) => {
      table.dropColumn('kind')
    })
  }
}
