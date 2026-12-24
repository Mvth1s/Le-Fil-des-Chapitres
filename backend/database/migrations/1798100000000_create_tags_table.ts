import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Tags personnels (roadmap etape 18). Un tag appartient a un utilisateur,
 * jamais au catalogue : il se rattache aux entrees de la liste de lecture
 * (user_webtoons) par la table user_webtoon_tags, jamais a webtoons
 * (regle d'architecture 1).
 *
 * Droits : grants.sql (rejoue apres chaque migration) couvre la nouvelle
 * table via ALL TABLES et les default privileges.
 */
export default class extends BaseSchema {
  protected tableName = 'tags'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      // UUID genere cote application (hook beforeCreate), comme ailleurs.
      table.uuid('id').primary()

      // Suppression de l'utilisateur => ses tags partent avec lui.
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')

      // 40 caracteres : un libelle court, lisible sur une pastille de carte.
      table.string('name', 40).notNullable()

      // Cle de couleur de la charte, pas d'hexadecimal libre. Liste fermee,
      // dupliquee de TAG_COLORS (models/tag.ts) ; varchar + CHECK comme les
      // statuts de user_webtoons.
      table.enum('color', ['primary', 'blue', 'rose', 'beige', 'accent']).notNullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })

    // Unicite insensible a la casse par utilisateur ("Relecture" et
    // "relecture" sont le meme tag). Index d'expression : knex ne sait pas
    // le declarer avec table.unique(). Filet de securite derriere la
    // verification du validator (course entre deux requetes). Il sert aussi
    // la liste des tags d'un utilisateur (user_id en premiere colonne).
    this.schema.raw(
      'CREATE UNIQUE INDEX tags_user_id_lower_name_unique ON tags (user_id, lower(name))'
    )
  }

  async down() {
    // L'index part avec la table.
    this.schema.dropTable(this.tableName)
  }
}
