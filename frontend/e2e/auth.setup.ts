import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { expect, test as setup } from '@playwright/test'
import { newAccount, registerThroughUi } from './helpers'
import { STORAGE_STATE } from '../playwright.config'

/*
| Projet "setup" de Playwright (roadmap etape 24) : un compte neuf par
| execution, inscrit par le vrai parcours d'invitation. Son cookie de
| session est enregistre dans STORAGE_STATE, que tous les autres tests
| reutilisent (projet "chromium"). Le fichier est ignore par git.
*/
setup('compte E2E connecte', async ({ page }) => {
  const account = newAccount()
  await registerThroughUi(page, account)
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText(account.username)).toBeVisible()

  mkdirSync(dirname(STORAGE_STATE), { recursive: true })
  await page.context().storageState({ path: STORAGE_STATE })
})
