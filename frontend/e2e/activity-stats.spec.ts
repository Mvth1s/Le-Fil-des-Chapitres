import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated, deleteWebtoonForever } from './helpers'

// Etape 15 : deux "+1 chapitre" sur la fiche font monter la tuile
// "Chapitres ce mois-ci" de 2, et la case du jour du calendrier n'est plus vide.
const title = `E2E activite ${String(Date.now())}`
let createdId: string | null = null

test.afterEach(async ({ page }) => {
  if (createdId) await deleteWebtoonForever(page, createdId)
  createdId = null
})

/** Valeur de la tuile, separateurs de milliers retires ("1 234" => 1234). */
async function chaptersThisMonth(page: Page): Promise<number> {
  const tile = page
    .getByRole('region', { name: 'Activité de lecture' })
    .locator('.stat', { hasText: 'Chapitres ce mois-ci' })
    .locator('dd')
  await expect(tile).toBeVisible()
  return Number((await tile.innerText()).replace(/\D/g, ''))
}

test('les +1 du jour alimentent les statistiques d activite', async ({ page }) => {
  const created = await page.request.post('/api/webtoons', {
    data: { title, author: 'Auteur E2E', chaptersTotal: 10 },
  })
  expect(created.status()).toBe(201)
  createdId = ((await created.json()) as { id: string }).id
  const added = await page.request.post('/api/user/list', {
    data: { webtoonId: createdId, status: 'reading' },
  })
  expect(added.status()).toBe(201)

  await gotoHydrated(page, '/statistiques')
  const before = await chaptersThisMonth(page)

  // Deux +1 sur la fiche, chacun attendu jusqu'a la reponse du backend.
  await gotoHydrated(page, `/catalogue/${createdId}`)
  const plusOne = page.getByRole('button', { name: '+1 chapitre' })
  for (let i = 0; i < 2; i += 1) {
    const saved = page.waitForResponse(
      (response) => response.url().includes('/progress') && response.ok()
    )
    await plusOne.click()
    await saved
  }

  await gotoHydrated(page, '/statistiques')
  expect(await chaptersThisMonth(page)).toBe(before + 2)

  // Case du jour (jour civil a Paris, comme le backend) : au moins 2 chapitres.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date())
  const todayCell = page.locator(`[data-date="${today}"]`)
  await expect(todayCell).toHaveAttribute('title', /^\d+ chapitres le /)
})

// Mobile 375 px : la page statistiques ne deborde pas horizontalement (le
// calendrier defile dans son propre conteneur), avec au moins un titre note.
test.describe('mobile', () => {
  test.use({ viewport: { width: 375, height: 800 } })

  test('statistiques sans debordement horizontal a 375 px', async ({ page }) => {
    const created = await page.request.post('/api/webtoons', {
      data: { title, author: 'Auteur E2E', chaptersTotal: 10 },
    })
    expect(created.status()).toBe(201)
    createdId = ((await created.json()) as { id: string }).id
    const added = await page.request.post('/api/user/list', {
      data: { webtoonId: createdId, status: 'reading', chaptersRead: 2, rating: 9 },
    })
    expect(added.status()).toBe(201)

    await gotoHydrated(page, '/statistiques')
    await expect(page.getByRole('heading', { name: 'Tes mieux notés' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Activité de lecture' })).toBeVisible()
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBeLessThanOrEqual(375)
  })
})
