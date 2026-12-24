import { createHash, randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import type { Group } from '@japa/runner/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import hash from '@adonisjs/core/services/hash'
import ace from '@adonisjs/core/services/ace'
import User from '#models/user'
import Invitation from '#models/invitation'
import PasswordReset from '#models/password_reset'
import { createInvitation, createPasswordReset } from '#services/auth_tokens'
import { SESSION_COOKIE_NAME } from '#config/session'
import UserInvite from '../../commands/user_invite.js'
import UserResetPassword from '../../commands/user_reset_password.js'
import { testUser } from '#tests/helpers/auth'
import env from '#start/env'

/*
| Authentification (roadmap etape 24). Chaque test tourne dans une
| transaction globale annulee a la fin, sessions comprises (table
| "sessions", meme connexion).
|
| Cle de session du guard "web" : auth_web (id de l'utilisateur). Le plugin
| sessionApiClient relit la session de la reponse (response.session()) puis
| la detruit : chaque requete de test part d'une session neuve.
*/
const SESSION_KEY = 'auth_web'
const PASSWORD = 'correct horse battery'

/*
| Requetes HTTP reelles vers le serveur de test (meme processus, donc meme
| transaction globale), avec un vrai cookie de session. Le plugin
| sessionApiClient, lui, detruit la session apres chaque requete : il ne
| permet pas de suivre une session d'une requete a l'autre.
*/
const baseUrl = () => `http://${env.get('HOST')}:${env.get('PORT')}`

function sessionCookieOf(response: Response): string | undefined {
  return response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith(`${SESSION_COOKIE_NAME}=`))
    ?.split(';')[0]
}

