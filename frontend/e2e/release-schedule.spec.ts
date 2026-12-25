import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated, deleteWebtoonForever } from './helpers'

/*
 * Rythme de parution (roadmap etape 17). Le badge "Nouveau chapitre
 * probable" exige une derniere progression anterieure a un jour de
 * parution : impossible a antidater par l'API, il est couvert par les tests
 * Japa (calcul) et Vitest (affichage). Ici : badge "Serie en pause" et
 * non-completion d'une serie en cours.
 */
const stamp = String(Date.now())
const createdIds: string[] = []

test.afterEach(async ({ page }) => {
  for (const id of createdIds.splice(0)) await deleteWebtoonForever(page, id)
})

async function createInList(
  page: Page,
  data: Record<string, unknown>,
  status = 'reading'
) {
  const created = await page.request.post('/api/webtoons', { data })
  expect(created.status()).toBe(201)
  const id = ((await created.json()) as { id: string }).id
  createdIds.push(id)
  const added = await page.request.post('/api/user/list', { data: { webtoonId: id, status } })
  expect(added.status()).toBe(201)
  return id
}

test('serie en pause : badge sur la liste et statut sur la fiche', async ({ page }) => {
  const title = `E2E pause ${stamp}`
  const id = await createInList(page, {
    title,
    author: 'Auteur E2E',
    publicationStatus: 'hiatus',
    releaseDay: 2,
    releaseFrequency: 'weekly',
  })

  await gotoHydrated(page, '/liste')
  const card = page.locator('.wt-card', { hasText: title })
  await expect(card.locator('.app-badge', { hasText: 'Série en pause' })).toBeVisible()
  await expect(card).not.toContainText('Nouveau chapitre probable')

  await gotoHydrated(page, `/catalogue/${id}`)
  const meta = page.locator('.detail__meta')
  await expect(meta).toContainText('En pause')
  await expect(meta).toContainText('Hebdomadaire, le mercredi')
})

test('serie en cours : a jour puis +1 au-dela des chapitres parus, reste En cours', async ({
  page,
}) => {
  const title = `E2E en cours ${stamp}`
  const id = await createInList(page, {
    title,
    author: 'Auteur E2E',
    chaptersTotal: 1,
    publicationStatus: 'ongoing',
  })

  await gotoHydrated(page, `/catalogue/${id}`)
  const summary = page.locator('.my-list__summary')
  await expect(summary).toContainText('Ch. 0 / 1')
  const plusOne = page.getByRole('button', { name: '+1 chapitre' })
  await plusOne.click()
  await expect(summary).toContainText('Ch. 1 / 1')
  await expect(summary).toContainText('En cours')
  await expect(summary).not.toContainText('Terminé')

  // Chapitre sorti avant la mise a jour du catalogue : le +1 reste propose
  // et depasse les chapitres parus connus, sans modifier le catalogue.
  await plusOne.click()
  await expect(summary).toContainText('Ch. 2 (1 parus)')
  await expect(summary).toContainText('En cours')
  const webtoon = await page.request.get(`/api/webtoons/${id}`)
  expect(((await webtoon.json()) as { chaptersTotal: number }).chaptersTotal).toBe(1)

  // A jour : la serie n'est pas annoncee sur l'accueil.
  await gotoHydrated(page, '/')
  const news = page.locator('section[aria-labelledby="new-title"]')
  await expect(news.getByRole('heading', { name: 'Nouveaux chapitres' })).toBeVisible()
  await expect(news).not.toContainText(title)
})
