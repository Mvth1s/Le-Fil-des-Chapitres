import { expect, test } from '@playwright/test'
import { gotoHydrated } from './helpers'

test('formulaire invalide : les erreurs 422 du backend sont affichées', async ({ page }) => {
  await gotoHydrated(page, '/catalogue/new?manuel=1')
  // Aucune validation cote client : c'est bien le validator du backend qui
  // repond 422, et le formulaire doit afficher ses messages.
  await page.getByRole('button', { name: 'Ajouter au catalogue' }).click()

  const titleField = page.getByRole('textbox', { name: 'Titre', exact: true })
  await expect(titleField).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('.app-input__error').first()).toBeVisible()
  await expect(page).toHaveURL(/\/catalogue\/new\?manuel=1$/)
})

test('webtoon inexistant : page 404 du site, meme connecte', async ({ page }) => {
  await gotoHydrated(page, '/catalogue/00000000-0000-4000-8000-000000000000')
  await expect(page.getByRole('heading', { name: 'Tu as perdu le fil' })).toBeVisible()
})
