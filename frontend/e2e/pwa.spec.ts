import { expect, test, type Page } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated } from './helpers'
import { OFFLINE_WRITE_MESSAGE } from '../app/utils/offline'
import { THEME_COLORS } from '../app/utils/theme'

// Etape 23 : application installable. Manifeste et icones, service worker
// enregistre et actif, page hors ligne, +1 refuse sans reseau, CSP respectee.
// Le service worker n'est enregistre qu'en production : ces tests visent le
// build (stack E2E), comme la CI.

const CSP_VIOLATION = /Content Security Policy|Refused to (execute|load|connect|apply)/i

function collectCspViolations(page: Page): string[] {
  const violations: string[] = []
  page.on('console', (message) => {
    if (CSP_VIOLATION.test(message.text())) violations.push(message.text())
  })
  return violations
}

// Attend que la page soit controlee par le service worker actif. A la toute
// premiere visite, clients.claim() (activate) prend le controle sans recharger.
async function waitForServiceWorkerControl(page: Page) {
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.ready
    return registration.active?.state === 'activated' && !!navigator.serviceWorker.controller
  })
}

interface Manifest {
  start_url: string
  display: string
  theme_color: string
  icons: Array<{ src: string; sizes: string }>
  shortcuts: Array<{ name: string; url: string }>
}

test('le manifeste se charge avec les identifiants, JSON valide, icones en 200', async ({ page }) => {
  const violations = collectCspViolations(page)
  const response = await page.goto('/')
  const csp = response?.headers()['content-security-policy'] ?? ''
  expect(csp).toContain("worker-src 'self'")
  expect(csp).toContain("manifest-src 'self'")

  const link = page.locator('link[rel="manifest"]')
  await expect(link).toHaveAttribute('href', '/manifest.webmanifest')
  await expect(link).toHaveAttribute('crossorigin', 'use-credentials')

  const manifestResponse = await page.request.get('/manifest.webmanifest')
  expect(manifestResponse.status()).toBe(200)
  expect(manifestResponse.headers()['content-type']).toMatch(/application\/manifest\+json|json/)
  const manifest = JSON.parse(await manifestResponse.text()) as Manifest
  expect(manifest.start_url).toBe('/liste')
  expect(manifest.display).toBe('standalone')
  expect(manifest.theme_color).toBe(THEME_COLORS.light)

  for (const src of [...manifest.icons.map((icon) => icon.src), '/apple-touch-icon.png']) {
    const icon = await page.request.get(src)
    expect(icon.status(), src).toBe(200)
    expect(icon.headers()['content-type'], src).toBe('image/png')
  }
  expect(violations).toEqual([])
})

// Le manifeste tel que Chromium le lit et l'analyse (avec les identifiants,
// grace a crossorigin="use-credentials") : aucune erreur d'analyse.
// Page.getInstallabilityErrors n'est pas utilise : Chromium recent le renvoie
// vide meme sans manifeste. Lighthouse n'a plus de categorie PWA (v12+).
test('Chromium lit et analyse le manifeste sans erreur', async ({ page }) => {
  await gotoHydrated(page, '/liste')
  await waitForServiceWorkerControl(page)
  const cdp = await page.context().newCDPSession(page)
  const manifest = await cdp.send('Page.getAppManifest')
  expect(new URL(manifest.url).pathname).toBe('/manifest.webmanifest')
  expect(manifest.errors).toEqual([])
})

test('Basic Auth : pages et API protegees, fichiers PWA sans donnee', async ({ baseURL }) => {
  // Seulement quand la Basic Auth est active (build de production local).
  test.skip(!process.env.E2E_BASIC_AUTH_USER, 'Basic Auth desactivee')
  // fetch de Node : request.newContext heriterait des httpCredentials de la config.
  const anonymous = (path: string) => fetch(new URL(path, baseURL))
  // Cible de start_url et du raccourci, et donnees : identifiants exiges.
  for (const path of ['/liste', '/liste?statut=reading', '/api/user/list']) {
    expect((await anonymous(path)).status, path).toBe(401)
  }
  // Les fichiers de public/ (manifeste, sw.js, icones, page hors ligne) sont
  // servis avant le middleware, en local comme sur le CDN de Vercel : ils ne
  // contiennent aucune donnee (docs/SECURITE.md, risque accepte). La page
  // hors ligne ne doit donc jamais en contenir.
  const offline = await anonymous('/offline.html')
  expect(offline.status).toBe(200)
  expect(await offline.text()).not.toContain('__NUXT')
})