async function http(path: string, init: { method?: string; cookie?: string; body?: unknown } = {}) {
  return fetch(`${baseUrl()}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      accept: 'application/json',
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(init.cookie ? { cookie: init.cookie } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
}

async function statusOf(path: string, cookie?: string) {
  const response = await http(path, { cookie })
  return response.status
}

async function realLogin(identifier: string, password = PASSWORD, cookie?: string) {
  const response = await http('/api/auth/login', {
    method: 'POST',
    cookie,
    body: { identifier, password },
  })
  return { response, cookie: sessionCookieOf(response) }
}

function isolateEachTest(group: Group) {
  group.each.setup(async () => {
    // Essais de connexion comptes par adresse : tous les tests partagent la meme.
    await limiter.clear()
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
}

async function createAccount(username: string, email: string | null, password = PASSWORD) {
  return User.create({ username, email, password: await hash.make(password) })
}

function registration(token: string, overrides: Record<string, string> = {}) {
  return {
    token,
    username: 'nouvelle.lectrice',
    email: 'Lectrice@Example.com',
    password: PASSWORD,
    ...overrides,
  }
}

test.group('Auth - inscription sur invitation', (group) => {
  isolateEachTest(group)

  test('invitation valide : 201, compte cree, invitation consommee, session ouverte', async ({
    client,
    assert,
  }) => {
    const { token, invitation } = await createInvitation(null)

    const response = await client.post('/api/auth/register').json(registration(token))

    response.assertStatus(201)
    const user = await User.findByOrFail('username', 'nouvelle.lectrice')
    assert.deepEqual(response.body(), {
      id: user.id,
      username: 'nouvelle.lectrice',
      email: 'lectrice@example.com',
      role: 'user',
      createdAt: response.body().createdAt,
    })
    assert.notEqual(user.password, PASSWORD)
    assert.isTrue(await hash.verify(user.password, PASSWORD))
    await invitation.refresh()
    assert.isNotNull(invitation.usedAt)
    response.assertSession(SESSION_KEY, user.id)

    // Cookie de session : HttpOnly, SameSite=Lax, persistant 14 jours, sans Domain.
    const setCookie = ([] as string[]).concat(response.headers()['set-cookie'] ?? [])
    const sessionCookie = setCookie.find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`))
    assert.exists(sessionCookie)
    assert.match(sessionCookie!, /HttpOnly/i)
    assert.match(sessionCookie!, /SameSite=Lax/i)
    assert.match(sessionCookie!, /Max-Age=1209600/)
    assert.notMatch(sessionCookie!, /Domain=/i)
  })

  test('invitation expiree : 422 sur token, aucun compte', async ({ client, assert }) => {
    const { token, invitation } = await createInvitation(null)
    invitation.expiresAt = DateTime.now().minus({ minutes: 1 })
    await invitation.save()

    const response = await client.post('/api/auth/register').json(registration(token))

    response.assertStatus(422)
    assert.equal(response.body().errors[0].field, 'token')
    assert.isNull(await User.findBy('username', 'nouvelle.lectrice'))
  })

  test('invitation deja utilisee : 422 sur token', async ({ client, assert }) => {
    const { token } = await createInvitation(null)
    const first = await client.post('/api/auth/register').json(registration(token))
    first.assertStatus(201)

    const second = await client
      .post('/api/auth/register')
      .json(registration(token, { username: 'autre', email: 'autre@example.com' }))

    second.assertStatus(422)
    assert.equal(second.body().errors[0].field, 'token')
    assert.isNull(await User.findBy('username', 'autre'))
  })

  test('invitation inconnue : 422 sur token, meme message que expiree', async ({
    client,
    assert,
  }) => {
    const { token, invitation } = await createInvitation(null)
    invitation.expiresAt = DateTime.now().minus({ days: 1 })
    await invitation.save()

    const unknown = await client.post('/api/auth/register').json(registration('inconnu'))
    const expired = await client.post('/api/auth/register').json(registration(token))

    unknown.assertStatus(422)
    assert.deepEqual(unknown.body(), expired.body())
  })

  test('invitation nominative : refusee pour une autre adresse, acceptee pour la sienne', async ({
    client,
    assert,
  }) => {
    const { token } = await createInvitation('lectrice@example.com')

    const other = await client
      .post('/api/auth/register')
      .json(registration(token, { email: 'quelquun@example.com' }))
    other.assertStatus(422)
    assert.equal(other.body().errors[0].field, 'token')

    const own = await client.post('/api/auth/register').json(registration(token))
    own.assertStatus(201)
  })

  test('pseudo deja pris sans tenir compte de la casse : 422, invitation intacte', async ({
    client,
    assert,
  }) => {
    await createAccount('Lectrice', 'premiere@example.com')
    const { token, invitation } = await createInvitation(null)

    const response = await client
      .post('/api/auth/register')
      .json(registration(token, { username: 'LECTRICE' }))

    response.assertStatus(422)
    assert.equal(response.body().errors[0].field, 'username')
    await invitation.refresh()
    assert.isNull(invitation.usedAt)
  })

  test('e-mail deja pris sans tenir compte de la casse : 422', async ({ client, assert }) => {
    await createAccount('premiere', 'lectrice@example.com')
    const { token } = await createInvitation(null)

    const response = await client
      .post('/api/auth/register')
      .json(registration(token, { email: 'LECTRICE@EXAMPLE.COM' }))

    response.assertStatus(422)
    assert.equal(response.body().errors[0].field, 'email')
  })

  test('faux jeton avec un pseudo pris : message du jeton, sans reveler le pseudo', async ({
    client,
    assert,
  }) => {
    await createAccount('lectrice', 'lectrice@example.com')
    const { token, invitation } = await createInvitation(null)
    invitation.expiresAt = DateTime.now().minus({ minutes: 1 })
    await invitation.save()

    for (const fake of ['inconnu', token]) {
      const response = await client
        .post('/api/auth/register')
        .json(registration(fake, { username: 'LECTRICE', email: 'lectrice@example.com' }))

      response.assertStatus(422)
      assert.deepEqual(response.body(), {
        errors: [
          {
            message: "Cette invitation n'est pas valide ou a expiré.",
            rule: 'token',
            field: 'token',
          },
        ],
      })
    }
  })

  test('jeton invalide : refuse avant tout hachage du mot de passe', async ({
    client,
    assert,
    cleanup,
  }) => {
    const original = hash.make
    let calls = 0
    hash.make = (async (...args: Parameters<typeof hash.make>) => {
      calls++
      return original.apply(hash, args)
    }) as typeof hash.make
    cleanup(() => {
      hash.make = original
    })

    const register = await client.post('/api/auth/register').json(registration('inconnu'))
    const reset = await client
      .post('/api/auth/reset-password')
      .json({ token: 'inconnu', password: PASSWORD })

    register.assertStatus(422)
    reset.assertStatus(422)
    assert.equal(calls, 0)
  })

  test('meme invitation utilisee deux fois en parallele : un seul compte', async ({
    client,
    assert,
  }) => {
    const { token } = await createInvitation(null)

    const responses = await Promise.all([
      client.post('/api/auth/register').json(registration(token)),
      client
        .post('/api/auth/register')
        .json(registration(token, { username: 'autre', email: 'autre@example.com' })),
    ])

    assert.deepEqual(responses.map((r) => r.status()).sort(), [201, 422])
    const created = await User.query().whereIn('username', ['nouvelle.lectrice', 'autre'])
    assert.lengthOf(created, 1)
  })

  test('regles de format : pseudo, e-mail, mot de passe 12 a 128', async ({ client, assert }) => {
    const { token } = await createInvitation(null)
    const cases: [Record<string, string>, string][] = [
      [{ username: 'ab' }, 'username'],
      [{ username: 'a'.repeat(31) }, 'username'],
      [{ username: 'avec@arobase' }, 'username'],
      [{ email: 'pas-une-adresse' }, 'email'],
      [{ password: 'a'.repeat(11) }, 'password'],
      [{ password: 'a'.repeat(129) }, 'password'],
    ]
    for (const [overrides, field] of cases) {
      const response = await client.post('/api/auth/register').json(registration(token, overrides))
      response.assertStatus(422)
      assert.include(
        response.body().errors.map((e: { field: string }) => e.field),
        field,
        JSON.stringify(overrides)
      )
    }
    const ok = await client
      .post('/api/auth/register')
      .json(registration(token, { username: 'a'.repeat(30), password: 'abcdefgh'.repeat(16) }))
    ok.assertStatus(201)
  })
})

