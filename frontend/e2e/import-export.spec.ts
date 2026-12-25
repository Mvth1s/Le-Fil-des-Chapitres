import { expect, test, type Page } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated } from './helpers'

// Import / export (roadmap etape 20) : deux titres suivis (progression,
// historique, tag), export JSON, suppression definitive des deux webtoons,
// puis import du fichier depuis la page "Mes donnees" (apercu, puis
// application) : liste, tags et progression reviennent.
const stamp = String(Date.now())
const titles = [`E2E export ${stamp}`, `E2E export bis ${stamp}`]
const tagName = `E2E export tag ${stamp}`

interface ExportDocument {
  version: number
  entries: Array<{ webtoon: { title: string }; tags: string[] }>
  tags: Array<{ name: string; color: string }>
}

interface ListEntry {
  id: string
  status: string
  chaptersRead: number
  rating: number | null
  webtoon: { id: string; title: string }
  tags: Array<{ name: string }>
}

async function listEntries(page: Page) {
  const response = await page.request.get('/api/user/list')
  expect(response.status()).toBe(200)
  const entries = (await response.json()) as ListEntry[]
  return entries.filter((entry) => titles.includes(entry.webtoon.title))
}

// Nettoyage : webtoons de ce test (crees ou reimportes) et son tag.
test.afterEach(async ({ page }) => {
  for (const title of titles) {
    const response = await page.request.get('/api/catalogue', { params: { q: title } })
    const { data } = (await response.json()) as { data: { id: string; title: string }[] }
    for (const webtoon of data.filter((item) => item.title === title)) {
      await deleteWebtoonForever(page, webtoon.id)
    }
  }
  const tags = (await (await page.request.get('/api/user/tags')).json()) as Array<{
    id: string
    name: string
  }>
  for (const tag of tags.filter((item) => item.name === tagName)) {
    await page.request.delete(`/api/user/tags/${tag.id}`)
  }
})

test('exporter, supprimer definitivement, reimporter : la liste revient', async ({ page }) => {
  // 1. Mise en place par l'API : tag, deux entrees avec progression et historique.
  const tag = await page.request.post('/api/user/tags', { data: { name: tagName, color: 'rose' } })
  expect(tag.status()).toBe(201)
  const tagId = ((await tag.json()) as { id: string }).id
  const ids: string[] = []
  for (const [i, title] of titles.entries()) {
    const created = await page.request.post('/api/webtoons', {
      data: { title, author: 'Auteur E2E', chaptersTotal: 30 },
    })
    expect(created.status()).toBe(201)
    const webtoonId = ((await created.json()) as { id: string }).id
    ids.push(webtoonId)
    const added = await page.request.post('/api/user/list', {
      data: { webtoonId, status: 'reading', chaptersRead: 4, rating: 7, tagIds: [tagId] },
    })
    expect(added.status()).toBe(201)
    const entryId = ((await added.json()) as { id: string }).id
    const progressed = await page.request.patch(`/api/user/list/${entryId}/progress`, {
      data: { chaptersRead: 10 + i },
    })
    expect(progressed.status()).toBe(200)
  }

  // 2. Export JSON (en-tete de telechargement relaye par le proxy), reduit
  //    aux donnees de ce test pour ne pas toucher au reste de la base.
  const exported = await page.request.get('/api/user/export')
  expect(exported.status()).toBe(200)
  expect(exported.headers()['content-disposition']).toMatch(
    /^attachment; filename="le-fil-des-chapitres-\d{4}-\d{2}-\d{2}\.json"$/
  )
  const document = (await exported.json()) as ExportDocument
  expect(document.version).toBe(1)
  const file = {
    ...document,
    entries: document.entries.filter((entry) => titles.includes(entry.webtoon.title)),
    tags: document.tags.filter((item) => item.name === tagName),
  }
  expect(file.entries).toHaveLength(2)
  expect(file.entries[0]?.tags).toEqual([tagName])

  // Le CSV passe lui aussi par le proxy, avec son BOM UTF-8.
  const csv = await page.request.get('/api/user/export?format=csv')
  expect(csv.headers()['content-disposition']).toMatch(/\.csv"$/)
  expect((await csv.body()).subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]))

  // 3. Suppression definitive : entrees et historique partent en cascade.
  for (const id of ids) await deleteWebtoonForever(page, id)
  expect(await listEntries(page)).toHaveLength(0)

  // 4. Import depuis la page "Mes donnees", atteinte par la liste.
  await gotoHydrated(page, '/liste')
  await page.getByRole('link', { name: 'Mes données' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Mes données' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Exporter en JSON' })).toHaveAttribute(
    'href',
    '/api/user/export?format=json'
  )
  await page.getByLabel("Fichier d'export").setInputFiles({
    name: 'sauvegarde.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  })
  const report = page.locator('.import-report')
  await expect(report).toContainText("Aperçu de l'import de sauvegarde.json")
  await expect(report).toContainText('2 titres ajoutés, 0 titre mis à jour, 0 titre inchangé')
  // Rien n'est ecrit tant que l'import n'est pas applique.
  expect(await listEntries(page)).toHaveLength(0)

  await page.getByRole('button', { name: "Appliquer l'import" }).click()
  await expect(report.getByRole('heading', { name: 'Import terminé' })).toBeVisible()
  await expect(page.locator('.app-toast', { hasText: 'Import terminé.' })).toBeVisible()

  // 5. Liste, tags, progression et historique sont revenus.
  const entries = await listEntries(page)
  expect(entries).toHaveLength(2)
  for (const [i, title] of titles.entries()) {
    const entry = entries.find((item) => item.webtoon.title === title)!
    expect(entry.chaptersRead).toBe(10 + i)
    expect(entry.status).toBe('reading')
    expect(entry.rating).toBe(7)
    expect(entry.tags.map((item) => item.name)).toEqual([tagName])
    const history = await page.request.get(`/api/user/list/${entry.id}/history`)
    const logs = ((await history.json()) as { data: Array<Record<string, number>> }).data
    expect(logs.map((log) => [log.chaptersBefore, log.chaptersAfter])).toEqual([
      [4, 10 + i],
      [0, 4],
    ])
  }
  await page.getByRole('link', { name: 'Voir ma liste' }).click()
  await expect(page).toHaveURL(/\/liste$/)
  for (const title of titles) await expect(page.getByText(title)).toBeVisible()

  // 6. Un second import du meme fichier ne change rien.
  await gotoHydrated(page, '/liste/donnees')
  await page.getByLabel("Fichier d'export").setInputFiles({
    name: 'sauvegarde.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  })
  await expect(report).toContainText('0 titre ajouté, 0 titre mis à jour, 2 titres inchangés')
})
