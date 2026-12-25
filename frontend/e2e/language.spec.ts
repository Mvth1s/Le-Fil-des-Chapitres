import { expect, test } from '@playwright/test'
import { gotoHydrated } from './helpers'

// Site en deux langues : langue du navigateur a la premiere visite, puis
// choix dans le menu, retenu par un cookie.
test.describe('navigateur en anglais', () => {
  test.use({ locale: 'en-US' })

  test('page en anglais des le rendu serveur, puis français choisi dans le menu', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error' || message.text().includes('Hydration')) {
        errors.push(message.text())
      }
    })
    const html = await (await page.request.get('/statistiques', { headers: { 'accept-language': 'en-US,en;q=0.9' } })).text()
    expect(html).toContain('lang="en"')
    expect(html).toContain('Your habits')

    await gotoHydrated(page, '/liste')
    await expect(page.getByRole('heading', { level: 1, name: 'My list' })).toBeVisible()
    expect(errors).toEqual([])

    await page.getByRole('button', { name: 'Site language: English' }).click()
    await page.getByRole('button', { name: 'Français', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Ma liste' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Statistiques' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Statistiques' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Statistiques' })).toBeVisible()
  })

  test('messages du serveur en anglais', async ({ page }) => {
    await gotoHydrated(page, '/compte')
    await page.getByRole('button', { name: 'Change password' }).click()
    await page.getByLabel('Current password').fill('mauvais mot de passe')
    await page.getByLabel('New password').fill('trois mots violets')
    await page.getByLabel('Confirm password').fill('trois mots violets')
    await page.getByRole('button', { name: 'Change password' }).click()
    await expect(page.getByText('That is not your current password.')).toBeVisible()
  })
})
