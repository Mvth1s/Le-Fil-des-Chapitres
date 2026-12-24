import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import hash from '@adonisjs/core/services/hash'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import User from '#models/user'
import { ipKey } from '#services/auth_throttle'

const PASSWORD = 'correct horse battery'

const login = (client: ApiClient, identifier: string, password: string, ip = '203.0.113.7') =>
  client.post('/api/auth/login').header('x-client-ip', ip).json({ identifier, password })

async function failedLogin(client: ApiClient, identifier: string) {
  const response = await login(client, identifier, 'faux')
  response.assertStatus(400)
}

test.group('Auth - limitation des essais', (group) => {
  group.each.setup(async () => {
    await limiter.clear()
    await db.beginGlobalTransaction()
    await User.create({ username: 'throttle', email: null, password: await hash.make(PASSWORD) })
    return async () => {
      await db.rollbackGlobalTransaction()
      await limiter.clear()
    }
  })

  test('5 echecs sur un identifiant, puis 429 meme avec le bon mot de passe', async ({
    client,
    assert,
  }) => {
    for (let i = 0; i < 5; i++) await failedLogin(client, 'throttle')

    // Casse et espaces ne contournent pas le compteur.
    const blocked = await login(client, ' THROTTLE ', PASSWORD)
    blocked.assertStatus(429)
    assert.equal(blocked.body().message, 'Trop de tentatives. Réessaie dans 15 minutes.')
    assert.isAbove(Number(blocked.header('retry-after')), 0)

    // Une autre adresse n'est pas bloquee : le compte reste accessible.
    const elsewhere = await login(client, 'throttle', PASSWORD, '198.51.100.1')
    elsewhere.assertStatus(200)
  })

  test('une connexion reussie remet le compteur a zero', async ({ client }) => {
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 4; i++) await failedLogin(client, 'throttle')
      const ok = await login(client, 'throttle', PASSWORD)
      ok.assertStatus(200)
    }
  })

  test('20 echecs par adresse, tous identifiants confondus', async ({ client }) => {
    for (let i = 0; i < 20; i++) await failedLogin(client, `inconnu-${i}`)
    const blocked = await login(client, 'throttle', PASSWORD)
    blocked.assertStatus(429)
  })

  test('une rafale simultanee ne passe pas la limite', async ({ client, assert }) => {
    const responses = await Promise.all(
      Array.from({ length: 12 }, () => login(client, 'throttle', 'faux'))
    )
    assert.lengthOf(
      responses.filter((response) => response.status() === 400),
      5
    )
  })

  for (const route of ['register', 'reset-password']) {
    test(`${route} : 429 apres 30 requetes`, async ({ client }) => {
      const send = () =>
        client.post(`/api/auth/${route}`).header('x-client-ip', '203.0.113.7').json({})
      for (let i = 0; i < 30; i++) {
        const response = await send()
        response.assertStatus(422)
      }
      const blocked = await send()
      blocked.assertStatus(429)
    })
  }

  test('IPv6 : un meme /64 partage le compteur', ({ assert }) => {
    assert.equal(ipKey('2001:db8:0:1::42'), ipKey('2001:0db8:0000:0001:ffff:1:2:3'))
    assert.notEqual(ipKey('2001:db8:0:1::42'), ipKey('2001:db8:0:2::42'))
    assert.equal(ipKey('::1'), '0:0:0:0::/64')
    assert.equal(ipKey('::ffff:192.0.2.1'), '192.0.2.1')
    assert.equal(ipKey('192.0.2.1'), '192.0.2.1')
  })
})
