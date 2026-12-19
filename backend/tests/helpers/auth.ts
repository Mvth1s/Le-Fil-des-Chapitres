import User from '#models/user'
import { DEV_USERNAME } from '#database/seeders/user_seeder'

/**
 * Compte des tests fonctionnels : celui de user_seeder.ts (`node ace
 * db:seed` avant `node ace test`, en local comme en CI). Les requetes
 * l'authentifient avec `.loginAs(await testUser())` (plugin authApiClient,
 * tests/bootstrap.ts) : le serveur de test lit alors une vraie session dans
 * la table "sessions", sans passer par POST /api/auth/login.
 *
 * Remplace getCurrentUser() dans les fixtures : depuis l'etape 24, ce
 * dernier lit la session de la requete et n'a pas de sens hors HTTP.
 */
export function testUser() {
  return User.findByOrFail('username', DEV_USERNAME)
}
