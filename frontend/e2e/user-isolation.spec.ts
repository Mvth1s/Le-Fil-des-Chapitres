import { expect, test } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated, newAccount, registerThroughUi } from './helpers'

/*
| Isolation des donnees et droits sur le catalogue (roadmap etape 25).
|
| Le compte principal (storageState, admin depuis auth.setup.ts) a un
| webtoon dans sa liste. Un second compte, invite par le vrai parcours
| (donc 'user'), ouvert dans un contexte de navigateur separe, ne voit rien
| de cette liste, ni les boutons reserves, ni la corbeille ; l'API lui
| repond 404 sur l'entree d'autrui et 403 sur les ecritures reservees.
*/
const title = `E2E isolation ${String(Date.now())}`
let createdId: string | null = null

test.afterEach(async ({ page }) => {
  if (createdId) await deleteWebtoonForever(page, createdId)
  createdId = null
})

test('un second compte ne voit ni la liste du premier, ni les actions reservees', async ({
  page,
  browser,
}) => {
  // 1. Compte principal (admin) : un webtoon dans sa liste, 7 chapitres lus.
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
  const entryId = ((await added.json()) as { id: string }).id

  // 2. Second compte, dans un contexte sans session (cookies vides).
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const other = await context.newPage()
  try {
    const account = newAccount('e2e-iso')
    await registerThroughUi(other, account)
    await expect(other).toHaveURL(/\/$/)

    // Sa liste est vide, par l'API comme par la page.
    const list = await other.request.get('/api/user/list')
    expect(list.status()).toBe(200)
    expect(await list.json()).toEqual([])
    await gotoHydrated(other, '/liste')
    await expect(other.getByText(title)).toHaveCount(0)

    // Le catalogue est partage : la fiche est visible, sans la progression
    // du premier compte ni les boutons reserves.
    await gotoHydrated(other, `/catalogue/${webtoonId}`)
    await expect(other.getByRole('heading', { name: title })).toBeVisible()
    await expect(other.locator('.my-list')).not.toContainText('Ch. 7')
    await expect(other.getByRole('button', { name: 'Ajouter à ma liste' })).toBeVisible()
    await expect(other.getByRole('link', { name: 'Modifier' })).toHaveCount(0)
    await expect(other.getByRole('button', { name: 'Supprimer', exact: true })).toHaveCount(0)

    // Pas de lien vers la corbeille, et l'acces direct renvoie ailleurs.
    await gotoHydrated(other, '/catalogue')
    await expect(other.getByRole('link', { name: 'Corbeille' })).toHaveCount(0)
    await gotoHydrated(other, '/catalogue/corbeille')
    await expect(other).toHaveURL(/\/catalogue$/)
    await gotoHydrated(other, `/catalogue/${webtoonId}/edit`)
    await expect(other).toHaveURL(new RegExp(`/catalogue/${webtoonId}$`))

    // API : 404 sur l'entree d'autrui, 403 sur les ecritures reservees.
    expect((await other.request.get(`/api/user/list/${entryId}/history`)).status()).toBe(404)
    expect(
      (
        await other.request.patch(`/api/user/list/${entryId}/progress`, {
          data: { chaptersRead: 1 },
        })
      ).status()
    ).toBe(404)
    expect(
      (
        await other.request.put(`/api/webtoons/${webtoonId}`, {
          data: { title: `${title} pirate`, author: 'Autre' },
        })
      ).status()
    ).toBe(403)
    expect((await other.request.delete(`/api/webtoons/${webtoonId}`)).status()).toBe(403)
    expect((await other.request.get('/api/trash')).status()).toBe(403)
  } finally {
    await context.close()
  }

  // 3. Rien n'a bouge chez le premier compte.
  await gotoHydrated(page, `/catalogue/${webtoonId}`)
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await expect(page.locator('.my-list')).toContainText('Ch. 7 / 20')
  await expect(page.getByRole('button', { name: 'Supprimer', exact: true })).toBeVisible()
})
