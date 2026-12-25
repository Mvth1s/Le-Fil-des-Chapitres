import { expect, test } from '@playwright/test'

test.use({ storageState: { cookies: [], origins: [] } })

test('adresse et fiche inconnues : page 404, puis retour au catalogue', async ({ page }) => {
  for (const path of ['/nulle-part', '/catalogue/00000000-0000-4000-8000-000000000000']) {
    const response = await page.goto(path)
    expect(response?.status(), path).toBe(404)
    await expect(page.getByRole('heading', { name: 'Tu as perdu le fil' })).toBeVisible()
  }
  await page.getByRole('link', { name: 'Retrouver le catalogue' }).click()
  await expect(page).toHaveURL(/\/catalogue$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Catalogue global' })).toBeVisible()
})
