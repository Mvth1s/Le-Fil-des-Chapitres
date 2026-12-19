import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Liens de reinitialisation du mot de passe (roadmap etape 24). Crees par
 * l'administrateur avec `node ace user:reset-password <e-mail ou pseudo>`,
 * consommes par POST /api/auth/reset-password. Pas d'envoi d'e-mail en
 * 1.0.0 : l'administrateur transmet le lien lui-meme.
 *
 * Table dediee plutot qu'une table de jetons generique partagee avec
 * invitations : les deux n'ont ni les memes colonnes (user_id ici, email
 * la-bas) ni la meme duree (1 h contre 7 jours).
 *
 * - token_hash : SHA-256 hexadecimal du jeton, jamais le jeton lui-meme ;
 * - user_id : compte concerne, cascade a la suppression du compte ;
 * - expires_at : 1 heure apres la creation ;
 * - used_at : rempli a l'utilisation, le lien ne sert qu'une fois.
 *
 * Droits : grants.sql (rejoue apres chaque migration) donne le DML a _app.
 */
export default class extends BaseSchema {
  protected tableName = 'password_resets'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.string('token_hash', 64).notNullable().unique()
      table
        .uuid('user_id')
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
        .index()
      table.timestamp('expires_at').notNullable()
      table.timestamp('used_at').nullable()
      table.timestamp('created_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
