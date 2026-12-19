import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Corbeille (roadmap etape 19).
 *
 * - deleted_at : NULL = webtoon actif, sinon date de mise en corbeille.
 *   DELETE /api/webtoons/:id la remplit au lieu de supprimer la ligne : les
 *   entrees de liste, l'historique, les tags d'entree et les titres
 *   alternatifs restent en base, masques par le scope Lucid "active"
 *   (models/webtoon.ts). Indexee pour la page Corbeille et la purge.
 * - La contrainte UNIQUE pleine sur title devient un index unique partiel
 *   (WHERE deleted_at IS NULL) : un titre en corbeille ne bloque pas la
 *   recreation du meme titre. Le nom de l'index est repris dans
 *   services/unique_violation.ts (traduction de la violation en 422).
 *
 * Down : la contrainte UNIQUE pleine echouerait si un titre existe a la
 * fois en corbeille et dans le catalogue actif. Les webtoons en corbeille
 * sont donc SUPPRIMES DEFINITIVEMENT (cascade reelle : entrees de liste,
 * historique, titres alternatifs) avant de la recreer. Un rollback vide
 * donc la corbeille : a ne lancer qu'en connaissance de cause.
 */
export default class extends BaseSchema {
  protected tableName = 'webtoons'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('deleted_at').nullable().index()
      table.dropUnique(['title'])
    })

    this.schema.raw(
      'CREATE UNIQUE INDEX webtoons_title_active_unique ON webtoons (title) WHERE deleted_at IS NULL'
    )
  }

  async down() {
    // defer : execute dans l'ordre, avant la recreation de la contrainte.
    this.defer(async (db) => {
      await db.from(this.tableName).whereNotNull('deleted_at').delete()
    })

    this.schema.raw('DROP INDEX webtoons_title_active_unique')

    this.schema.alterTable(this.tableName, (table) => {
      table.unique(['title'])
      table.dropIndex(['deleted_at'])
      table.dropColumn('deleted_at')
    })
  }
}
