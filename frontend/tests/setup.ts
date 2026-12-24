import { beforeEach } from 'vitest'

/*
| Authentification (roadmap etape 24) : le middleware de route global
| (app/middleware/auth.global.ts) renvoie vers /connexion sans compte
| connecte. Les tests de pages et de composants existants supposent une
| session : un compte fictif est pose avant chaque test. Les tests de
| l'authentification remettent l'etat qu'ils veulent (null, undefined).
*/
// Admin (roadmap etape 25) : les tests existants affichent les actions
// reservees (modifier, supprimer, corbeille). Les tests des droits posent
// un compte 'user' eux-memes.
export const TEST_USER = {
  id: 'user-1',
  username: 'lectrice',
  email: 'lectrice@example.com',
  role: 'admin' as const,
}

beforeEach(() => {
  useState('auth-user').value = { ...TEST_USER }
  useState('auth-unavailable').value = false
})