test.group('Auth - connexion, deconnexion, me', (group) => {
  isolateEachTest(group)

  test('connexion par pseudo : 200, compte sans hash, session ouverte', async ({
    client,
    assert,
  }) => {
    const user = await createAccount('Lectrice', 'lectrice@example.com')

    const response = await client
      .post('/api/auth/login')
      .json({ identifier: 'lectrice', password: PASSWORD })

    response.assertStatus(200)
    assert.deepEqual(response.body(), {
      id: user.id,
      username: 'Lectrice',
      email: 'lectrice@example.com',
      role: 'user',
      createdAt: response.body().createdAt,
    })
    response.assertSession(SESSION_KEY, user.id)
  })

  test('connexion par e-mail sans tenir compte de la casse', async ({ client }) => {
    const user = await createAccount('lectrice', 'lectrice@example.com')

    const response = await client
      .post('/api/auth/login')
      .json({ identifier: '  Lectrice@Example.COM ', password: PASSWORD })

    response.assertStatus(200)
    response.assertSession(SESSION_KEY, user.id)
  })

  test('mauvais mot de passe et compte inconnu : meme 400 generique, pas de session', async ({
    client,
    assert,
  }) => {
    await createAccount('lectrice', 'lectrice@example.com')

    const wrong = await client
      .post('/api/auth/login')
      .json({ identifier: 'lectrice', password: 'mauvais mot de passe' })
    const unknown = await client
      .post('/api/auth/login')
      .json({ identifier: 'personne@example.com', password: PASSWORD })

    for (const response of [wrong, unknown]) {
      response.assertStatus(400)
      assert.deepEqual(response.body(), { message: 'Identifiants invalides' })
      response.assertSessionMissing(SESSION_KEY)
    }
  })

  test('compte sans e-mail (cree avant l etape 24) : connexion par pseudo', async ({ client }) => {
    const user = await createAccount('ancien-compte', null)

    const response = await client
      .post('/api/auth/login')
      .json({ identifier: 'ancien-compte', password: PASSWORD })

    response.assertStatus(200)
    response.assertSession(SESSION_KEY, user.id)
  })

  test('vraie session : identifiant renouvele a la connexion, rattache au compte', async ({
    assert,
  }) => {
    const user = await createAccount('lectrice', 'lectrice@example.com')

    // Session anonyme : le middleware pose deja un cookie (sans ligne en base).
    const anonymous = sessionCookieOf(await http('/api/auth/me'))
    assert.exists(anonymous)

    const { response, cookie } = await realLogin('lectrice', PASSWORD, anonymous)
    assert.equal(response.status, 200)
    assert.exists(cookie)
    assert.notEqual(cookie, anonymous)

    const rows = await db.from('sessions').where('user_id', user.id)
    assert.lengthOf(rows, 1)
    const me = await http('/api/auth/me', { cookie })
    assert.equal(me.status, 200)
    assert.equal(((await me.json()) as { id: string }).id, user.id)

    // Deconnexion : la ligne disparait, le cookie ne vaut plus rien.
    const logout = await http('/api/auth/logout', { method: 'POST', cookie })
    assert.equal(logout.status, 204)
    assert.lengthOf(await db.from('sessions').where('user_id', user.id), 0)
    assert.equal(await statusOf('/api/auth/me', cookie), 401)
  })

  test('GET /api/auth/me renvoie le compte de la session', async ({ client, assert }) => {
    const user = await createAccount('lectrice', 'lectrice@example.com')

    const response = await client.get('/api/auth/me').loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body(), {
      id: user.id,
      username: 'lectrice',
      email: 'lectrice@example.com',
      role: 'user',
      createdAt: response.body().createdAt,
    })
  })

  test('POST /api/auth/logout : 204 et session videe', async ({ client }) => {
    const user = await createAccount('lectrice', 'lectrice@example.com')

    const response = await client.post('/api/auth/logout').loginAs(user)

    response.assertStatus(204)
    response.assertSessionMissing(SESSION_KEY)
  })

  test('session d un compte supprime : 401', async ({ client }) => {
    const user = await createAccount('ephemere', 'ephemere@example.com')
    await user.delete()

    const response = await client.get('/api/auth/me').loginAs(user)

    response.assertStatus(401)
  })

  test('la liste est celle du compte de la session', async ({ client, assert }) => {
    const other = await createAccount('lectrice', 'lectrice@example.com')

    const own = await client.get('/api/user/list').loginAs(other)
    const owner = await client.get('/api/user/list').loginAs(await testUser())

    own.assertStatus(200)
    owner.assertStatus(200)
    assert.deepEqual(own.body(), [])
  })
})

