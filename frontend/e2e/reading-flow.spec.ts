import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated, deleteWebtoonForever } from './helpers'

// Titre unique par execution : la contrainte UNIQUE sur webtoons.title
// interdit les doublons et la base locale peut contenir d'anciens essais.
const title = `E2E ${String(Date.now())}`
let createdId: string | null = null

// Nettoyage par l'API (le contexte porte deja les cookies de session) :
// le test met le webtoon en corbeille depuis la fiche, la suppression
// definitive est faite ici (corbeille, roadmap etape 19), y compris si le
// test echoue avant.
test.afterEach(async ({ page }) => {
  if (createdId) await deleteWebtoonForever(page, createdId)
  createdId = null
})

// Lit la tuile "Termines" de la page statistiques. Comparer avant / apres
// suppose que personne d'autre n'utilise la meme base pendant le test.
// Depuis l'etape 24, chaque execution utilise un compte neuf (auth.setup.ts) :
// sa liste peut etre vide, la page affiche alors son etat vide (0 termine).
async function completedCount(page: Page): Promise<number> {
  await gotoHydrated(page, '/statistiques')
  const value = page.locator('.stat', { hasText: 'Terminés' }).locator('dd')
  const empty = page.locator('.empty')
  await expect(value.or(empty)).toBeVisible()
  if (await empty.isVisible()) return 0
  return Number((await value.innerText()).replace(/\D/g, ''))
}

test('chemin complet : catalogue, liste, progression, statistiques', async ({ page }) => {
  const completedBefore = await completedCount(page)

  // 1. Creation dans le catalogue, serie terminee de 2 chapitres (seule une
  // serie terminee passe en "Termine" au dernier chapitre, etape 17).
  await gotoHydrated(page, '/catalogue/new')
  await page.getByRole('textbox', { name: 'Titre', exact: true }).fill(title)
  await page.getByLabel('Auteur').fill('Auteur E2E')
  await page.getByLabel('Nombre de chapitres').fill('2')
  await page.getByLabel('Statut de publication').selectOption({ label: 'Terminée' })
  await page.getByRole('button', { name: 'Ajouter au catalogue' }).click()

  // Redirection vers la fiche du webtoon cree.
  await expect(page).toHaveURL(/\/catalogue\/[0-9a-f-]{36}$/)
  createdId = page.url().split('/').pop() ?? null
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()

  // 2. Ajout a la liste avec le statut "En cours".
  await page.getByLabel('Statut de lecture').selectOption({ label: 'En cours' })
  await page.getByRole('button', { name: 'Ajouter à ma liste' }).click()
  const summary = page.locator('.my-list__summary')
  await expect(summary).toContainText('Ch. 0 / 2')

  // 3. Deux +1 : le second fait passer automatiquement en "Termine".
  const plusOne = page.getByRole('button', { name: '+1 chapitre' })
  await plusOne.click()
  await expect(summary).toContainText('Ch. 1 / 2')
  await plusOne.click()
  await expect(summary).toContainText('Ch. 2 / 2')
  await expect(summary).toContainText('Terminé')
  await expect(plusOne).toBeHidden()

  // 4. Les statistiques comptent un titre termine de plus.
  expect(await completedCount(page)).toBe(completedBefore + 1)

  // 5. Suppression depuis la fiche : mise en corbeille (etape 19), le titre
  // disparait du catalogue. La suppression definitive est faite par afterEach.
  await gotoHydrated(page, `/catalogue?q=${encodeURIComponent(title)}`)
  await page.getByRole('link', { name: new RegExp(title) }).first().click()
  await page.getByRole('button', { name: 'Supprimer' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click()
  await expect(page).toHaveURL(/\/catalogue$/)
  await expect(page.getByText(title)).toHaveCount(0)
})
