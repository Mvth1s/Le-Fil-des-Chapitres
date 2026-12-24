import { test } from '@japa/runner'
import type { ApiResponse } from '@japa/api-client'
import { DateTime } from 'luxon'
import limiter from '@adonisjs/limiter/services/main'
import db from '@adonisjs/lucid/services/db'
import hash from '@adonisjs/core/services/hash'
import env from '#start/env'
import User from '#models/user'
import Webtoon from '#models/webtoon'
import { MAX_PENDING_SIGNUPS, PENDING_SIGNUP_DAYS } from '#services/signup_requests'
import {
  PUBLICATION_STATUS_FIXES,
  PUBLICATION_STATUS_FIXES_2,
} from '#database/data/publication_status_fixes'
import FixStatuses from '#database/migrations/1798900000001_fix_publication_statuses'
import { adminUser, createUser } from '#tests/helpers/auth'

const PASSWORD = 'cheval agrafe correct'
const REQUEST = { username: 'curieuse', email: 'Curieuse@Example.test', password: PASSWORD }

async function expectStatus(request: PromiseLike<ApiResponse>, status: number) {
  const response = await request
  response.assertStatus(status)
}

test.group("Demandes d'inscription", (group) => {
  group.each.setup(async () => {
    await limiter.clear()
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })

  test('demande, refus de connexion, accord, connexion', async ({ client, assert }) => {
    const admin = await adminUser()
    const request = await client
      .post('/api/auth/register')
      .json({ ...REQUEST, note: 'Amie de Paul' })
    request.assertStatus(202)
    request.assertBody({ status: 'pending' })
    request.assertSessionMissing('auth_web')

    const credentials = { identifier: 'curieuse', password: PASSWORD }
    const early = await client.post('/api/auth/login').json(credentials)
    early.assertStatus(403)
    early.assertSessionMissing('auth_web')
    // Mauvais mot de passe : rien ne dit que la demande existe.
    const wrong = await client.post('/api/auth/login').json({ ...credentials, password: 'non' })
    wrong.assertStatus(400)

    const me = await client.get('/api/auth/me').loginAs(admin)
    assert.equal(me.body().pendingSignups, 1)
    const list = await client.get('/api/signup-requests').loginAs(admin)
    list.assertStatus(200)
    const [entry] = list.body()
    assert.properties(entry, ['id', 'requestedAt'])
    assert.include(entry, {
      username: 'curieuse',
      email: 'curieuse@example.test',
      note: 'Amie de Paul',
    })
    assert.notProperty(entry, 'password')

    const approve = () => client.post(`/api/signup-requests/${entry.id}/approve`).loginAs(admin)
    await expectStatus(approve(), 204)
    await expectStatus(approve(), 404)
    const user = await User.findOrFail(entry.id)
    assert.isNull(user.pendingSince)
    assert.isNull(user.signupNote)
    assert.equal(user.role, 'user')
    const login = await client.post('/api/auth/login').json(credentials)
    login.assertStatus(200)
    assert.notProperty(login.body(), 'pendingSignups')
  })

  test('refus : la demande est effacee, jamais un compte actif', async ({ client, assert }) => {
    const admin = await adminUser()
    await client.post('/api/auth/register').json(REQUEST)
    const pending = await User.findByOrFail('username', 'curieuse')
    const active = await createUser('active')

    await expectStatus(client.delete(`/api/signup-requests/${active.id}`).loginAs(admin), 404)
    await expectStatus(client.delete(`/api/signup-requests/${pending.id}`).loginAs(admin), 204)
    assert.isNull(await User.find(pending.id))
    assert.isNotNull(await User.find(active.id))
  })

  test('reserve a l administrateur', async ({ client }) => {
    const member = await createUser('membre')
    const path = `/api/signup-requests/${member.id}`
    for (const send of [
      () => client.get('/api/signup-requests'),
      () => client.post(`${path}/approve`),
      () => client.delete(path),
    ]) {
      await expectStatus(send(), 401)
      await expectStatus(send().loginAs(member), 403)
    }
  })

  test('pseudo ou e-mail deja pris : 422 sur le champ', async ({ client, assert }) => {
    await createUser('curieuse')
    const username = await client
      .post('/api/auth/register')
      .json({ ...REQUEST, username: 'CURIEUSE', email: 'autre@example.test' })
    username.assertStatus(422)
    assert.equal(username.body().errors[0].field, 'username')
  })

  test('champ piege rempli : meme reponse, aucun compte', async ({ client, assert }) => {
    const response = await client
      .post('/api/auth/register')
      .json({ ...REQUEST, website: 'https://spam.example' })
    response.assertStatus(202)
    assert.isNull(await User.findBy('username', 'curieuse'))
  })

  test('trop de demandes en attente : suspendu, puis rouvert par l expiration', async ({
    client,
    assert,
  }) => {
    const password = await hash.make(PASSWORD)
    await User.createMany(
      Array.from({ length: MAX_PENDING_SIGNUPS }, (_, i) => ({
        username: `attente-${i}`,
        email: `attente-${i}@example.test`,
        password,
        pendingSince: DateTime.now().minus({ days: PENDING_SIGNUP_DAYS - 1 }),
      }))
    )
    await expectStatus(client.post('/api/auth/register').json(REQUEST), 503)

    await User.query()
      .where('username', 'attente-0')
      .update({
        pending_since: DateTime.now()
          .minus({ days: PENDING_SIGNUP_DAYS + 1 })
          .toJSDate(),
      })
    await expectStatus(client.post('/api/auth/register').json(REQUEST), 202)
    assert.isNull(await User.findBy('username', 'attente-0'))
  })

  test('dix demandes par adresse, puis 429', async ({ client }) => {
    const send = () => client.post('/api/auth/register').json({ ...REQUEST, website: 'x' })
    for (let i = 0; i < 10; i++) await expectStatus(send(), 202)
    await expectStatus(send(), 429)
  })

  test('alerte Discord : pseudo seul, un echec ne bloque rien', async ({
    client,
    assert,
    cleanup,
  }) => {
    const original = globalThis.fetch
    const webhook = 'https://discord.com/api/webhooks/123/abc_DEF'
    const bodies: string[] = []
    env.set('DISCORD_SIGNUP_WEBHOOK', webhook)
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url) !== webhook) return original(url, init)
      bodies.push(String(init?.body))
      throw new Error('panne')
    }) as typeof fetch
    cleanup(() => {
      globalThis.fetch = original
      env.set('DISCORD_SIGNUP_WEBHOOK', '')
    })

    const response = await client
      .post('/api/auth/register')
      .json({ ...REQUEST, note: 'mot personnel' })

    response.assertStatus(202)
    assert.lengthOf(bodies, 1)
    assert.include(bodies[0], 'curieuse')
    assert.notInclude(bodies[0].toLowerCase(), 'example.test')
    assert.notInclude(bodies[0], 'mot personnel')
  })
})

