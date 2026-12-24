import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Journal de progression (roadmap etape 14) : une ligne par appel qui change
 * reellement chapters_read d'une entree de liste (hausse comme baisse).
 * Rattache a user_webtoons et jamais a webtoons (regle d'architecture 1) :
 * c'est une donnee de suivi personnelle, pas une donnee du catalogue.
 * Pas d'historique retroactif : les progressions deja en base n'ont pas de
 * ligne, le journal commence a la mise en production de l'etape.
 */
export default class extends BaseSchema {
  protected tableName = 'reading_logs'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      // UUID genere cote application (hook beforeCreate du modele), comme
      // pour les autres tables.
      table.uuid('id').primary()

      // Suppression d'une entree de liste => son historique part avec elle.
      table
        .uuid('user_webtoon_id')
        .notNullable()
        .references('id')
        .inTable('user_webtoons')
        .onDelete('CASCADE')

      table.integer('chapters_before').notNullable()
      table.integer('chapters_after').notNullable()

      // Journal immuable : pas de updated_at. timestamp() = timestamptz sous
      // PostgreSQL (comportement par defaut de knex).
      table.timestamp('created_at').notNullable()

      // Lecture typique : l'historique d'une entree, du plus recent au plus
      // ancien (GET /api/user/list/:id/history, puis stats d'activite). id
      // inclus : c'est le critere de departage du tri quand deux lignes ont
      // le meme created_at, l'index couvre donc tout le ORDER BY.
      table.index(['user_webtoon_id', 'created_at', 'id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