test.group('Auth - 401 sans session', (group) => {
  isolateEachTest(group)

  const id = randomUUID()
  const routes: [string, string][] = [
    ['GET', '/api/auth/me'],
    ['POST', '/api/auth/logout'],
    ['GET', '/api/webtoons/check-duplicate?title=x'],
    ['POST', '/api/webtoons'],
    ['PUT', `/api/webtoons/${id}`],
    ['DELETE', `/api/webtoons/${id}`],
    ['POST', `/api/webtoons/${id}/restore`],
    ['POST', `/api/webtoons/${id}/cover`],
    ['GET', '/api/trash'],
    ['DELETE', `/api/trash/${id}`],
    ['GET', '/api/user/list'],
    ['GET', '/api/user/list/to-read-this-week'],
    ['POST', '/api/user/list'],
    ['PATCH', `/api/user/list/${id}/progress`],
    ['GET', `/api/user/list/${id}/history`],
    ['GET', '/api/user/tags'],
    ['POST', '/api/user/tags'],
    ['GET', '/api/user/export'],
    ['POST', '/api/user/import'],
    ['GET', '/api/stats'],
    ['GET', '/api/stats/activity'],
  ]
  for (const [method, url] of routes) {
    test(`${method} ${url} renvoie 401`, async ({ client, assert }) => {
      const response = await client.request(url, method)

      response.assertStatus(401)
      assert.deepEqual(response.body(), { message: 'Unauthorized' })
    })
  }

  test('/health reste public', async ({ client, assert }) => {
    const response = await client.get('/health')

    response.assertStatus(200)
    assert.deepEqual(response.body(), { status: 'ok' })
  })

  test('connexion, inscription et reinitialisation restent accessibles', async ({ client }) => {
    const login = await client.post('/api/auth/login').json({})
    const register = await client.post('/api/auth/register').json({})
    const reset = await client.post('/api/auth/reset-password').json({})

    login.assertStatus(422)
    register.assertStatus(422)
    reset.assertStatus(422)
  })
})

