import { expect, test } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated } from './helpers'

// Corbeille (roadmap etape 19) : supprimer un webtoon de la liste de
// lecture, le restaurer depuis la corbeille avec sa progression et sa note
// intactes, puis le supprimer definitivement.
const title = `E2E corbeille ${String(Date.now())}`
let createdId: string | null = null

// Filet de securite : suppression definitive si le test s'arrete avant.
test.afterEach(async ({ page }) => {
  if (createdId) await deleteWebtoonForever(page, createdId)
  createdId = null
})

test('supprimer, restaurer a l identique, puis supprimer definitivement', async ({ page }) => {
  // Mise en place par l'API : 7 chapitres lus sur 20, note 8.
  const created = await page.request.post('/api/webtoons', {
    data: { title, author: 'Auteur E2E', chaptersTotal: 20 },
  })
  expect(created.status()).toBe(201)
  const webtoonId = ((await created.json()) as { id: string }).id
  createdId = webtoonId
  const added = await page.request.post('/api/user/list', {
    data: { webtoonId, status: 'reading', chaptersRead: 7, rating: 8 },
  })
  expect(added.status()).toBe(201)

  // 1. Suppression depuis la fiche : toast "Deplace dans la corbeille."
  await gotoHydrated(page, `/catalogue/${webtoonId}`)
  await expect(page.locator('.my-list')).toContainText('Ch. 7 / 20')
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click()
  const confirm = page.getByRole('dialog', { name: 'Supprimer ce webtoon ?' })
  await expect(confirm).toContainText('corbeille')
  await confirm.getByRole('button', { name: 'Supprimer' }).click()
  await expect(page).toHaveURL(/\/catalogue$/)
  await expect(page.locator('.app-toast', { hasText: 'Déplacé dans la corbeille.' })).toBeVisible()

  // 2. Le titre a disparu du catalogue et de la liste de lecture.
  await gotoHydrated(page, `/catalogue?q=${encodeURIComponent(title)}`)
  await expect(page.locator('.wt-card', { hasText: title })).toHaveCount(0)
  await gotoHydrated(page, '/liste')
  await expect(page.getByText(title)).toHaveCount(0)

  // 3. Restauration depuis la corbeille (lien depuis le catalogue).
  await gotoHydrated(page, '/catalogue')
  await page.getByRole('link', { name: 'Corbeille' }).click()
  await expect(page).toHaveURL(/\/catalogue\/corbeille$/)
  const row = page.locator('.trash-row', { hasText: title })
  await expect(row).toContainText('Suppression définitive le')
  await row.getByRole('button', { name: `Restaurer ${title}` }).click()
  await expect(page.locator('.app-toast', { hasText: `${title} a été restauré.` })).toBeVisible()
  await expect(row).toHaveCount(0)

  // 4. Progression et note revenues a l'identique.
  await gotoHydrated(page, `/catalogue/${webtoonId}`)
  const myList = page.locator('.my-list')
  await expect(myList).toContainText('Ch. 7 / 20')
  await expect(myList.getByLabel(/^Note/)).toHaveValue('8')

  // 5. Nouvelle suppression, puis suppression definitive depuis la corbeille.
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Supprimer ce webtoon ?' })
    .getByRole('button', { name: 'Supprimer' })
    .click()
  await expect(page).toHaveURL(/\/catalogue$/)
  await gotoHydrated(page, '/catalogue/corbeille')
  await page
    .locator('.trash-row', { hasText: title })
    .getByRole('button', { name: `Supprimer définitivement ${title}` })
    .click()
  await page
    .getByRole('dialog', { name: 'Supprimer définitivement ?' })
    .getByRole('button', { name: 'Supprimer définitivement' })
    .click()
  await expect(page.locator('.trash-row', { hasText: title })).toHaveCount(0)

  // Plus rien en base : la fiche et la restauration repondent 404.
  expect((await page.request.get(`/api/webtoons/${webtoonId}`)).status()).toBe(404)
  expect((await page.request.post(`/api/webtoons/${webtoonId}/restore`)).status()).toBe(404)
  createdId = null
})
