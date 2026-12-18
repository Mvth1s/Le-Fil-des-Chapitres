import type { Page } from '@playwright/test'

/**
 * Navigue puis attend la fin de l'hydratation de Nuxt. Sans cette attente,
 * un clic peut partir sur le HTML rendu par le serveur avant que Vue ait
 * branche ses gestionnaires d'evenements : le clic est perdu et le test
 * echoue de facon aleatoire. Vue rattache l'application au conteneur racine
 * (propriete __vue_app__) a la fin du montage, hydratation comprise.
 */
export async function gotoHydrated(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => {
    const root = document.querySelector<Element & { __vue_app__?: unknown }>('#__nuxt')
    return !!root?.__vue_app__
  })
}
