import { randomBytes } from 'node:crypto'
import { BaseSeeder } from '@adonisjs/lucid/seeders'
import hash from '@adonisjs/core/services/hash'
import app from '@adonisjs/core/services/app'
import { cliui } from '@adonisjs/core/ace'
import User from '#models/user'

export const DEV_USERNAME = 'mvth1s'
export const DEV_EMAIL = 'mvth1s@example.com'

/**
 * Compte local de developpement et de test (jamais en production :
 * bootstrap_seeder.ts s'en charge). Les donnees de demonstration
 * (webtoon_seeder.ts) et les tests backend s'y rattachent.
 *
 * Mot de passe (roadmap etape 24) : aleatoire, genere a la creation du
 * compte, jamais ecrit dans le depot ni en base en clair (seul son hash).
 * En developpement, il est affiche UNE fois dans la console de
 * `node ace db:seed` (logger de terminal d'ace, comme les messages de la
 * commande, et non le logger applicatif qui finirait dans les journaux)
 * pour pouvoir se connecter. Compte deja present
 * (relance du seeder, base creee avant l'etape 24) : rien n'est modifie ;
 * pour (re)definir le mot de passe : `node ace user:reset-password mvth1s`.
 */
export default class extends BaseSeeder {
  static environment = ['development', 'test']

  async run() {
    const existing = await User.findBy('username', DEV_USERNAME)
    if (existing) return

    const password = randomBytes(12).toString('base64url')
    // Admin (roadmap etape 25), comme le compte proprietaire en production :
    // la migration du role a tourne sur une table vide, elle n'a promu
    // personne. Les tests s'appuient dessus (tests/helpers/auth.ts).
    await User.create({
      username: DEV_USERNAME,
      email: DEV_EMAIL,
      password: await hash.make(password),
      role: 'admin',
    })
    if (app.inDev) {
      cliui().logger.info(`Compte de dev cree : ${DEV_USERNAME} / ${password}`)
    }
  }
}
