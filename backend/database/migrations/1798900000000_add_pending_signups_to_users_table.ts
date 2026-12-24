import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Inscription libre, validee par l'administrateur : pending_since porte la
 * date de la demande tant que le compte n'est pas accepte. NULL = compte
 * actif, donc rien a reprendre pour les comptes existants. signup_note :
 * mot facultatif a l'administrateur, efface a la validation.
 *
 * Retour arriere : les demandes en attente sont supprimees, elles
 * deviendraient sinon des comptes actifs.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('pending_since', { useTz: true }).nullable()
      table.string('signup_note', 200).nullable()
    })
  }

  async down() {
    this.schema.raw('DELETE FROM users WHERE pending_since IS NOT NULL')
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('pending_since')
      table.dropColumn('signup_note')
    })
  }
}