test.group('Auth - reinitialisation du mot de passe', (group) => {
  isolateEachTest(group)

  const NEW_PASSWORD = 'un nouveau mot de passe'

  test('lien valide : 204, mot de passe change, tous les liens du compte consommes', async ({
    client,
    assert,
  }) => {
    const user = await createAccount('lectrice', 'lectrice@example.com')
    const { token, reset } = await createPasswordReset(user)
    const { reset: older } = await createPasswordReset(user)

    const response = await client
      .post('/api/auth/reset-password')
      .json({ token, password: NEW_PASSWORD })

    response.assertStatus(204)
    await user.refresh()
    assert.isTrue(await hash.verify(user.password, NEW_PASSWORD))
    await reset.refresh()
    await older.refresh()
    assert.isNotNull(reset.usedAt)
    assert.isNotNull(older.usedAt)

    const login = await client
      .post('/api/auth/login')
      .json({ identifier: 'lectrice', password: NEW_PASSWORD })
    login.assertStatus(200)
  })

  test('une session ouverte avant la reinitialisation recoit 401 apres', async ({
    client,
    assert,
  }) => {
    const user = await createAccount('lectrice', 'lectrice@example.com')
    const { cookie } = await realLogin('lectrice')
    assert.equal(await statusOf('/api/user/list', cookie), 200)
    const { token } = await createPasswordReset(user)

    const response = await client
      .post('/api/auth/reset-password')
      .json({ token, password: NEW_PASSWORD })

    response.assertStatus(204)
    assert.lengthOf(await db.from('sessions').where('user_id', user.id), 0)
    assert.equal(await statusOf('/api/user/list', cookie), 401)
    assert.equal(await statusOf('/api/auth/me', cookie), 401)
  })

  test('lien expire : 422 sur token, mot de passe inchange', async ({ client, assert }) => {
    const user = await createAccount('lectrice', 'lectrice@example.com')
    const { token, reset } = await createPasswordReset(user)
    reset.expiresAt = DateTime.now().minus({ minutes: 1 })
    await reset.save()

    const response = await client
      .post('/api/auth/reset-password')
      .json({ token, password: NEW_PASSWORD })

    response.assertStatus(422)
    assert.equal(response.body().errors[0].field, 'token')
    await user.refresh()
    assert.isTrue(await hash.verify(user.password, PASSWORD))
  })

  test('lien reutilise : 422 la seconde fois', async ({ client, assert }) => {
    const user = await createAccount('lectrice', 'lectrice@example.com')
    const { token } = await createPasswordReset(user)

    const first = await client
      .post('/api/auth/reset-password')
      .json({ token, password: NEW_PASSWORD })
    const second = await client
      .post('/api/auth/reset-password')
      .json({ token, password: 'encore un autre mot de passe' })

    first.assertStatus(204)
    second.assertStatus(422)
    await user.refresh()
    assert.isTrue(await hash.verify(user.password, NEW_PASSWORD))
  })

  test('lien inconnu et mot de passe trop court : 422', async ({ client, assert }) => {
    const unknown = await client
      .post('/api/auth/reset-password')
      .json({ token: 'inconnu', password: NEW_PASSWORD })
    unknown.assertStatus(422)
    assert.equal(unknown.body().errors[0].field, 'token')

    const user = await createAccount('lectrice', 'lectrice@example.com')
    const { token } = await createPasswordReset(user)
    const short = await client.post('/api/auth/reset-password').json({ token, password: 'court' })
    short.assertStatus(422)
    assert.equal(short.body().errors[0].field, 'password')
  })
})

