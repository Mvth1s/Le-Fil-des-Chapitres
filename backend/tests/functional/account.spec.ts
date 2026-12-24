import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import hash from '@adonisjs/core/services/hash'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import env from '#start/env'
import { SESSION_COOKIE_NAME } from '#config/session'
import ReadingLog from '#models/reading_log'
import Tag from '#models/tag'
import User from '#models/user'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { createInvitation, createPasswordReset } from '#services/auth_tokens'
import { truncatedIp } from '#services/auth_log'
import { SESSION_MAX_AGE_DAYS } from '#services/user_session'
import { isGuessablePassword } from '#validators/password_strength_rule'
import type { UserRole } from '#services/user_roles'

const PASSWORD = 'cheval agrafe correct'
const NEW_PASSWORD = 'lanterne brume violon'
const baseUrl = () => `http://${env.get('HOST')}:${env.get('PORT')}`

/** Vraies requetes HTTP : on suit le cookie d'une requete a l'autre. */
class Browser {
  cookie = ''
  async send(method: string, path: string, body?: unknown) {
    const response = await fetch(`${baseUrl()}${path}`, {
      method,
      headers: {
        'accept': 'application/json',
        'content-type': 'application/json',
        'cookie': this.cookie,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const cookie = response.headers
      .getSetCookie()
      .find((value) => value.startsWith(`${SESSION_COOKIE_NAME}=`))
    if (cookie) this.cookie = cookie.split(';')[0]
    return { status: response.status, body: (await response.json().catch(() => null)) as any }
  }
  login(identifier: string, password = PASSWORD) {
    return this.send('POST', '/api/auth/login', { identifier, password })
  }
}

async function account(username: string, role: UserRole = 'user') {
  return User.create({
    username,
    email: `${username}@example.test`,
    password: await hash.make(PASSWORD),
    role,
  })
}

async function rows(table: string, column: string, value: string) {
  const [{ total }] = await db.from(table).where(column, value).count('* as total')
  return Number(total)
}

/** Etat HTTP seul d'une requete. */
async function statusOf(request: Promise<{ status: number }>) {
  const { status } = await request
  return status
}

test.group('Compte (etapes 26 et 27)', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('changer le mot de passe ferme les autres sessions, pas la sienne', async ({ assert }) => {
    const user = await account('passe-neuf')
    await createPasswordReset(user)
    const [phone, laptop] = [new Browser(), new Browser()]
    await phone.login('passe-neuf')
    await laptop.login('passe-neuf')
    const before = laptop.cookie

    const wrong = await laptop.send('PUT', '/api/user/password', {
      currentPassword: 'pas le bon du tout',
      password: NEW_PASSWORD,
    })
    assert.equal(wrong.status, 422)
    assert.equal(wrong.body.errors[0].field, 'currentPassword')

    const changed = await laptop.send('PUT', '/api/user/password', {
      currentPassword: PASSWORD,
      password: NEW_PASSWORD,
    })
    assert.equal(changed.status, 204)
    assert.notEqual(laptop.cookie, before)
    assert.equal(await statusOf(laptop.send('GET', '/api/auth/me')), 200)
    assert.equal(await statusOf(phone.send('GET', '/api/auth/me')), 401)
    assert.equal(await rows('password_resets', 'user_id', user.id), 0)

    assert.equal(await statusOf(new Browser().login('passe-neuf')), 400)
    assert.equal(await statusOf(new Browser().login('passe-neuf', NEW_PASSWORD)), 200)

    // La session gardee est toujours rattachee au compte.
    assert.equal(await rows('sessions', 'user_id', user.id), 2)
    const closed = await laptop.send('DELETE', '/api/user/sessions')
    assert.deepEqual(closed.body, { closed: 1 })
    assert.equal(await statusOf(laptop.send('GET', '/api/auth/me')), 200)
  })

  test('mot de passe redemande : essais limites', async ({ assert }) => {
    await account('trop-dessais')
    const browser = new Browser()
    await browser.login('trop-dessais')
    const attempt = () =>
      browser.send('DELETE', '/api/user/account', { currentPassword: 'mauvais mot de passe' })
    for (let index = 0; index < 5; index++) assert.equal(await statusOf(attempt()), 422)
    assert.equal(await statusOf(attempt()), 429)
  })

  test('supprimer son compte efface tout, sauf le catalogue', async ({ assert }) => {
    const user = await account('au-revoir')
    const other = await account('je-reste')
    await createInvitation(user.email)
    const webtoon = await Webtoon.create({ title: 'Vraldune', author: 'A', createdBy: user.id })
    const entries = await UserWebtoon.createMany(
      [user, other].map(({ id }) => ({
        userId: id,
        webtoonId: webtoon.id,
        status: 'reading' as const,
        chaptersRead: 3,
      }))
    )
    await ReadingLog.create({ userWebtoonId: entries[0].id, chaptersBefore: 0, chaptersAfter: 3 })
    const tag = await Tag.create({ userId: user.id, name: 'Perso', color: 'rose' })
    await entries[0].related('tags').attach([tag.id])

    const browser = new Browser()
    await browser.login('au-revoir')
    const deleted = await browser.send('DELETE', '/api/user/account', { currentPassword: PASSWORD })
    assert.equal(deleted.status, 204)

    assert.equal(await rows('users', 'id', user.id), 0)
    assert.equal(await rows('user_webtoons', 'user_id', user.id), 0)
    assert.equal(await rows('reading_logs', 'user_webtoon_id', entries[0].id), 0)
    assert.equal(await rows('user_webtoon_tags', 'tag_id', tag.id), 0)
    assert.equal(await rows('tags', 'user_id', user.id), 0)
    assert.equal(await rows('sessions', 'user_id', user.id), 0)
    assert.equal(await rows('invitations', 'email', user.email!), 0)

    await webtoon.refresh()
    assert.isNull(webtoon.createdBy)
    assert.equal(await rows('user_webtoons', 'user_id', other.id), 1)
    assert.equal(await statusOf(browser.send('GET', '/api/auth/me')), 401)
    assert.equal(await statusOf(browser.login('au-revoir')), 400)
  })

  test('un administrateur ne peut pas supprimer son compte', async ({ assert }) => {
    const admin = await account('patronne', 'admin')
    const browser = new Browser()
    await browser.login('patronne')
    const refused = await browser.send('DELETE', '/api/user/account', { currentPassword: PASSWORD })
    assert.equal(refused.status, 409)
    assert.equal(await rows('users', 'id', admin.id), 1)
  })

  test('une session de plus de 90 jours est fermee, meme utilisee', async ({ assert, cleanup }) => {
    await account('vieille-session')
    const webtoon = await Webtoon.create({ title: 'Ombrevif', author: 'A' })
    await webtoon
      .related('links')
      .create({ url: 'https://example.test/1', language: 'fr', position: 0 })
    const browser = new Browser()
    const now = Date.now
    cleanup(() => {
      Date.now = now
    })
    await browser.login('vieille-session')
    // Le jeton de connexion est date dans le passe, la ligne n'a pas expire.
    const shift = (SESSION_MAX_AGE_DAYS + 1) * 24 * 3600 * 1000
    Date.now = () => now() - shift
    const old = new Browser()
    await old.login('vieille-session')
    Date.now = now
    await db
      .from('sessions')
      .where('expires_at', '<', new Date())
      .update({ expires_at: new Date(now() + 3600_000) })

    const propertyOf = await browser.send('GET', `/api/webtoons/${webtoon.id}`)
    assert.property(propertyOf.body, 'links')
    const notPropertyOf = await old.send('GET', `/api/webtoons/${webtoon.id}`)
    assert.notProperty(notPropertyOf.body, 'links')
    assert.equal(await statusOf(old.send('GET', '/api/auth/me')), 401)
    assert.equal(await statusOf(browser.send('GET', '/api/auth/me')), 200)
  })

  test('mots de passe devinables refuses, a l inscription comme au changement', async ({
    assert,
  }) => {
    for (const weak of [
      '1q2w3e4r5t6y',
      'AAAAAAAAAAAAAAA',
      'lefildeschapitres2026',
      'Motdepasse123!',
      'Mathilde-2026',
    ]) {
      assert.isTrue(isGuessablePassword(weak, ['mathilde']), weak)
    }
    for (const strong of [PASSWORD, NEW_PASSWORD, 'Mathilde lit trois webtoons le soir']) {
      assert.isFalse(isGuessablePassword(strong, ['mathilde']), strong)
    }

    const { token } = await createInvitation(null)
    const refused = await new Browser().send('POST', '/api/auth/register', {
      token,
      username: 'nouvelle-tete',
      email: 'nouvelle@example.test',
      password: 'nouvelle-tete-1',
    })
    assert.equal(refused.status, 422)
    assert.deepInclude(refused.body.errors[0], { field: 'password', rule: 'notGuessable' })
  })

  test('journal : ni identifiant saisi, ni adresse complete', async ({ assert, cleanup }) => {
    assert.equal(truncatedIp('203.0.113.42'), '203.0.113.0/24')
    assert.equal(truncatedIp('2001:db8:1:2:3::4'), '2001:db8:1:2::/64')

    const lines: string[] = []
    const write = process.stdout.write.bind(process.stdout)
    process.stdout.write = ((chunk: any) => {
      lines.push(String(chunk))
      return true
    }) as typeof process.stdout.write
    cleanup(() => {
      process.stdout.write = write
    })
    await new Browser().login('mot-de-passe-au-mauvais-endroit')
    process.stdout.write = write
    assert.notInclude(lines.join(''), 'mot-de-passe-au-mauvais-endroit')
  })
})
