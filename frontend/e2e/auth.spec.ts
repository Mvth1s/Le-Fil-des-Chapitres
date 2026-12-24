import { expect, test, type Page } from '@playwright/test'
import {
  adminRequest,
  deleteWebtoonForever,
  gotoHydrated,
  newAccount,
  registerThroughUi,
  type E2EAccount,
} from './helpers'

// Etape 24 : authentification. Ces tests partent SANS session (le
// storageState global est remplace par un etat vide) ; la Basic Auth reste
// fournie par httpCredentials (playwright.config.ts).
test.use({ storageState: { cookies: [], origins: [] } })

// Le navigateur peut afficher ?redirect= encode (%2F) ou non : on compare
// la valeur decodee du parametre.
async function expectLoginRedirect(page: Page, target: string) {
  await expect(page).toHaveURL(/\/connexion\?redirect=/)
  expect(new URL(page.url()).searchParams.get('redirect')).toBe(target)
}

// Alerte du formulaire (la region des notifications porte aussi role="alert").
function formAlert(page: Page) {
  return page.locator('main [role="alert"]')
}

async function login(page: Page, identifier: string, password: string) {
  await page.getByLabel('Pseudo ou adresse e-mail').fill(identifier)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
}

test.describe('parcours complet', () => {
  let createdId: string | null = null
  let account: E2EAccount

  test.afterEach(async () => {
    // Compte de ce test : 'user', la corbeille lui est refusee (roadmap
    // etape 25). Nettoyage avec la session du compte admin.
    if (createdId) {
      const admin = await adminRequest()
      await deleteWebtoonForever({ request: admin }, createdId)
      await admin.dispose()
    }
    createdId = null
  })

  test('invitation, inscription, ajout a la liste, deconnexion, redirection, connexion', async ({
    page,
  }) => {
    account = newAccount('e2e-flow')

    // 1. Inscription sur invitation : le compte est connecte aussitot.
    await registerThroughUi(page, account)
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText(account.username)).toBeVisible()

    // 2. Ajout d'un titre a la liste de ce compte.
    const title = `E2E auth ${String(Date.now())}`
    const created = await page.request.post('/api/webtoons', {
      data: { title, author: 'Auteur E2E', publicationStatus: 'ongoing' },
    })
    expect(created.status()).toBe(201)
    createdId = ((await created.json()) as { id: string }).id
    await gotoHydrated(page, `/catalogue/${createdId}`)
    await page.getByLabel('Statut de lecture').selectOption({ label: 'En cours' })
    await page.getByRole('button', { name: 'Ajouter à ma liste' }).click()
    await expect(page.locator('.my-list__summary')).toContainText('Ch. 0')

    // 3. Deconnexion depuis la navbar : retour a la connexion, plus d'acces.
    await page.getByRole('button', { name: 'Se déconnecter' }).click()
    await expect(page).toHaveURL(/\/connexion$/)
    expect((await page.request.get('/api/user/list')).status()).toBe(401)

    // 4. Page protegee sans session : redirection avec la cible.
    await page.goto('/liste')
    await expectLoginRedirect(page, '/liste')

    // 5. Connexion par e-mail : retour sur la page demandee, le titre y est.
    await login(page, account.email.toUpperCase(), account.password)
    await expect(page).toHaveURL(/\/liste$/)
    await expect(page.getByText(title)).toBeVisible()
  })
})

test('connexion refusee : message generique', async ({ page }) => {
  await gotoHydrated(page, '/connexion')
  await login(page, 'compte-inexistant', 'mot de passe quelconque')
  await expect(formAlert(page)).toHaveText('Identifiants invalides.')
  await expect(page).toHaveURL(/\/connexion$/)
})

test('redirect externe ignore apres connexion', async ({ page }) => {
  const account = newAccount('e2e-redirect')
  await registerThroughUi(page, account)
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('button', { name: 'Se déconnecter' }).click()
  await expect(page).toHaveURL(/\/connexion$/)

  await gotoHydrated(page, '/connexion?redirect=//evil.example/x')
  await login(page, account.username, account.password)
  await expect(page).toHaveURL(/^http:\/\/[^/]+\/$/)
})

test('PWA : start_url et raccourci menent a la connexion sans session', async ({ page }) => {
  await page.goto('/liste')
  await expectLoginRedirect(page, '/liste')
  await expect(page.getByRole('heading', { level: 1, name: 'Connexion' })).toBeVisible()

  await page.goto('/liste?statut=reading')
  await expectLoginRedirect(page, '/liste?statut=reading')
})

test('pages publiques : inscription et reinitialisation sans session', async ({ page }) => {
  await gotoHydrated(page, '/inscription')
  await expect(formAlert(page)).toContainText('incomplet')
  await gotoHydrated(page, '/reinitialisation?token=inconnu')
  await expect(page).toHaveURL(/\/reinitialisation$/)
  await page.getByLabel('Nouveau mot de passe').fill('un mot de passe solide')
  await page.getByLabel('Confirme le mot de passe').fill('un mot de passe solide')
  await page.getByRole('button', { name: 'Enregistrer le mot de passe' }).click()
  await expect(formAlert(page)).toContainText("n'est pas valide ou a expiré")
})
