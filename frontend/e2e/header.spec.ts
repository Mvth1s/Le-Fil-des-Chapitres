import { expect, test } from '@playwright/test'
import { gotoHydrated, openAccountMenu } from './helpers'

// Header sur une seule ligne (68px, bordure comprise), avec et sans compte,
// en francais (libelles les plus longs). Menu replie sous 1024px.
const HEADER_HEIGHT = 68

for (const [who, storageState] of [
  ['connecte', undefined],
  ['visiteur', { cookies: [], origins: [] }],
] as const) {
  test.describe(who, () => {
    if (storageState) test.use({ storageState: { cookies: [], origins: [] } })

    test('une seule ligne et aucun debordement, du telephone au grand ecran', async ({ page }) => {
      for (const width of [320, 390, 640, 1023, 1024, 1280, 1920]) {
        await page.setViewportSize({ width, height: 800 })
        await gotoHydrated(page, '/catalogue')
        const sizes = await page.evaluate(() => {
          const header = document.querySelector('header')!
          const { clientWidth, scrollWidth } = document.documentElement
          return {
            height: header.offsetHeight,
            overflow: scrollWidth - clientWidth,
            inner: header.scrollWidth - header.clientWidth,
          }
        })
        expect(sizes, `largeur ${String(width)}`).toEqual({
          height: HEADER_HEIGHT,
          overflow: 0,
          inner: 0,
        })
      }
    })
  })
}

test('menu du compte au clavier : Entree ouvre, Echap ferme et rend le focus', async ({ page }) => {
  await gotoHydrated(page, '/')
  const button = page.getByRole('button', { name: /^Menu du compte de / })
  await button.focus()
  await page.keyboard.press('Enter')
  const link = page.getByRole('link', { name: 'Mon compte' })
  await expect(link).toBeVisible()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(link).toBeHidden()
  await expect(button).toBeFocused()

  await openAccountMenu(page)
  await page.getByRole('heading', { level: 1 }).click()
  await expect(link).toBeHidden()
})

test('telephone : navigation, langue et theme dans le menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await gotoHydrated(page, '/catalogue')
  await expect(page.getByRole('radio', { name: 'Sombre' })).toBeHidden()
  await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
  await page.getByRole('radio', { name: 'Sombre' }).check()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Langue du site : Français' }).click()
  await expect(page.getByRole('button', { name: 'English', exact: true })).toBeVisible()
  // Un Echap par niveau : la langue, puis le menu.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'English', exact: true })).toBeHidden()
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Ma liste' }).click()
  await expect(page).toHaveURL(/\/liste$/)
  await expect(page.getByRole('radio', { name: 'Sombre' })).toBeHidden()
})
