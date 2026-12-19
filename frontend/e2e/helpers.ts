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

/**
 * Nettoyage d'un webtoon cree par un test (roadmap etape 19) : depuis la
 * corbeille, DELETE /api/webtoons/:id ne supprime plus rien, il met le
 * webtoon en corbeille. La suppression definitive (DELETE /api/trash/:id)
 * evite que la base locale se remplisse de webtoons en corbeille. Les deux
 * appels sont tolerants : le webtoon peut deja etre en corbeille ou absent
 * (404), selon l'endroit ou le test s'est arrete.
 */
export async function deleteWebtoonForever(page: Page, id: string) {
  await page.request.delete(`/api/webtoons/${id}`)
  await page.request.delete(`/api/trash/${id}`)
}