test.group('Etats de publication corriges', (group) => {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })

  test('56 identifiants distincts ; un etat change a la main reste', async ({ assert }) => {
    const ids = Object.values(PUBLICATION_STATUS_FIXES).flat()
    assert.lengthOf(new Set(ids), 56)
    // Seconde liste : 24 autres, sans recoupement.
    ids.push(...Object.values(PUBLICATION_STATUS_FIXES_2).flat())
    assert.lengthOf(ids, 80)
    assert.lengthOf(new Set(ids), 80)
    assert.isTrue(ids.every((id) => /^[0-9a-z]{7}$/.test(id)))

    const [first, second] = PUBLICATION_STATUS_FIXES.hiatus
    const make = (title: string, mangaupdatesId: string, status: 'ongoing' | 'finished') =>
      Webtoon.create({ title, author: 'A', mangaupdatesId, publicationStatus: status })
    const ongoing = await make('Pause A', first, 'ongoing')
    const manual = await make('Pause B', second, 'finished')
    const migration = new FixStatuses(db.connection() as any, 'fix.ts', false)
    await migration.execUp()
    await ongoing.refresh()
    await manual.refresh()
    assert.equal(ongoing.publicationStatus, 'hiatus')
    assert.equal(manual.publicationStatus, 'finished')
  })
})
