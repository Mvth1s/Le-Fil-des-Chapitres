import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Comptes utilisateur (roadmap etape 24, authentification).
 *
 * - email : nullable en base, car le compte deja present (seeder, premier
 *   deploiement) n'en a pas. Toute inscription en fournit un (validator
 *   register) ; l'ajout d'un e-mail au compte existant viendra avec la page
 *   profil (etape 26). 254 caracteres : longueur maximale d'une adresse
 *   (RFC 5321).
 * - unicite insensible a la casse du pseudo et de l'e-mail : index
 *   d'expression sur lower(...), filet de securite derriere la verification
 *   du validator (course entre deux inscriptions). PostgreSQL n'applique pas
 *   l'unicite aux NULL : plusieurs comptes sans e-mail restent possibles.
 *   L'ancienne contrainte UNIQUE sensible a la casse sur username reste en
 *   place, elle est simplement plus faible que la nouvelle.
 *
 * Droits : aucune nouvelle table, grants.sql inchange.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('email', 254).nullable()
    })
    this.schema.raw('CREATE UNIQUE INDEX users_lower_username_unique ON users (lower(username))')
    this.schema.raw('CREATE UNIQUE INDEX users_lower_email_unique ON users (lower(email))')
  }

  async down() {
    this.schema.raw('DROP INDEX IF EXISTS users_lower_email_unique')
    this.schema.raw('DROP INDEX IF EXISTS users_lower_username_unique')
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('email')
    })
  }
}
