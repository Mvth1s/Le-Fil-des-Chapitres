import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Auteur de la fiche du catalogue (roadmap etape 25).
 *
 * - created_by : compte qui a cree la fiche (POST /api/webtoons ou import),
 *   nullable, ON DELETE SET NULL : supprimer un compte (etape 26) ne
 *   supprime jamais une fiche que d'autres lisent.
 * - Usage unique aujourd'hui : autoriser le createur d'une fiche a envoyer
 *   sa couverture dans les 15 minutes qui suivent la creation (formulaire de
 *   creation : POST puis POST cover), sans etre admin.
 *
 * Regle 1 de CLAUDE.md (pas de user_id sur webtoons) : la regle protege la
 * separation catalogue / progression. created_by n'est pas une donnee de
 * progression ni une appartenance : la fiche reste partagee, aucune lecture
 * du catalogue n'est filtree par cette colonne, et elle n'est jamais
 * renvoyee par l'API (serializeAs: null). C'est une metadonnee de
 * provenance, comme created_at. Nom distinct de user_id pour ne pas laisser
 * croire a un rattachement.
 *
 * Fiches existantes : NULL (auteur inconnu). Les attribuer au compte admin
 * affirmerait un fait non verifie, et ne donnerait aucun droit de plus
 * (l'admin a deja tous les droits, la fenetre de 15 minutes est passee).
 *
 * Droits : aucune nouvelle table, grants.sql inchange.
 */
export default class extends BaseSchema {
  protected tableName = 'webtoons'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table
        .uuid('created_by')
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
        .index()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropForeign(['created_by'])
      table.dropIndex(['created_by'])
      table.dropColumn('created_by')
    })
  }
}
