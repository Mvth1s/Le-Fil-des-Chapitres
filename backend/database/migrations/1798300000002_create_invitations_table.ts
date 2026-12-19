import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Invitations a l'inscription (roadmap etape 24). Creees par
 * `node ace user:invite`, consommees par POST /api/auth/register.
 *
 * - token_hash : SHA-256 hexadecimal du jeton. Le jeton lui-meme n'existe
 *   que dans le lien affiche par la commande : une fuite de la base ne
 *   permet pas de s'inscrire. Unique, sert a la recherche.
 * - email : facultatif ; s'il est renseigne, seule cette adresse peut
 *   utiliser l'invitation.
 * - expires_at : 7 jours apres la creation.
 * - used_at : rempli a l'inscription, l'invitation ne sert qu'une fois.
 *
 * Droits : grants.sql (rejoue apres chaque migration) donne le DML a _app.
 */
export default class extends BaseSchema {
  protected tableName = 'invitations'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.string('token_hash', 64).notNullable().unique()
      table.string('email', 254).nullable()
      table.timestamp('expires_at').notNullable()
      table.timestamp('used_at').nullable()
      table.timestamp('created_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
