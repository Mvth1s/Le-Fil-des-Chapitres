import { expect, test } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated } from './helpers'

// Apercu de la recherche du header : fiche, progression, +1 et ajout.
const TITLE = `Zz apercu ${String(Date.now())}`
let id = ''

test.beforeAll(async ({ request }) => {
  const created = await request.post('/api/webtoons', {
    data: { title: TITLE, author: 'Auteur E2E', chaptersTotal: 50 },
  })
  id = ((await created.json()) as { id: string }).id
  await request.post('/api/user/list', {
    data: { webtoonId: id, status: 'reading', chaptersRead: 12 },
  })
})
test.afterAll(async ({ request }) => {
  await deleteWebtoonForever({ request }, id)
})

test('ordinateur : +1 depuis l apercu, clavier jusqu a la fiche', async ({ page }) => {
  await gotoHydrated(page, '/liste')
  const search = page.getByRole('search', { name: 'Recherche du site' }).getByRole('searchbox')
  const results = page.getByRole('list', { name: 'Titres proposés' })
  await search.fill(TITLE)
  await expect(results).toContainText('Ch. 12 / 50')
  await results.getByRole('button', { name: `+1 chapitre, ${TITLE}` }).click()
  await expect(results).toContainText('Ch. 13 / 50')
  // La liste, dessous, suit sans rechargement.
  await expect(page.getByRole('main').locator('.wt-card', { hasText: TITLE })).toContainText('Ch. 13 / 50')

  await page.keyboard.press('Escape')
  await expect(results).toBeHidden()
  await search.fill(TITLE.slice(0, -1))
  await expect(results).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/catalogue/${id}$`))
  await expect(results).toBeHidden()
})

test('telephone : apercu dans le menu, sans debordement', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await gotoHydrated(page, '/catalogue')
  await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
  await page.getByRole('search', { name: 'Recherche du site' }).getByRole('searchbox').fill(TITLE)
  await expect(page.getByRole('list', { name: 'Titres proposés' })).toContainText(TITLE)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow).toBe(0)
})

test('titre absent : la page d ajout s ouvre avec le titre', async ({ page }) => {
  await page.route('**/api/catalogue-lookup?**', (route) => route.fulfill({ json: [] }))
  await gotoHydrated(page, '/catalogue')
  await page
    .getByRole('search', { name: 'Recherche du site' })
    .getByRole('searchbox')
    .fill('qzxwvk introuvable')
  await page.getByRole('link', { name: 'Ajouter « qzxwvk introuvable » au catalogue' }).click()
  await expect(page.getByLabel('Titre à chercher')).toHaveValue('qzxwvk introuvable')
})
