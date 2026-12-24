import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Jonction entre une entree de liste de lecture et un tag (roadmap etape 18).
 * Cascade des deux cotes : supprimer un tag le retire des entrees sans
 * toucher aux entrees ; retirer une entree de la liste efface ses
 * associations sans toucher aux tags.
 *
 * Que le tag et l'entree appartiennent au meme utilisateur est verifie par
 * le controller (user_list_controller.ts), pas par une contrainte en base.
 */
export default class extends BaseSchema {
  protected tableName = 'user_webtoon_tags'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table
        .uuid('user_webtoon_id')
        .notNullable()
        .references('id')
        .inTable('user_webtoons')
        .onDelete('CASCADE')

      table.uuid('tag_id').notNullable().references('id').inTable('tags').onDelete('CASCADE')

      // Une association une seule fois ; couvre aussi la recherche par entree.
      table.primary(['user_webtoon_id', 'tag_id'])
      // Recherche par tag (comptage des entrees, cascade a la suppression).
      table.index(['tag_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
