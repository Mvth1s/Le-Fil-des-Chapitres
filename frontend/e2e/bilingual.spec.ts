import { expect, test } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated } from './helpers'

let createdId: string | null = null
test.afterEach(async ({ page }) => {
  if (createdId) await deleteWebtoonForever(page, createdId)
  createdId = null
})

test('resume dans les deux langues, puis changement de domaine d un site', async ({ page }) => {
  const id = String(Date.now())
  const host = `lecture-${id}.example.com`
  const created = await page.request.post('/api/webtoons', {
    data: {
      title: `E2E langues ${id}`,
      author: 'Auteur E2E',
      descriptionFr: 'Une histoire en français.',
      descriptionEn: 'A story in English.',
      links: [{ url: `https://${host}/manga/1`, language: 'fr' }],
    },
  })
  expect(created.status()).toBe(201)
  createdId = ((await created.json()) as { id: string }).id

  await gotoHydrated(page, `/catalogue/${createdId}`)
  await expect(page.getByText('Une histoire en français.')).toBeVisible()
  await page.getByRole('button', { name: 'Anglais' }).click()
  await expect(page.getByText('A story in English.')).toBeVisible()

  await gotoHydrated(page, '/catalogue')
  await page.getByRole('link', { name: 'Sites de lecture' }).click()
  await page.getByRole('button', { name: `Changer le domaine de ${host}` }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(`https://nouveau-${host}/`)
  await dialog.getByRole('button', { name: 'Mettre à jour' }).click()
  await expect(page.getByText('1 lien mis à jour.')).toBeVisible()
  await gotoHydrated(page, `/catalogue/${createdId}`)
  await expect(page.getByRole('link', { name: `nouveau-${host}` })).toHaveAttribute(
    'href',
    `https://nouveau-${host}/manga/1`
  )
})
