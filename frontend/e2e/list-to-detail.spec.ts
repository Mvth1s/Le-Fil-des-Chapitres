import { expect, test } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated } from './helpers'

// Liste -> fiche -> modification sur place -> retour a la liste, avec ses
// filtres et sa position dans la page.
const stamp = String(Date.now())
const PREFIX = `E2E retour ${stamp}`
const LINK = 'https://www.webtoons.com/fr/lire'
const webtoonIds: string[] = []

test.afterEach(async ({ page }) => {
  for (const id of webtoonIds.splice(0)) await deleteWebtoonForever(page, id)
})

test('de la liste a la fiche et retour', async ({ page }) => {
  for (let index = 10; index < 26; index++) {
    const created = await page.request.post('/api/webtoons', {
      data: {
        title: `${PREFIX} ${String(index)}`,
        author: 'Auteur E2E',
        chaptersTotal: 90,
        latestChapterFr: index,
        links: [{ url: LINK, language: 'fr' }],
      },
    })
    expect(created.status()).toBe(201)
    const { id } = (await created.json()) as { id: string }
    webtoonIds.push(id)
    const added = await page.request.post('/api/user/list', {
      data: { webtoonId: id, status: 'reading', chaptersRead: 1 },
    })
    expect(added.status()).toBe(201)
  }

  await gotoHydrated(page, '/liste?statut=reading')
  await page.getByPlaceholder('Titre ou auteur...').fill(PREFIX)
  await page.getByLabel('Trier par').selectOption('unread')
  const cards = page.locator('.wt-card')
  await expect(cards).toHaveCount(16)
  await expect(cards.first()).toContainText(`${PREFIX} 25`)

  // Lien de lecture sur la carte, sans quitter la liste.
  const title = `${PREFIX} 12`
  const card = cards.filter({ hasText: title })
  await expect(card.getByRole('link', { name: `Lire ${title} sur webtoons.com` })).toHaveAttribute(
    'href',
    LINK
  )

  await card.scrollIntoViewIfNeeded()
  const position = await page.evaluate(() => window.scrollY)
  expect(position).toBeGreaterThan(200)
  await card.getByRole('link', { name: title, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()

  // Modification sur place.
  const myList = page.locator('.my-list')
  await myList.getByLabel('Statut').selectOption({ label: 'En pause' })
  await myList.getByLabel(/^Chapitres lus/).fill('7')
  await myList.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(myList.locator('.my-list__summary')).toContainText('Ch. 7')
  await expect(myList.locator('.my-list__summary')).toContainText('En pause')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Retour : onglet, recherche, tri et position retrouves ; la fiche passee
  // en pause a quitte l'onglet "En cours".
  await page.getByRole('link', { name: '← Retour à ma liste' }).click()
  await expect(page).toHaveURL(/\/liste\?statut=reading$/)
  await expect(cards).toHaveCount(15)
  await expect(page.getByPlaceholder('Titre ou auteur...')).toHaveValue(PREFIX)
  await expect(page.getByLabel('Trier par')).toHaveValue('unread')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
})
