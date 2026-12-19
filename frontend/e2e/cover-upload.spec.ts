import { deflateSync, crc32 } from 'node:zlib'
import { expect, test } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated } from './helpers'

// Couverture envoyee (roadmap etape 21) : creation d'un webtoon avec un
// fichier, conversion en WebP par le backend, puis affichage sur la fiche a
// travers le proxy Nitro et la Basic Auth.
const title = `E2E couverture ${String(Date.now())}`
let createdId: string | null = null

test.afterEach(async ({ page }) => {
  // Suppression definitive : le fichier de couverture part avec le webtoon.
  if (createdId) await deleteWebtoonForever(page, createdId)
  createdId = null
})

/** PNG RGB width x height (degrade), genere sans dependance. */
function gradientPng(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, crc])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.writeUInt8(8, 8) // 8 bits par canal
  header.writeUInt8(2, 9) // RGB
  // Chaque ligne : octet de filtre (0) puis les pixels.
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) {
    const offset = y * (width * 3 + 1)
    for (let x = 0; x < width; x++) {
      rows[offset + 1 + x * 3] = Math.floor((x / width) * 255)
      rows[offset + 2 + x * 3] = Math.floor((y / height) * 255)
      rows[offset + 3 + x * 3] = 150
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

test('ajouter un webtoon avec un fichier de couverture, puis la voir sur la fiche', async ({
  page,
}) => {
  await gotoHydrated(page, '/catalogue/new')
  await page.getByLabel('Titre', { exact: true }).fill(title)
  await page.getByLabel('Auteur', { exact: true }).fill('Auteur E2E')

  // Choix "Fichier", puis selection d'une image generee (900 x 1200).
  await page.getByRole('radio', { name: 'Fichier' }).check()
  await page.getByLabel('Image de couverture').setInputFiles({
    name: 'couverture.png',
    mimeType: 'image/png',
    buffer: gradientPng(900, 1200),
  })
  // Apercu local avant envoi.
  await expect(page.locator('.webtoon-form__preview img')).toHaveAttribute('src', /^data:image\/png/)

  await page.getByRole('button', { name: 'Ajouter au catalogue' }).click()
  await expect(page).toHaveURL(/\/catalogue\/[0-9a-f-]{36}$/)
  createdId = page.url().split('/').pop() ?? null

  // Fiche : l'image servie par /api/covers/<uuid>.webp est chargee.
  const cover = page.locator('.detail__cover img')
  await expect(cover).toHaveAttribute('src', /^\/api\/covers\/[0-9a-f-]{36}\.webp$/)
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBe(600)

  // En-tetes relayes par le proxy : WebP, cache navigateur seul (private).
  const src = await cover.getAttribute('src')
  const response = await page.request.get(src!)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toBe('image/webp')
  expect(response.headers()['cache-control']).toBe('private, max-age=31536000, immutable')
  expect(response.headers()['x-content-type-options']).toBe('nosniff')

  // Modification : le formulaire s'ouvre en mode fichier, couverture visible.
  await gotoHydrated(page, `/catalogue/${createdId!}/edit`)
  await expect(page.getByRole('radio', { name: 'Fichier' })).toBeChecked()
  await expect(page.locator('.webtoon-form__preview img')).toHaveAttribute('src', src!)
})

test('un fichier texte renomme en .jpg est refuse avec un message clair', async ({ page }) => {
  const created = await page.request.post('/api/webtoons', {
    data: { title: `${title} faux`, author: 'Auteur E2E' },
  })
  expect(created.status()).toBe(201)
  createdId = ((await created.json()) as { id: string }).id

  await gotoHydrated(page, `/catalogue/${createdId}/edit`)
  await page.getByRole('radio', { name: 'Fichier' }).check()
  await page.getByLabel('Image de couverture').setInputFiles({
    name: 'faux.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('pas une image\n'.repeat(20)),
  })
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click()

  // La fiche est enregistree, la couverture refusee : on reste sur la page.
  await expect(
    page.getByRole('alert').filter({ hasText: "n'est pas une image valide" })
  ).toBeVisible()
  await expect(page).toHaveURL(/\/edit$/)
})
