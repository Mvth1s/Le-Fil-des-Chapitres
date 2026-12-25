import { expect, test } from '@playwright/test'
import { gotoHydrated, deleteWebtoonForever } from './helpers'

// Roadmap etape 16 : titre alternatif retrouve par la recherche du
// catalogue, et alerte "existe peut-etre deja" sur un titre existant.
// Suffixe unique par execution (contrainte UNIQUE et anti-doublon).
const suffix = String(Date.now())
const title = `E2E Titres ${suffix}`
const alternativeTitle = `Élégie Coréenne ${suffix}`
let createdId: string | null = null

test.afterEach(async ({ page }) => {
  if (createdId) await deleteWebtoonForever(page, createdId)
  createdId = null
})

test('titre alternatif : creation, recherche sans accents, alerte de doublon', async ({
  page,
}) => {
  // 1. Creation par le formulaire, avec un titre alternatif coreen.
  await gotoHydrated(page, '/catalogue/new?manuel=1')
  await page.getByRole('textbox', { name: 'Titre', exact: true }).fill(title)
  await page.getByLabel('Auteur').fill('Auteur E2E')
  await page.getByRole('button', { name: 'Ajouter un titre alternatif' }).click()
  const alternativeField = page.getByRole('textbox', { name: 'Titre alternatif 1', exact: true })
  await expect(alternativeField).toBeFocused()
  await alternativeField.fill(alternativeTitle)
  await page.getByLabel('Langue du titre 1').selectOption({ label: 'Coréen' })
  await page.getByRole('button', { name: 'Ajouter au catalogue' }).click()

  await expect(page).toHaveURL(/\/catalogue\/[0-9a-f-]{36}$/)
  createdId = page.url().split('/').pop() ?? null
  await expect(page.getByRole('heading', { level: 2, name: 'Autres titres' })).toBeVisible()
  await expect(page.getByText(alternativeTitle)).toBeVisible()

  // 2. Recherche du titre alternatif, sans accents ni majuscules.
  await gotoHydrated(page, '/catalogue')
  await page.getByLabel('Rechercher par titre, titre alternatif, auteur ou artiste').fill(`elegie coreenne ${suffix}`)
  await expect(page.locator('.wt-card', { hasText: title })).toBeVisible()
  await expect(page.locator('.wt-card')).toHaveCount(1)

  // 3. Saisie du titre existant avec une autre casse : alerte non bloquante
  // avec un lien vers la fiche existante.
  await gotoHydrated(page, '/catalogue/new?manuel=1')
  await page.getByRole('textbox', { name: 'Titre', exact: true }).fill(title.toUpperCase())
  const alert = page.getByRole('status').filter({ hasText: 'Ce webtoon existe peut-être déjà' })
  await expect(alert).toBeVisible()
  await expect(alert.getByRole('link', { name: title })).toHaveAttribute(
    'href',
    `/catalogue/${createdId ?? ''}`
  )

  // Meme alerte pour le titre alternatif saisi sans accents.
  await page.getByRole('textbox', { name: 'Titre', exact: true }).fill(`ELEGIE COREENNE ${suffix}`)
  await expect(alert).toContainText(`aussi appelé ${alternativeTitle}`)
})
