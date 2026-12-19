import { beforeEach } from 'vitest'

/*
| Authentification (roadmap etape 24) : le middleware de route global
| (app/middleware/auth.global.ts) renvoie vers /connexion sans compte
| connecte. Les tests de pages et de composants existants supposent une
| session : un compte fictif est pose avant chaque test. Les tests de
| l'authentification remettent l'etat qu'ils veulent (null, undefined).
*/
export const TEST_USER = { id: 'user-1', username: 'lectrice', email: 'lectrice@example.com' }

beforeEach(() => {
  useState('auth-user').value = { ...TEST_USER }
  useState('auth-unavailable').value = false
})
