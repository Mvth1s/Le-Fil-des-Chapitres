import { expect, test } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated } from './helpers'

// 49 fiches : une de plus qu'une page. Creees et supprimees par l'API.
const id = String(Date.now())
const ids: string[] = []
test.afterEach(async ({ page }) => {
  for (const webtoonId of ids.splice(0)) await deleteWebtoonForever(page, webtoonId)
})

test('catalogue pagine : suivante, filtre, retour en arriere', async ({ page }) => {
  test.setTimeout(120_000)
  for (let n = 1; n <= 49; n++) {
    const response = await page.request.post('/api/webtoons', {
      data: { title: `E2E page ${id} ${String(n).padStart(2, '0')}`, author: `Auteur ${id}` },
    })
    expect(response.status()).toBe(201)
    ids.push(((await response.json()) as { id: string }).id)
  }
  const cards = page.locator('main .wt-card')

  await gotoHydrated(page, `/catalogue?auteur=${id}`)
  await expect(page.locator('.toolbar__count')).toHaveText('49 titres')
  await expect(cards).toHaveCount(48)
  await page.getByRole('link', { name: 'Suivante' }).click()
  await expect(page).toHaveURL(/page=2/)
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText(`${id} 49`)
  await expect(page.getByRole('heading', { name: 'Titres' })).toBeFocused()

  // Un nouveau critere ramene a la premiere page.
  await page.getByRole('searchbox', { name: /titre alternatif/ }).fill(`${id} 0`)
  await expect(page).not.toHaveURL(/page=2/)
  await expect(cards).toHaveCount(9)

  // Depuis une fiche, Precedent retrouve la recherche.
  await cards.first().getByRole('link').first().click()
  await expect(page).toHaveURL(/\/catalogue\/[0-9a-f-]{36}$/)
  // L'adresse change avant l'affichage : sans attendre la fiche, la saisie
  // suivante irait dans l'ancien catalogue, encore a l'ecran.
  await expect(page.getByRole('heading', { level: 1, name: `E2E page ${id}` })).toBeVisible()
  await page.goBack()
  await expect(cards).toHaveCount(9)

  // Sans resultat : la reinitialisation vide aussi l'adresse.
  await page.getByRole('searchbox', { name: /titre alternatif/ }).fill('introuvable-zzz')
  await expect(page.getByRole('heading', { name: 'Aucun résultat' })).toBeVisible()
  await page.getByRole('button', { name: 'Réinitialiser les filtres' }).click()
  await expect(page).toHaveURL(/\/catalogue$/)
  await expect(cards).not.toHaveCount(0)
})
