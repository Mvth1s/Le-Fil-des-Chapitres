import app from '@adonisjs/core/services/app'
import { defineConfig, stores } from '@adonisjs/session'

/*
| Sessions utilisateur (roadmap etape 24).
|
| Store "database" (table "sessions", migration 1798300000001) plutot que le
| cookie chiffre : la session vit cote serveur, le cookie ne contient que
| son identifiant signe (APP_KEY). Supprimer une ligne invalide donc la
| session immediatement, ce dont l'etape 27 a besoin (invalidation a la
| deconnexion et au changement de mot de passe). Les lignes sont rattachees
| a l'utilisateur (colonne user_id, session.tag() a la connexion).
|
| Expiration glissante : chaque requete authentifiee repousse l'expiration
| de la ligne (touch du store) et renvoie le cookie avec un Max-Age neuf.
| Sans activite pendant 14 jours, la session expire. Les lignes expirees
| sont supprimees a la lecture et, avec une probabilite de 2 %, a chaque
| ecriture (ramasse-miettes du store).
|
| Le cookie n'est jamais lu par le navigateur (HttpOnly), ne part qu'en
| HTTPS en production (Secure) et pas sur les requetes intersites d'ecriture
| (SameSite=Lax). Pas d'attribut Domain : le proxy Nitro le relaie et le
| navigateur l'attache a l'origine du frontend.
*/
export const SESSION_COOKIE_NAME = 'lfdc_session'

const sessionConfig = defineConfig({
  enabled: true,
  cookieName: SESSION_COOKIE_NAME,

  // Cookie persistant (Max-Age = age) : la session survit a la fermeture du
  // navigateur, indispensable pour l'application installee (PWA).
  clearWithBrowser: false,

  age: '14 days',

  // Un identifiant de session terminee (deconnexion, expiration) n'est
  // jamais reutilise : une requete tardive ne peut pas la faire revivre.
  renewMissingSessionId: true,

  cookie: {
    path: '/',
    httpOnly: true,
    secure: app.inProduction,
    sameSite: 'lax',
  },

  store: 'database',

  stores: {
    database: stores.database({ tableName: 'sessions' }),
  },
})

export default sessionConfig
