import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated, openAccountMenu } from './helpers'
import { THEME_COLORS, THEME_STORAGE_KEY } from '../app/utils/theme'

// Etape 22 : theme clair par defaut, choix "Sombre" memorise et reapplique
// au rechargement sans flash, mode "Systeme" qui suit prefers-color-scheme.

// Releve data-theme au moment ou le <body> apparait dans le DOM, donc avant
// son premier rendu : si l'attribut est deja la, aucun flash n'est possible.
// addInitScript s'execute avant tout script de la page.
async function recordThemeAtBody(page: Page) {
  await page.addInitScript(() => {
    const w = window as Window & { __themeAtBody?: string | null }
    new MutationObserver((_mutations, observer) => {
      // body est null tant que le parseur ne l'a pas atteint (type DOM trop optimiste).
      if ((document.body as HTMLElement | null) === null) return
      w.__themeAtBody = document.documentElement.getAttribute('data-theme')
      observer.disconnect()
    }).observe(document, { childList: true, subtree: true })
  })
}

async function themeAtBody(page: Page) {
  return page.evaluate(() => (window as Window & { __themeAtBody?: string | null }).__themeAtBody)
}

// Messages de console d'une violation CSP (Chromium) : script inline bloque.
const CSP_VIOLATION = /Content Security Policy|Refused to execute/i

function collectCspViolations(page: Page): string[] {
  const violations: string[] = []
  page.on('console', (message) => {
    if (CSP_VIOLATION.test(message.text())) violations.push(message.text())
  })
  return violations
}

const html = (page: Page) => page.locator('html')
const header = (page: Page) => page.getByRole('banner')

test('le theme clair est applique par defaut', async ({ page }) => {
  await recordThemeAtBody(page)
  await gotoHydrated(page, '/')
  expect(await themeAtBody(page)).toBe('light')
  await expect(html(page)).toHaveAttribute('data-theme', 'light')
  await openAccountMenu(page)
  await expect(header(page).getByRole('radio', { name: 'Clair' })).toBeChecked()
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', THEME_COLORS.light)
})

test('le choix Sombre persiste apres rechargement, sans flash', async ({ page }) => {
  const violations = collectCspViolations(page)
  await recordThemeAtBody(page)
  // La stack E2E sert le build de production : la CSP doit etre active,
  // sinon ce test ne prouverait rien sur le script inline.
  const first = await page.goto('/')
  expect(first?.headers()['content-security-policy']).toContain("script-src 'self' 'unsafe-inline'")
  await gotoHydrated(page, '/')
  await openAccountMenu(page)
  await header(page).getByRole('radio', { name: 'Sombre' }).check()
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  expect(await page.evaluate((key) => localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('dark')

  await page.reload()
  // Attribut present avant le rendu du body : pose par le script du head.
  expect(await themeAtBody(page)).toBe('dark')
  await page.waitForFunction(() => !!document.querySelector<Element & { __vue_app__?: unknown }>('#__nuxt')?.__vue_app__)
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await openAccountMenu(page)
  await expect(header(page).getByRole('radio', { name: 'Sombre' })).toBeChecked()
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', THEME_COLORS.dark)
  // Les tokens sombres sont bien appliques (fond --color-bg sombre).
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).toBe('rgb(30, 27, 21)')

  // Navigation cote client : le theme reste.
  await page.getByRole('link', { name: 'Catalogue' }).first().click()
  await expect(page).toHaveURL(/\/catalogue$/)
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')

  expect(violations).toEqual([])
})

test('un autre onglet suit le changement de theme', async ({ page, context }) => {
  await gotoHydrated(page, '/')
  const other = await context.newPage()
  await gotoHydrated(other, '/')
  await openAccountMenu(page)
  await header(page).getByRole('radio', { name: 'Sombre' }).check()
  await expect(html(other)).toHaveAttribute('data-theme', 'dark')
  await openAccountMenu(other)
  await expect(header(other).getByRole('radio', { name: 'Sombre' })).toBeChecked()
})

test('le script de theme est le premier script execute du head', async ({ page }) => {
  const response = await page.request.get('/')
  const source = await response.text()
  const head = source.slice(0, source.indexOf('</head>'))
  // Premier script executable (l'importmap et les donnees JSON ne s'executent pas).
  const scripts = [...head.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter(
    ([, attrs]) => !/type="(importmap|application\/json)"/.test(attrs ?? '')
  )
  expect(scripts[0]?.[2]).toContain(THEME_STORAGE_KEY)
  expect(scripts[0]?.[1]).not.toMatch(/\b(defer|async|type="module")/)
})

test('le mode Systeme suit prefers-color-scheme en direct', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await gotoHydrated(page, '/')
  await openAccountMenu(page)
  await header(page).getByRole('radio', { name: 'Système' }).check()
  await expect(html(page)).toHaveAttribute('data-theme', 'light')

  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')

  await page.reload()
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html(page)).toHaveAttribute('data-theme', 'light')
})

test('le selecteur est utilisable au clavier', async ({ page }) => {
  await gotoHydrated(page, '/')
  await openAccountMenu(page)
  await header(page).getByRole('radio', { name: 'Clair' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(header(page).getByRole('radio', { name: 'Sombre' })).toBeChecked()
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
})
