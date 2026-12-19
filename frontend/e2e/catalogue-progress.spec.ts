import { expect, test } from '@playwright/test'
import { gotoHydrated, deleteWebtoonForever } from './helpers'

// Issue #76 : +1 chapitre directement depuis le catalogue, sur un titre
// "a lire", en vue grille puis en vue liste.
const title = `E2E catalogue ${String(Date.now())}`
let createdId: string | null = null

test.afterEach(async ({ page }) => {
  if (createdId) await deleteWebtoonForever(page, createdId)
  createdId = null
})

test('+1 depuis le catalogue, vue grille et vue liste', async ({ page }) => {
  // Mise en place par l'API (meme origine, Basic Auth du contexte) : seul le
  // catalogue est teste ici, pas les formulaires.
  const created = await page.request.post('/api/webtoons', {
    // Serie terminee : seule une serie terminee borne le +1 au total (etape 17).
    data: { title, author: 'Auteur E2E', chaptersTotal: 3, publicationStatus: 'finished' },
  })
  expect(created.status()).toBe(201)
  createdId = ((await created.json()) as { id: string }).id
  const added = await page.request.post('/api/user/list', {
    data: { webtoonId: createdId, status: 'plan_to_read' },
  })
  expect(added.status()).toBe(201)

  const plusOne = page.getByRole('button', { name: `+1 chapitre, ${title}` })

  // Vue grille : progression puis +1.
  await gotoHydrated(page, `/catalogue?q=${encodeURIComponent(title)}`)
  const card = page.locator('.wt-card', { hasText: title })
  await expect(card).toContainText('Ch. 0 / 3')
  await plusOne.click()
  await expect(card).toContainText('Ch. 1 / 3')

  // Vue liste : meme bouton, progression "X / Y".
  await gotoHydrated(page, `/catalogue?q=${encodeURIComponent(title)}&vue=liste`)
  const row = page.locator('tbody tr', { hasText: title })
  await expect(row.locator('.table__chapters')).toContainText('1 / 3')
  await plusOne.click()
  await expect(row.locator('.table__chapters')).toContainText('2 / 3')
  await plusOne.click()
  await expect(row.locator('.table__chapters')).toContainText('3 / 3')

  // Total atteint : le bouton disparait.
  await expect(plusOne).toBeHidden()
})
