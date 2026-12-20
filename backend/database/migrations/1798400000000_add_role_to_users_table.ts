import { BaseSchema } from '@adonisjs/lucid/schema'
import { promoteOldestUserToAdmin } from '#services/user_roles'

/**
 * Role des comptes (roadmap etape 25, droits sur le catalogue partage).
 *
 * - role : 'user' ou 'admin', NOT NULL, defaut 'user'. Toute inscription sur
 *   invitation cree donc un compte 'user'. Contrainte CHECK nommee (liste
 *   recopiee ici et non importee : la migration ne doit pas changer si
 *   USER_ROLES evolue).
 * - Donnees existantes : le compte le plus ancien (celui de Mvth1s, cree
 *   avant l'etape 24) devient admin, et lui seul, s'il n'existe pas deja
 *   d'admin (services/user_roles.ts, promoteOldestUserToAdmin). Les autres
 *   comptes eventuels gardent le defaut 'user'. Table vide (CI, nouvelle
 *   installation) : rien a faire, le seeder cree le proprietaire en admin.
 *
 * Changer un role ensuite : node ace user:role <pseudo> <admin|user>.
 * Droits : aucune nouvelle table, grants.sql inchange.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('role', 10).notNullable().defaultTo('user')
    })
    this.schema.raw(
      "ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'admin'))"
    )
    // defer : execute apres l'ajout de la colonne, dans la meme transaction
    // de migration.
    this.defer(async (db) => {
      await promoteOldestUserToAdmin(db)
    })
  }

  async down() {
    this.schema.raw('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check')
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('role')
    })
  }
}
