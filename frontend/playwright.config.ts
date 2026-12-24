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
 * - E2E_BACKEND_DIR : dossier du backend ou lancer `node ace user:invite`
 *   (par defaut ../backend). Les variables du backend (DB_*, APP_KEY...)
 *   doivent etre dans l'environnement, comme pour le backend lui-meme.
 * - E2E_INVITE_COMMAND : commande complete qui remplace `node ace user:invite
 *   --json` (avec docker compose : `docker compose exec -T backend node ace
 *   user:invite --json`).
 *
 * Authentification (roadmap etape 24) : le projet "setup" (e2e/auth.setup.ts)
 * cree un compte par le parcours d'invitation et enregistre sa session dans
 * STORAGE_STATE ; le projet "chromium" la reutilise pour tous les tests.
 */
export const STORAGE_STATE = 'e2e/.auth/user.json'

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
    locale: 'fr-FR',
    // Traces et captures servent au debogage local (test-results/). En CI,
    // elles ne sont pas conservees : la sortie "list" et les logs suffisent.
    trace: process.env.CI ? 'off' : 'retain-on-failure',
    screenshot: process.env.CI ? 'off' : 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts$/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: STORAGE_STATE },
      dependencies: ['setup'],
    },
    // Memes parcours sur les deux autres moteurs (WebKit : celui de Safari).
    // pwa.spec.ts lit le manifeste par le protocole de debogage de Chromium.
    ...(
      [
        ['firefox', 'Desktop Firefox'],
        ['webkit', 'Desktop Safari'],
      ] as const
    ).map(([name, device]) => ({
      name,
      use: { ...devices[device], storageState: STORAGE_STATE },
      dependencies: ['setup'],
      testIgnore: /pwa\.spec\.ts$/,
    })),
  ],
})
