import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Copie figee de normalizeTitle (app/services/title_normalizer.ts) telle
 * qu'a l'etape 16. Volontairement dupliquee : une migration doit produire
 * le meme resultat a chaque execution, meme si le code applicatif evolue
 * plus tard. Ne pas la modifier ; un changement de normalisation passe par
 * une nouvelle migration qui recalcule les colonnes.
 */
function normalizeTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/['\u2019`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
}

/**
 * Titres alternatifs et anti-doublon (roadmap etape 16).
 *
 * Normalisation dans le code plutot qu'avec l'extension PostgreSQL unaccent :
 * pas de dependance a une extension cote alwaysdata, et une seule fonction
 * (services/title_normalizer.ts) partagee par les hooks des modeles, cette
 * migration et la recherche. Le resultat est stocke dans normalized_title.
 *
 * 1. webtoons.normalized_title : ajoutee nullable, remplie pour les lignes
 *    existantes en TypeScript (copie figee de la fonction des modeles, voir
 *    ci-dessus ; impossible a reproduire a l'identique en SQL pur sans
 *    unaccent), puis NOT NULL.
 *    Indexee mais pas UNIQUE : des titres deja en base pourraient
 *    coincider une fois normalises et feraient echouer la migration. Le
 *    refus des doublons est verifie par les validators (422).
 * 2. Table webtoon_titles, donnee du catalogue (aucun user_id).
 *
 * Droits : grants.sql (rejoue apres chaque migration) couvre la nouvelle
 * table via ALL TABLES et les default privileges.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('webtoons', (table) => {
      table.string('normalized_title', 255).nullable()
    })

    // defer : execute dans l'ordre, entre les deux alterTable, et pas en
    // mode --dry-run. Le catalogue est petit (usage personnel) : une
    // requete par ligne suffit.
    this.defer(async (db) => {
      const rows: { id: string; title: string }[] = await db.from('webtoons').select('id', 'title')
      for (const row of rows) {
        await db
          .from('webtoons')
          .where('id', row.id)
          .update({ normalized_title: normalizeTitle(row.title) })
      }
    })

    this.schema.alterTable('webtoons', (table) => {
      table.string('normalized_title', 255).notNullable().alter()
      table.index(['normalized_title'])
    })

    this.schema.createTable('webtoon_titles', (table) => {
      // UUID genere cote application (hook beforeCreate), comme ailleurs.
      table.uuid('id').primary()

      // Suppression du webtoon => ses titres alternatifs partent avec lui.
      table
        .uuid('webtoon_id')
        .notNullable()
        .references('id')
        .inTable('webtoons')
        .onDelete('CASCADE')

      table.string('title', 255).notNullable()
      // Liste fermee, dupliquee de WEBTOON_TITLE_LANGUAGES (models/webtoon_title.ts).
      table.enum('language', ['fr', 'en', 'ko', 'ja', 'other']).notNullable()
      table.string('normalized_title', 255).notNullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      // Filet de securite : un meme titre (normalise) une seule fois par
      // webtoon. Le controller deduplique avant insertion.
      table.unique(['webtoon_id', 'normalized_title'])
      // Recherche d'un titre egal sur tout le catalogue (anti-doublon).
      table.index(['normalized_title'])
    })
  }

  async down() {
    this.schema.dropTable('webtoon_titles')
    this.schema.alterTable('webtoons', (table) => {
      table.dropIndex(['normalized_title'])
      table.dropColumn('normalized_title')
    })
  }
}
