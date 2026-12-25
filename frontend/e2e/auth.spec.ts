import { expect, test, type Page } from '@playwright/test'
import {
  adminRequest,
  deleteWebtoonForever,
  gotoHydrated,
  newAccount,
  openAccountMenu,
  registerThroughUi,
  type E2EAccount,
} from './helpers'
import { STORAGE_STATE } from '../playwright.config'

// Etape 24 : authentification. Ces tests partent SANS session (le
// storageState global est remplace par un etat vide).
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
    await expect(
      page.getByRole('button', { name: `Menu du compte de ${account.username}` })
    ).toBeVisible()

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
    await openAccountMenu(page)
    await page.getByRole('button', { name: 'Se déconnecter' }).click()
    await expect(page).toHaveURL(/\/connexion$/)
    expect((await page.request.get('/api/user/list')).status()).toBe(401)

    // 4. Page protegee sans session : redirection avec la cible.
    // Hydratation attendue : un mot de passe tape avant est perdu (WebKit).
    await gotoHydrated(page, '/liste')
    await expectLoginRedirect(page, '/liste')

    // 5. Connexion par e-mail : retour sur la page demandee, le titre y est.
    await login(page, account.email.toUpperCase(), account.password)
    await expect(page).toHaveURL(/:\d+\/liste$/)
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
  await openAccountMenu(page)
  await page.getByRole('button', { name: 'Se déconnecter' }).click()
  await expect(page).toHaveURL(/\/connexion$/)

  await gotoHydrated(page, '/connexion?redirect=//evil.example/x')
  await login(page, account.username, account.password)
  await expect(page).toHaveURL(/^http:\/\/[^/]+\/$/)
})

test('demande de compte : attente, accord de l administrateur, connexion', async ({
  page,
  browser,
}) => {
  const account = newAccount('e2e-demande')
  await gotoHydrated(page, '/catalogue')
  await page.getByRole('link', { name: 'Créer un compte' }).click()
  await page.getByLabel('Pseudo').fill(account.username)
  await page.getByLabel('Adresse e-mail').fill(account.email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(account.password)
  await page.getByLabel('Confirme le mot de passe').fill(account.password)
  await page.getByRole('button', { name: 'Envoyer ma demande' }).click()
  await expect(page.getByText('Ta demande est envoyée.')).toBeVisible()

  await page.getByRole('link', { name: 'Se connecter' }).last().click()
  await login(page, account.username, account.password)
  await expect(formAlert(page)).toContainText('attend encore la validation')

  const admin = await browser.newContext({ storageState: STORAGE_STATE })
  const adminPage = await admin.newPage()
  await gotoHydrated(adminPage, '/catalogue')
  await expect(
    adminPage.getByRole('button', { name: /demandes? d'inscription à traiter/ })
  ).toBeVisible()
  await openAccountMenu(adminPage)
  await adminPage.getByRole('link', { name: /^Demandes d'inscription/ }).click()
  await adminPage.getByRole('button', { name: `Accepter ${account.username}` }).click()
  await expect(adminPage.getByText(`${account.username} peut maintenant se connecter.`)).toBeVisible()
  await admin.close()

  await login(page, account.username, account.password)
  await expect(
    page.getByRole('button', { name: `Menu du compte de ${account.username}` })
  ).toBeVisible()
  // Compte ordinaire : la page des demandes lui est fermée.
  await page.goto('/demandes')
  await expect(page).toHaveURL(/\/catalogue$/)
})

test('PWA : start_url et raccourci menent a la connexion sans session', async ({ page }) => {
  await page.goto('/liste')
  await expectLoginRedirect(page, '/liste')
  await expect(page.getByRole('heading', { level: 1, name: 'Connexion' })).toBeVisible()
  await expect(page).toHaveTitle('Connexion - Le Fil des Chapitres')

  await page.goto('/liste?statut=reading')
  await expectLoginRedirect(page, '/liste?statut=reading')
})

test('pages publiques : inscription et reinitialisation sans session', async ({ page }) => {
  await gotoHydrated(page, '/inscription')
  await expect(page.getByRole('button', { name: 'Envoyer ma demande' })).toBeVisible()
  await gotoHydrated(page, '/reinitialisation?token=inconnu')
  await expect(page).toHaveURL(/\/reinitialisation$/)
  await page.getByLabel('Nouveau mot de passe').fill('un mot de passe solide')
  await expect(page.getByText('3 règles sur 3 respectées')).toBeAttached()
  await page.getByRole('button', { name: 'Afficher le mot de passe' }).first().click()
  await expect(page.getByLabel('Nouveau mot de passe')).toHaveAttribute('type', 'text')
  await page.getByLabel('Confirme le mot de passe').fill('un mot de passe solide')
  await page.getByRole('button', { name: 'Enregistrer le mot de passe' }).click()
  await expect(formAlert(page)).toContainText("n'est pas valide ou a expiré")
})

test('visiteur : catalogue et fiche lisibles, sans lien de lecture ni action', async ({ page }) => {
  const admin = await adminRequest()
  const title = `E2E visiteur ${String(Date.now())}`
  const link = 'https://www.webtoons.com/fr/lire-e2e'
  const created = await admin.post('/api/webtoons', {
    data: {
      title,
      author: 'Auteur E2E',
      publicationStatus: 'ongoing',
      links: [{ url: link, language: 'fr' }],
    },
  })
  const { id } = (await created.json()) as { id: string }
  try {
    // L'accueil est personnel : un visiteur arrive sur le catalogue.
    await gotoHydrated(page, '/')
    await expect(page).toHaveURL(/\/catalogue$/)
    await expect(page.getByText('Ajouter un webtoon')).toHaveCount(0)
    await expect(page.getByLabel('Statut dans ma liste')).toHaveCount(0)
    await page.getByRole('link', { name: title }).click()
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page.getByText('Lire ce webtoon')).toHaveCount(0)

    // Ni dans la page rendue par le serveur, ni dans l'API.
    expect(await (await page.request.get(`/catalogue/${id}`)).text()).not.toContain(link)
    expect(await (await page.request.get('/api/catalogue')).text()).not.toContain(link)

    await page.locator('main').getByRole('link', { name: 'Se connecter' }).click()
    await expectLoginRedirect(page, `/catalogue/${id}`)
    await page.goto('/catalogue/new')
    await expectLoginRedirect(page, '/catalogue/new')
  } finally {
    await deleteWebtoonForever({ request: admin }, id)
    await admin.dispose()
  }
})

test('trop d essais de connexion : le delai est affiche', async ({ page, browserName }) => {
  // Le compteur est cote serveur, 20 echecs par adresse : le rejouer sur chaque
  // navigateur depasserait cette limite et bloquerait les autres tests.
  test.skip(browserName !== 'chromium', 'limite partagee par adresse IP')
  await gotoHydrated(page, '/connexion')
  const identifier = `bloque-${String(Date.now())}`
  for (let attempt = 1; attempt <= 6; attempt++) {
    const answered = page.waitForResponse('**/api/auth/login')
    await login(page, identifier, 'mauvais mot de passe')
    expect((await answered).status()).toBe(attempt <= 5 ? 400 : 429)
  }
  await expect(formAlert(page)).toContainText('Trop de tentatives')
})
