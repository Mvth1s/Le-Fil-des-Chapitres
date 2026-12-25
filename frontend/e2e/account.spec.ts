import { expect, test } from '@playwright/test'
import { gotoHydrated, newAccount, openAccountMenu, registerThroughUi } from './helpers'

// Compte (roadmap etapes 26 et 27), dans un contexte sans session : jamais
// avec le compte partage des autres tests, qui serait supprime.
test.use({ storageState: { cookies: [], origins: [] } })

test('changer de mot de passe, deconnecter les autres appareils, supprimer le compte', async ({
  page,
  browser,
}) => {
  const account = newAccount('e2e-compte')
  await registerThroughUi(page, account)
  await openAccountMenu(page)
  await page.getByRole('link', { name: 'Mon compte' }).click()
  await expect(page).toHaveTitle('Mon compte - Le Fil des Chapitres')
  await expect(page.getByText(account.email)).toBeVisible()

  // Second appareil.
  const other = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const login = (password: string) =>
    other.request.post('/api/auth/login', {
      data: { identifier: account.username, password },
    })
  expect((await login(account.password)).status()).toBe(200)

  const password = 'lanterne brume violon'
  await page.getByRole('button', { name: 'Changer le mot de passe' }).click()
  await page.getByLabel('Mot de passe actuel').fill(account.password)
  await page.getByLabel('Nouveau mot de passe').fill(password)
  await page.getByLabel('Confirme le mot de passe').fill(password)
  await page.getByRole('button', { name: 'Changer le mot de passe' }).click()
  await expect(page.getByText('Mot de passe changé.')).toBeVisible()
  expect((await other.request.get('/api/auth/me')).status()).toBe(401)

  expect((await login(password)).status()).toBe(200)
  await page.getByRole('button', { name: 'Déconnecter mes autres appareils' }).click()
  await expect(page.getByText('Un autre appareil a été déconnecté.')).toBeVisible()

  await page.getByRole('button', { name: 'Supprimer mon compte' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Ton mot de passe').fill('pas le bon mot de passe')
  await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()
  await expect(dialog.getByText("Ce n'est pas ton mot de passe actuel.")).toBeVisible()
  await dialog.getByLabel('Ton mot de passe').fill(password)
  await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()
  await expect(page).toHaveURL(/\/catalogue$/)
  await expect(page.getByRole('link', { name: 'Se connecter' })).toBeVisible()
  expect((await login(password)).status()).toBe(400)
  await other.close()
})

test('Confidentialite : lisible sans compte, sans debordement sur mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await gotoHydrated(page, '/catalogue')
  await page.getByRole('link', { name: 'Confidentialité' }).click()
  await expect(page).toHaveURL(/\/confidentialite$/)
  await expect(page.getByRole('heading', { name: 'Qui y a accès' })).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow).toBe(0)
})

test('visiteur : aucun cookie depose en lisant le site', async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const page = await context.newPage()
  for (const path of ['/catalogue', '/confidentialite', '/connexion']) await gotoHydrated(page, path)
  await page.request.get('/api/catalogue')
  expect(await context.cookies()).toEqual([])
  await context.close()
})
