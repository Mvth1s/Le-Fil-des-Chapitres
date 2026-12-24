import { expect, test } from '@playwright/test'
import { gotoHydrated, deleteWebtoonForever } from './helpers'

// Etape 14 : chaque progression apparait dans l'historique de la fiche,
// baisse (correction) comprise, et "+1 chapitre" met la frise a jour.
const title = `E2E historique ${String(Date.now())}`
let createdId: string | null = null

test.afterEach(async ({ page }) => {
  if (createdId) await deleteWebtoonForever(page, createdId)
  createdId = null
})

test('historique de lecture sur la fiche webtoon', async ({ page }) => {
  // Mise en place par l'API : POST a 2 chapitres (ligne 0 -> 2), puis une
  // baisse 2 -> 1 par PATCH.
  const created = await page.request.post('/api/webtoons', {
    data: { title, author: 'Auteur E2E', chaptersTotal: 10 },
  })
  expect(created.status()).toBe(201)
  createdId = ((await created.json()) as { id: string }).id
  const added = await page.request.post('/api/user/list', {
    data: { webtoonId: createdId, status: 'reading', chaptersRead: 2 },
  })
  expect(added.status()).toBe(201)
  const entryId = ((await added.json()) as { id: string }).id
  const lowered = await page.request.patch(`/api/user/list/${entryId}/progress`, {
    data: { chaptersRead: 1 },
  })
  expect(lowered.status()).toBe(200)

  await gotoHydrated(page, `/catalogue/${createdId}`)
  const history = page.getByRole('region', { name: 'Historique de lecture' })
  const items = history.getByRole('listitem')
  await expect(items).toHaveCount(2)
  // Texte visible + texte lecteur d'ecran : "Ch. 2 →à 1".
  await expect(items.nth(0)).toContainText(/Ch\. 2\s*→\s*à\s*1/)
  await expect(items.nth(1)).toContainText(/Ch\. 0\s*→\s*à\s*2/)

  // +1 chapitre sur la fiche : nouvelle ligne en tete de frise.
  await page.getByRole('button', { name: '+1 chapitre' }).click()
  await expect(items).toHaveCount(3)
  await expect(items.nth(0)).toContainText(/Ch\. 1\s*→\s*à\s*2/)
  await expect(items.nth(0)).toHaveText(/\d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}/)
})
