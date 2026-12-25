import { execFileSync, execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { expect, request, type APIRequestContext, type Page } from '@playwright/test'
import { STORAGE_STATE } from '../playwright.config'

/**
 * Navigue puis attend la fin de l'hydratation de Nuxt. Sans cette attente,
 * un clic peut partir sur le HTML rendu par le serveur avant que Vue ait
 * branche ses gestionnaires d'evenements : le clic est perdu et le test
 * echoue de facon aleatoire. Vue rattache l'application au conteneur racine
 * (propriete __vue_app__) a la fin du montage, hydratation comprise.
 */
export async function gotoHydrated(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => {
    const root = document.querySelector<Element & { __vue_app__?: unknown }>('#__nuxt')
    return !!root?.__vue_app__
  })
}

/**
 * Nettoyage d'un webtoon cree par un test (roadmap etape 19) : depuis la
 * corbeille, DELETE /api/webtoons/:id ne supprime plus rien, il met le
 * webtoon en corbeille. La suppression definitive (DELETE /api/trash/:id)
 * evite que la base locale se remplisse de webtoons en corbeille. Les deux
 * appels sont tolerants : le webtoon peut deja etre en corbeille ou absent
 * (404), selon l'endroit ou le test s'est arrete.
 */
export async function deleteWebtoonForever(page: Pick<Page, 'request'>, id: string) {
  await page.request.delete(`/api/webtoons/${id}`)
  await page.request.delete(`/api/trash/${id}`)
}

/**
 * Requetes API avec la session du compte E2E principal, admin (roadmap
 * etape 25) : nettoyage du catalogue depuis un test connecte avec un autre
 * compte (mise en corbeille et suppression definitive lui sont refusees).
 * A fermer par dispose() apres usage.
 */
export function adminRequest(): Promise<APIRequestContext> {
  return request.newContext({
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    storageState: STORAGE_STATE,
  })
}

/*
| Authentification (roadmap etape 24). Les comptes E2E sont crees par le
| vrai parcours : invitation par `node ace user:invite --json` dans le
| dossier backend (memes variables d'environnement que le backend lance par
| stack.sh ou par le job e2e de la CI), puis inscription par la page
| /inscription. Aucun endpoint de test n'existe dans l'API.
*/
const BACKEND_DIR =
  process.env.E2E_BACKEND_DIR ?? fileURLToPath(new URL('../../backend/', import.meta.url))

/**
 * Lance `node ace <args>` dans le dossier backend. E2E_ACE_COMMAND remplace
 * le debut de la commande (ex. avec docker compose :
 * "docker compose exec -T backend node ace").
 */
function runAce(args: string[]): string {
  const env = { ...process.env, NODE_ENV: process.env.NODE_ENV ?? 'development' }
  const custom = process.env.E2E_ACE_COMMAND
  return custom
    ? execSync(`${custom} ${args.join(' ')}`, { encoding: 'utf8' })
    : execFileSync('node', ['ace', ...args], { cwd: BACKEND_DIR, env, encoding: 'utf8' })
}

/**
 * Role d'un compte E2E (roadmap etape 25) par `node ace user:role` : le
 * compte principal du projet "setup" est promu admin pour les tests du
 * catalogue (modification, corbeille, couvertures). Le pseudo est genere
 * par newAccount() : lettres, chiffres et tirets seulement.
 */
export function setRole(username: string, role: 'admin' | 'user') {
  if (!/^[a-z0-9-]+$/.test(username)) throw new Error(`pseudo E2E inattendu : ${username}`)
  runAce(['user:role', username, role])
}

// E2E_INVITE_COMMAND : commande complete a la place (ex. avec docker compose :
// "docker compose exec -T backend node ace user:invite --json").
export function createInvitationToken(): string {
  const env = { ...process.env, NODE_ENV: process.env.NODE_ENV ?? 'development' }
  const custom = process.env.E2E_INVITE_COMMAND
  const output = custom
    ? execSync(custom, { encoding: 'utf8' })
    : execFileSync('node', ['ace', 'user:invite', '--json'], {
        cwd: BACKEND_DIR,
        env,
        encoding: 'utf8',
      })
  const line = output.split('\n').find((l) => l.trim().startsWith('{'))
  if (!line) throw new Error(`user:invite n'a pas renvoye de JSON :\n${output}`)
  return (JSON.parse(line) as { token: string }).token
}

export interface E2EAccount {
  username: string
  email: string
  password: string
}

export function newAccount(prefix = 'e2e'): E2EAccount {
  const id = `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`
  return {
    username: `${prefix}-${id}`,
    email: `${prefix}-${id}@example.com`,
    password: randomBytes(12).toString('base64url'),
  }
}

/** Inscription par la page /inscription avec une invitation neuve. */
export async function registerThroughUi(page: Page, account: E2EAccount) {
  await gotoHydrated(page, `/inscription?token=${createInvitationToken()}`)
  // Le jeton est retire de l'URL au montage, mais garde pour l'envoi.
  await expect(page).toHaveURL(/\/inscription$/)
  await page.getByLabel('Pseudo', { exact: true }).fill(account.username)
  await page.getByLabel('Adresse e-mail').fill(account.email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(account.password)
  await page.getByLabel('Confirme le mot de passe').fill(account.password)
  await page.getByRole('button', { name: 'Créer mon compte' }).click()
}

/** Ouvre le menu du compte (rond de profil du header). */
export async function openAccountMenu(page: Page) {
  await page.getByRole('button', { name: /^Menu du compte de / }).click()
}
