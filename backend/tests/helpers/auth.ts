import { randomBytes } from 'node:crypto'
import hash from '@adonisjs/core/services/hash'
import User from '#models/user'
import type { UserRole } from '#services/user_roles'
import { DEV_USERNAME } from '#database/seeders/user_seeder'

/**
 * Compte des tests fonctionnels : celui de user_seeder.ts (`node ace
 * db:seed` avant `node ace test`, en local comme en CI). Les requetes
 * l'authentifient avec `.loginAs(await testUser())` (plugin authApiClient,
 * tests/bootstrap.ts) : le serveur de test lit alors une vraie session dans
 * la table "sessions", sans passer par POST /api/auth/login.
 *
 * Ce compte est ADMIN (roadmap etape 25, comme le proprietaire en
 * production) : les tests du catalogue existants modifient, suppriment et
 * restaurent des fiches. Pour un compte ordinaire ou un second compte,
 * utiliser createUser().
 *
 * Remplace getCurrentUser() dans les fixtures : depuis l'etape 24, ce
 * dernier lit la session de la requete et n'a pas de sens hors HTTP.
 */
export function testUser() {
  return User.findByOrFail('username', DEV_USERNAME)
}

/** Alias explicite de testUser() pour les tests de droits. */
export const adminUser = testUser

// Un seul hash pour tous les comptes crees par les tests : scrypt est lent,
// et ces comptes se connectent par loginAs(), jamais par mot de passe.
let passwordHash: Promise<string> | null = null

/**
 * Compte supplementaire ('user' par defaut), a creer DANS la transaction
 * globale du test (annulee a la fin) : il disparait avec elle.
 */
export async function createUser(username: string, role: UserRole = 'user') {
  passwordHash ??= hash.make(randomBytes(16).toString('hex'))
  return User.create({
    username,
    email: `${username}@example.com`,
    password: await passwordHash,
    role,
  })
}
