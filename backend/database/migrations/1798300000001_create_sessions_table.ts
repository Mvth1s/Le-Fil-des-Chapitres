import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Sessions utilisateur (roadmap etape 24), lues et ecrites par le store
 * "database" de @adonisjs/session (config/session.ts). Colonnes imposees
 * par ce store (meme forme que sa commande make:session-table) :
 * - id : identifiant aleatoire de la session, celui que porte le cookie
 *   (signe avec APP_KEY) ;
 * - data : contenu de la session signe, ici seulement l'id de l'utilisateur ;
 * - user_id : utilisateur rattache par session.tag() a la connexion, pour
 *   pouvoir invalider toutes ses sessions (etape 27) ;
 * - expires_at : expiration glissante (14 jours sans activite).
 *
 * user_id est une cle etrangere en cascade : supprimer un compte (etape 26)
 * supprime ses sessions. Le store ecrit l'id en texte, PostgreSQL le
 * convertit en uuid.
 *
 * Droits : grants.sql (rejoue apres chaque migration) donne le DML a _app.
 */
export default class extends BaseSchema {
  protected tableName = 'sessions'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id').primary()
      table.text('data').notNullable()
      table.uuid('user_id').nullable().references('id').inTable('users').onDelete('CASCADE').index()
      table.timestamp('expires_at').notNullable().index()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
