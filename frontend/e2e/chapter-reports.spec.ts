import { expect, test } from '@playwright/test'
import { deleteWebtoonForever, gotoHydrated } from './helpers'

// Lecture en anglais, au-dela du total d'une serie terminee, puis
// confirmation par l'administrateur (le compte E2E).
test('lire plus loin que la fiche, puis confirmer', async ({ page }) => {
  const title = `Zz signalement ${String(Date.now())}`
  const created = await page.request.post('/api/webtoons', {
    data: {
      title,
      author: 'Auteur E2E',
      publicationStatus: 'finished',
      chaptersTotal: 50,
      latestChapterEn: 50,
    },
  })
  const { id } = (await created.json()) as { id: string }
  try {
    await page.request.post('/api/user/list', {
      data: { webtoonId: id, status: 'reading', chaptersRead: 10 },
    })
    await gotoHydrated(page, `/catalogue/${id}`)
    const mine = page.getByRole('region', { name: 'Ma liste' })
    await expect(mine).toContainText('Ch. 10 / 50, lu en FR')
    await mine.getByLabel('Langue de lecture').selectOption('Anglais')
    await mine.getByLabel(/^Chapitres lus/).fill('52')
    await mine.getByRole('button', { name: 'Enregistrer', exact: true }).click()
    await expect(mine).toContainText('Ch. 52 (50 parus), lu en EN')

    await gotoHydrated(page, '/a-verifier')
    const confirm = page.getByRole('button', { name: `Confirmer le chapitre 52 de ${title}` })
    await confirm.click()
    await expect(confirm).toHaveCount(0)

    await gotoHydrated(page, `/catalogue/${id}`)
    await expect(mine).toContainText('Ch. 52 / 52, lu en EN')
  } finally {
    await deleteWebtoonForever(page, id)
  }
})
