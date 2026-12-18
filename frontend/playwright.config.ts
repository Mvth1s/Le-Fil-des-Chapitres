import { defineConfig, devices } from '@playwright/test'

/**
 * Tests de bout en bout (roadmap, etape 12).
 *
 * Playwright ne demarre rien : la stack complete (PostgreSQL, backend,
 * frontend) doit deja tourner, en local avec `docker compose up` ou en CI
 * avec le job "e2e". Jamais contre la production : les tests creent et
 * suppriment des webtoons.
 *
 * Variables (toutes facultatives) :
 * - E2E_BASE_URL : URL du frontend (par defaut http://localhost:3000)
 * - E2E_BASIC_AUTH_USER / E2E_BASIC_AUTH_PASSWORD : identifiants Basic Auth
 *   quand le frontend tourne en mode build (obligatoires dans ce cas).
 */
const user = process.env.E2E_BASIC_AUTH_USER
const password = process.env.E2E_BASIC_AUTH_PASSWORD

export default defineConfig({
  testDir: './e2e',
  // Une seule base partagee : les tests s'executent l'un apres l'autre.
  fullyParallel: false,
  workers: 1,
  // test.only oublie dans un commit fait echouer la CI.
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    httpCredentials: user && password ? { username: user, password } : undefined,
    locale: 'fr-FR',
    // Traces et captures servent au debogage local (test-results/). En CI,
    // elles ne sont pas conservees : la sortie "list" et les logs suffisent.
    trace: process.env.CI ? 'off' : 'retain-on-failure',
    screenshot: process.env.CI ? 'off' : 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
