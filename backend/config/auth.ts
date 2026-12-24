import { defineConfig } from '@adonisjs/auth'
import { sessionGuard, sessionUserProvider } from '@adonisjs/auth/session'
import type { InferAuthenticators, InferAuthEvents, Authenticators } from '@adonisjs/auth/types'

/*
| Authentification par session (roadmap etape 24) : un seul guard, "web",
| qui stocke l'id de l'utilisateur dans la session (config/session.ts).
| Pas de jeton "se souvenir de moi" : la session dure deja 14 jours
| glissants. La verification du mot de passe est faite par
| app/services/credentials.ts (temps constant, hash factice), pas par le
| mixin withAuthFinder qui rehacherait les mots de passe deja haches par
| les seeders et les commandes.
*/
const authConfig = defineConfig({
  default: 'web',
  guards: {
    web: sessionGuard({
      useRememberMeTokens: false,
      provider: sessionUserProvider({
        model: () => import('#models/user'),
      }),
    }),
  },
})

export default authConfig

declare module '@adonisjs/auth/types' {
  export interface Authenticators extends InferAuthenticators<typeof authConfig> {}
}
declare module '@adonisjs/core/types' {
  interface EventsList extends InferAuthEvents<Authenticators> {}
}