test('le service worker s enregistre et s active sur toute l app', async ({ page }) => {
  const violations = collectCspViolations(page)
  await gotoHydrated(page, '/')
  await waitForServiceWorkerControl(page)
  const registration = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    return { scope: reg.scope, script: reg.active?.scriptURL ?? '' }
  })
  expect(new URL(registration.scope).pathname).toBe('/')
  expect(new URL(registration.script).pathname).toBe('/sw.js')

  // Rien de /api dans les caches, seulement l'interface.
  const cached = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) {
      for (const req of await (await caches.open(name)).keys()) urls.push(new URL(req.url).pathname)
    }
    return urls
  })
  expect(cached).toContain('/offline.html')
  expect(cached.filter((path) => path.startsWith('/api'))).toEqual([])
  expect(violations).toEqual([])
})

test.describe('hors ligne', () => {
  const title = `E2E pwa ${String(Date.now())}`
  let createdId: string | null = null

  test.afterEach(async ({ page, context }) => {
    await context.setOffline(false)
    if (createdId) await deleteWebtoonForever(page, createdId)
    createdId = null
  })

  test('navigation : page hors ligne ; +1 : message clair, valeur inchangee', async ({
    page,
    context,
  }) => {
    const violations = collectCspViolations(page)
    const created = await page.request.post('/api/webtoons', {
      data: { title, author: 'Auteur E2E', chaptersTotal: 5, publicationStatus: 'ongoing' },
    })
    expect(created.status()).toBe(201)
    createdId = ((await created.json()) as { id: string }).id
    const added = await page.request.post('/api/user/list', {
      data: { webtoonId: createdId, status: 'reading' },
    })
    expect(added.status()).toBe(201)
    const entryId = ((await added.json()) as { id: string }).id
    const progress = await page.request.patch(`/api/user/list/${entryId}/progress`, {
      data: { chaptersRead: 2 },
    })
    expect(progress.status()).toBe(200)

    // Cible du raccourci "Reprendre ma lecture" : onglet "En cours" actif.
    await gotoHydrated(page, '/liste?statut=reading')
    await waitForServiceWorkerControl(page)
    await expect(page.getByRole('button', { name: /^En cours/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    const card = page.locator('.wt-card', { hasText: title })
    await expect(card).toContainText('Ch. 2 / 5')
    const plusOne = page.getByRole('button', { name: `+1 chapitre, ${title}` })

    // 1. Reseau coupe pendant la requete (TypeError de fetch), navigateur
    //    encore "en ligne" : meme message, rien ne change.
    await page.route('**/api/user/list/*/progress', (route) => route.abort('internetdisconnected'))
    await plusOne.click()
    await expect(page.getByRole('alert')).toContainText(OFFLINE_WRITE_MESSAGE)
    await expect(card).toContainText('Ch. 2 / 5')
    await page.unroute('**/api/user/list/*/progress')
    await page.getByRole('alert').getByRole('button', { name: 'Fermer le message' }).click()
    await expect(page.getByRole('alert')).toBeEmpty()

    // 2. Hors ligne (navigator.onLine faux) : message clair, valeur inchangee.
    await context.setOffline(true)
    // setOffline atteint aussi le service worker : c'est sur self.navigator.onLine
    // qu'il decide de servir la page hors ligne aux navigations.
    const [worker] = context.serviceWorkers()
    expect(worker).toBeDefined()
    expect(await worker!.evaluate(() => navigator.onLine)).toBe(false)
    await plusOne.click()
    await expect(page.getByRole('alert')).toContainText(OFFLINE_WRITE_MESSAGE)
    await expect(card).toContainText('Ch. 2 / 5')

    // 3. Navigation hors ligne : page de repli servie par le service worker
    //    (il ne repond aux navigations que si navigator.onLine est faux).
    await page.goto('/catalogue')
    await expect(page.getByRole('heading', { name: 'Pas de connexion' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Réessayer' })).toHaveAttribute('href', '/liste')

    // Retour en ligne : la progression n'a pas bouge cote serveur.
    await context.setOffline(false)
    const list = await page.request.get('/api/user/list')
    const entry = ((await list.json()) as Array<{ id: string; chaptersRead: number }>).find(
      (item) => item.id === entryId
    )
    expect(entry?.chaptersRead).toBe(2)
    expect(violations).toEqual([])
  })
})
