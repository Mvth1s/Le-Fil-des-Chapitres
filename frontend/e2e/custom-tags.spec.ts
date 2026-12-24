import { expect, test } from '@playwright/test'
import { gotoHydrated, deleteWebtoonForever } from './helpers'

// Etape 18 : creer un tag, l'assigner a une entree, filtrer la liste par ce
// tag, puis supprimer le tag : l'entree reste dans la liste, sans le tag.
const stamp = String(Date.now())
const title = `E2E tags ${stamp}`
const otherTitle = `E2E tags autre ${stamp}`
const tagName = `E2E tag ${stamp}`
const webtoonIds: string[] = []

test.afterEach(async ({ page }) => {
  // La suppression definitive du webtoon retire aussi l'entree de liste (cascade).
  for (const id of webtoonIds.splice(0)) await deleteWebtoonForever(page, id)
  const tags = (await (await page.request.get('/api/user/tags')).json()) as Array<{
    id: string
    name: string
  }>
  for (const tag of tags.filter((item) => item.name === tagName)) {
    await page.request.delete(`/api/user/tags/${tag.id}`)
  }
})

async function addToList(page: import('@playwright/test').Page, webtoonTitle: string) {
  const created = await page.request.post('/api/webtoons', {
    data: { title: webtoonTitle, author: 'Auteur E2E', chaptersTotal: 10 },
  })
  expect(created.status()).toBe(201)
  const id = ((await created.json()) as { id: string }).id
  webtoonIds.push(id)
  const added = await page.request.post('/api/user/list', {
    data: { webtoonId: id, status: 'reading', chaptersRead: 1 },
  })
  expect(added.status()).toBe(201)
}

test('tags personnels : creation, assignation, filtre, suppression', async ({ page }) => {
  await addToList(page, title)
  await addToList(page, otherTitle)

  // 1. Creation depuis la page des tags, atteinte par la liste.
  await gotoHydrated(page, '/liste')
  await page.getByRole('link', { name: 'Gérer mes tags' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Mes tags' })).toBeVisible()
  await page.getByRole('button', { name: 'Nouveau tag' }).click()
  const form = page.getByRole('dialog', { name: 'Nouveau tag' })
  await form.getByLabel('Nom du tag').fill(tagName)
  await form.getByRole('radio', { name: 'Rose poudré' }).check()
  await form.getByRole('button', { name: 'Créer le tag' }).click()
  await expect(form).toBeHidden()
  const row = page.getByRole('listitem').filter({ hasText: tagName })
  await expect(row).toContainText('Aucun titre')

  // 2. Assignation dans la modale d'edition de l'entree.
  await gotoHydrated(page, '/liste')
  await page.getByRole('button', { name: `Modifier ma lecture, ${title}` }).click()
  const edit = page.getByRole('dialog', { name: 'Modifier ma lecture' })
  await edit.getByRole('checkbox', { name: tagName }).check()
  await edit.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(edit).toBeHidden()
  const card = page.locator('.wt-card').filter({ hasText: title }).first()
  await expect(card.getByRole('list', { name: 'Tags' })).toContainText(tagName)

  // 3. Filtre par tag, combine a la recherche et a l'onglet.
  await page.getByLabel('Tag', { exact: true }).selectOption({ label: tagName })
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: otherTitle, exact: true })).toHaveCount(0)
  await expect(page.locator('.toolbar__count')).toHaveText('1 titre')
  await page.getByRole('button', { name: /^En cours/ }).click()
  await expect(page.locator('.toolbar__count')).toHaveText('1 titre')

  // 4. Suppression du tag avec confirmation : l'entree reste, sans le tag.
  await gotoHydrated(page, '/liste/tags')
  await expect(row).toContainText('1 titre')
  await page.getByRole('button', { name: `Supprimer le tag ${tagName}` }).click()
  const confirm = page.getByRole('dialog', { name: 'Supprimer ce tag ?' })
  await confirm.getByRole('button', { name: 'Supprimer' }).click()
  await expect(confirm).toBeHidden()
  await expect(row).toHaveCount(0)

  await gotoHydrated(page, '/liste')
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible()
  await expect(page.locator('.wt-card').filter({ hasText: title }).first()).not.toContainText(
    tagName
  )
})