test.group('Auth - commandes ace', (group) => {
  isolateEachTest(group)
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

  function jsonOutput(command: { logger: { getLogs(): { message: string }[] } }) {
    const line = command.logger.getLogs().find((log) => log.message.startsWith('{'))
    return JSON.parse(line!.message) as {
      token: string
      path: string
      url?: string
      expiresAt: string
    }
  }

  test('user:invite cree une invitation de 7 jours dont seul le hash est stocke', async ({
    assert,
  }) => {
    const command = await ace.create(UserInvite, ['--json'])
    await command.exec()

    command.assertSucceeded()
    const output = jsonOutput(command)
    assert.equal(output.path, `/inscription?token=${output.token}`)
    const invitation = await Invitation.findByOrFail('tokenHash', sha256(output.token))
    assert.isNull(invitation.email)
    assert.isNull(invitation.usedAt)
    const days = invitation.expiresAt.diffNow('days').days
    assert.isAbove(days, 6.9)
    assert.isBelow(days, 7.1)
    const raw = await db.from('invitations').where('token_hash', output.token).first()
    assert.isNull(raw)
  })

  test('user:invite --email et --base-url', async ({ assert }) => {
    const command = await ace.create(UserInvite, [
      '--json',
      '--email=Lectrice@Example.com',
      '--base-url=https://lfdc.example.com/',
    ])
    await command.exec()

    command.assertSucceeded()
    const output = jsonOutput(command)
    assert.equal(output.url, `https://lfdc.example.com/inscription?token=${output.token}`)
    const invitation = await Invitation.findByOrFail('tokenHash', sha256(output.token))
    assert.equal(invitation.email, 'lectrice@example.com')
  })

  test('user:invite refuse une adresse invalide', async ({ assert }) => {
    const before = await db.from('invitations').count('* as count')

    const command = await ace.create(UserInvite, ['--email=pas-une-adresse'])
    await command.exec()

    command.assertFailed()
    const after = await db.from('invitations').count('* as count')
    assert.equal(Number(after[0].count), Number(before[0].count))
  })

  test('user:reset-password par pseudo ou e-mail : lien d une heure', async ({ assert }) => {
    const user = await createAccount('Lectrice', 'lectrice@example.com')

    for (const identifier of ['lectrice', 'LECTRICE@example.com']) {
      const command = await ace.create(UserResetPassword, [identifier, '--json'])
      await command.exec()

      command.assertSucceeded()
      const output = jsonOutput(command)
      assert.equal(output.path, `/reinitialisation?token=${output.token}`)
      const reset = await PasswordReset.findByOrFail('tokenHash', sha256(output.token))
      assert.equal(reset.userId, user.id)
      const minutes = reset.expiresAt.diffNow('minutes').minutes
      assert.isAbove(minutes, 59)
      assert.isBelow(minutes, 61)
    }
  })

  test('user:reset-password echoue pour un compte inconnu', async ({ assert }) => {
    const before = await db.from('password_resets').count('* as count')

    const command = await ace.create(UserResetPassword, ['personne', '--json'])
    await command.exec()

    command.assertFailed()
    const after = await db.from('password_resets').count('* as count')
    assert.equal(Number(after[0].count), Number(before[0].count))
  })
})
