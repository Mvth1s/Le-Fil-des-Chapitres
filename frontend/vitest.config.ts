import { defineVitestConfig } from '@nuxt/test-utils/config'

// environment: 'nuxt' : boot un contexte Nuxt minimal par fichier de test,
// pour que les auto-imports (composants App*, composables) et l'alias '~'
// utilises partout dans le projet fonctionnent tels quels dans les tests.
export default defineVitestConfig({
  test: {
    environment: 'nuxt',
    // e2e/ contient les tests Playwright (npm run test:e2e), pas des tests Vitest.
    exclude: ['**/node_modules/**', 'e2e/**'],
    // Compte connecte par defaut (roadmap etape 24), voir tests/setup.ts.
    setupFiles: ['./tests/setup.ts'],
  },
})
