import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { expect, test as setup } from '@playwright/test'
import { newAccount, registerThroughUi, setRole } from './helpers'
import { STORAGE_STATE } from '../playwright.config'

/*
| Projet "setup" de Playwright (roadmap etape 24) : un compte neuf par
| execution, inscrit par le vrai parcours d'invitation. Son cookie de
| session est enregistre dans STORAGE_STATE, que tous les autres tests
| reutilisent (projet "chromium"). Le fichier est ignore par git.
|
| Roadmap etape 25 : un compte invite est 'user'. Ce compte principal est
| promu admin par `node ace user:role` (il modifie, supprime et restaure des
| fiches, gere la corbeille et les couvertures). Le role est relu par le
| backend a chaque requete : la session deja ouverte en profite. Le test
| d'isolation (user-isolation.spec.ts) cree en plus un compte 'user'.
*/
setup('compte E2E connecte', async ({ page }) => {
  const account = newAccount()
  await registerThroughUi(page, account)
  await expect(page).toHaveURL(/\/$/)
  await expect(
    page.getByRole('button', { name: `Menu du compte de ${account.username}` })
  ).toBeVisible()
  setRole(account.username, 'admin')

  mkdirSync(dirname(STORAGE_STATE), { recursive: true })
  await page.context().storageState({ path: STORAGE_STATE })
})
