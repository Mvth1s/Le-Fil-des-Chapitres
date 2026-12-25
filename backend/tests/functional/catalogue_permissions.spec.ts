import { test } from '@japa/runner'
import type { Group } from '@japa/runner/core'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DateTime } from 'luxon'
import sharp from 'sharp'
import env from '#start/env'
import db from '@adonisjs/lucid/services/db'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import type User from '#models/user'
import Webtoon from '#models/webtoon'
import WebtoonTitle from '#models/webtoon_title'
import { adminUser, createUser } from '#tests/helpers/auth'
import { CREATOR_COVER_WINDOW } from '#services/catalogue_permissions'

/**
 * Droits sur le catalogue partage (roadmap etape 25). Deux comptes :
 * l'admin du seeder et une lectrice 'user' creee dans la transaction
 * globale du test (annulee a la fin). Couvertures ecrites dans un dossier
 * temporaire propre a la suite. Mots inventes (Brisevent...) : aucune
 * collision avec d'autres donnees.
 */
let dir = ''
let previousCoversDir: string | undefined

function isolate(group: Group) {
  group.setup(async () => {
    previousCoversDir = process.env.COVERS_DIR
    dir = await mkdtemp(join(tmpdir(), 'lfdc-permissions-test-'))
    env.set('COVERS_DIR', dir)
    return async () => {
      await rm(dir, { recursive: true, force: true })
      if (previousCoversDir === undefined) {
        delete process.env.COVERS_DIR
        env.set('COVERS_DIR', 'storage/covers')
      } else {
        env.set('COVERS_DIR', previousCoversDir)
      }
    }
  })
  group.each.setup(async () => {
    for (const file of await readdir(dir)) await rm(join(dir, file), { force: true })
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
}

async function expectStatus(request: PromiseLike<ApiResponse>, status: number) {
  const response = await request
  response.assertStatus(status)
  return response
}

async function png() {
  return sharp({ create: { width: 60, height: 80, channels: 3, background: '#8b9b6a' } })
    .png()
    .toBuffer()
}

async function createWebtoon(title: string, extra: Partial<Webtoon> = {}) {
  const webtoon = await Webtoon.create({ title, author: 'Test', ...extra })
  await webtoon.related('alternativeTitles').create({ title: `${title} Alt`, language: 'en' })
  return webtoon
}

async function trash(webtoon: Webtoon) {
  webtoon.deletedAt = DateTime.now()
  await webtoon.save()
}

/** Envoie la meme requete ecriture du catalogue reservee, pour un compte donne. */
type Call = (
  client: ApiClient,
  user: User,
  ids: { active: string; trashed: string }
) => PromiseLike<ApiResponse>

const RESERVED: [string, Call][] = [
  [
    'PUT /api/webtoons/:id',
    (client, user, { active }) =>
      client
        .put(`/api/webtoons/${active}`)
        .json({ title: 'Brisevent Renomme', author: 'Autre' })
        .loginAs(user),
  ],
  [
    'PUT /api/webtoons/:id (titres alternatifs)',
    (client, user, { active }) =>
      client
        .put(`/api/webtoons/${active}`)
        .json({ title: 'Brisevent', author: 'Test', alternativeTitles: [] })
        .loginAs(user),
  ],
  [
    'DELETE /api/webtoons/:id',
    (client, user, { active }) => client.delete(`/api/webtoons/${active}`).loginAs(user),
  ],
  [
    'POST /api/webtoons/:id/restore',
    (client, user, { trashed }) => client.post(`/api/webtoons/${trashed}/restore`).loginAs(user),
  ],
  [
    'DELETE /api/webtoons/:id/cover',
    (client, user, { active }) => client.delete(`/api/webtoons/${active}/cover`).loginAs(user),
  ],
  ['GET /api/trash', (client, user) => client.get('/api/trash').loginAs(user)],
  [
    'DELETE /api/trash/:id',
    (client, user, { trashed }) => client.delete(`/api/trash/${trashed}`).loginAs(user),
  ],
]

async function fixtures() {
  const active = await createWebtoon('Brisevent', { coverUrl: 'https://example.com/b.webp' })
  const trashed = await createWebtoon('Brisevent Ancien')
  await trash(trashed)
  return { active, trashed, ids: { active: active.id, trashed: trashed.id } }
}

test.group('Droits du catalogue - compte non admin', (group) => {
  isolate(group)

  for (const [label, call] of RESERVED) {
    test(`${label} : 403 et rien ne change`, async ({ client, assert }) => {
      const reader = await createUser('lectrice.brisevent')
      const { active, trashed, ids } = await fixtures()

      const response = await call(client, reader, ids)

      response.assertStatus(403)
      assert.deepEqual(response.body(), { message: 'Forbidden' })
      await active.refresh()
      await trashed.refresh()
      assert.equal(active.title, 'Brisevent')
      assert.equal(active.author, 'Test')
      assert.equal(active.coverUrl, 'https://example.com/b.webp')
      assert.isNull(active.deletedAt)
      assert.isNotNull(trashed.deletedAt)
      const titles = await WebtoonTitle.query().where('webtoonId', active.id)
      assert.lengthOf(titles, 1)
    })
  }

  test('sans session : 401 avant le controle du role', async ({ client }) => {
    const { ids } = await fixtures()
    for (const response of [
      await client.put(`/api/webtoons/${ids.active}`).json({ title: 'X', author: 'Y' }),
      await client.get('/api/trash'),
      await client.delete(`/api/trash/${ids.trashed}`),
    ]) {
      response.assertStatus(401)
    }
  })

  test('lit le catalogue et cree une fiche, dont il devient l auteur', async ({
    client,
    assert,
  }) => {
    const reader = await createUser('lectrice.brisevent')
    const { active } = await fixtures()

    await expectStatus(client.get('/api/catalogue').loginAs(reader), 200)
    await expectStatus(client.get(`/api/webtoons/${active.id}`).loginAs(reader), 200)
    await expectStatus(client.get('/api/genres').loginAs(reader), 200)
    await expectStatus(
      client.get('/api/webtoons/check-duplicate').qs({ title: 'Brisevent' }).loginAs(reader),
      200
    )

    const created = await client
      .post('/api/webtoons')
      .json({ title: 'Brisevent Neuf', author: 'Lectrice' })
      .loginAs(reader)
    created.assertStatus(201)
    // L'auteur de la fiche n'est jamais renvoye par l'API.
    assert.notProperty(created.body(), 'createdBy')
    assert.notProperty(created.body(), 'created_by')
    const stored = await Webtoon.findOrFail(created.body().id)
    assert.equal(stored.createdBy, reader.id)
  })
})

test.group('Droits du catalogue - admin', (group) => {
  isolate(group)

  test('chaque ecriture reservee reussit (2xx)', async ({ client, assert }) => {
    const admin = await adminUser()
    const { active, trashed } = await fixtures()

    const update = await client
      .put(`/api/webtoons/${active.id}`)
      .json({ title: 'Brisevent Renomme', author: 'Autre', alternativeTitles: [] })
      .loginAs(admin)
    update.assertStatus(200)
    assert.lengthOf(update.body().alternativeTitles, 0)

    await expectStatus(client.delete(`/api/webtoons/${active.id}/cover`).loginAs(admin), 204)
    const upload = await client
      .post(`/api/webtoons/${active.id}/cover`)
      .file('cover', await png(), { filename: 'c.png' })
      .loginAs(admin)
    upload.assertStatus(200)

    await expectStatus(client.delete(`/api/webtoons/${active.id}`).loginAs(admin), 204)
    await expectStatus(client.get('/api/trash').loginAs(admin), 200)
    await expectStatus(client.post(`/api/webtoons/${active.id}/restore`).loginAs(admin), 200)
    await expectStatus(client.delete(`/api/trash/${trashed.id}`).loginAs(admin), 204)
    assert.isNull(await Webtoon.find(trashed.id))
  })

  test('peut envoyer la couverture d une fiche ancienne ou sans auteur', async ({ client }) => {
    const admin = await adminUser()
    const old = await createWebtoon('Brisevent Vieux')
    await db
      .from('webtoons')
      .where('id', old.id)
      .update({ created_at: DateTime.now().minus({ days: 30 }).toJSDate() })

    const response = await client
      .post(`/api/webtoons/${old.id}/cover`)
      .file('cover', await png(), { filename: 'c.png' })
      .loginAs(admin)
    response.assertStatus(200)
  })
})

test.group('Droits du catalogue - couverture du createur', (group) => {
  isolate(group)

  async function createdBy(client: ApiClient, user: User) {
    const response = await client
      .post('/api/webtoons')
      .json({ title: 'Brisevent Createur', author: 'Lectrice' })
      .loginAs(user)
    response.assertStatus(201)
    return response.body().id as string
  }

  test('le createur envoie sa couverture juste apres la creation', async ({ client, assert }) => {
    const reader = await createUser('lectrice.brisevent')
    const id = await createdBy(client, reader)

    const response = await client
      .post(`/api/webtoons/${id}/cover`)
      .file('cover', await png(), { filename: 'c.png' })
      .loginAs(reader)

    response.assertStatus(200)
    assert.match(response.body().coverUrl, /^\/api\/covers\/[0-9a-f-]+\.webp$/)
  })

  test('apres la fenetre de 15 minutes : 403', async ({ client, assert }) => {
    const reader = await createUser('lectrice.brisevent')
    const id = await createdBy(client, reader)
    await db
      .from('webtoons')
      .where('id', id)
      .update({
        created_at: DateTime.now().minus(CREATOR_COVER_WINDOW).minus({ seconds: 5 }).toJSDate(),
      })

    const response = await client
      .post(`/api/webtoons/${id}/cover`)
      .file('cover', await png(), { filename: 'c.png' })
      .loginAs(reader)

    response.assertStatus(403)
    const stored = await Webtoon.findOrFail(id)
    assert.isNull(stored.coverUrl)
    assert.lengthOf(await readdir(dir), 0)
  })

  test('juste avant la fin de la fenetre : 200', async ({ client }) => {
    const reader = await createUser('lectrice.brisevent')
    const id = await createdBy(client, reader)
    await db
      .from('webtoons')
      .where('id', id)
      .update({
        created_at: DateTime.now().minus(CREATOR_COVER_WINDOW).plus({ minutes: 1 }).toJSDate(),
      })

    const response = await client
      .post(`/api/webtoons/${id}/cover`)
      .file('cover', await png(), { filename: 'c.png' })
      .loginAs(reader)
    response.assertStatus(200)
  })

  test('un autre compte, meme dans la fenetre : 403', async ({ client, assert }) => {
    const reader = await createUser('lectrice.brisevent')
    const other = await createUser('autre.brisevent')
    const id = await createdBy(client, reader)

    const response = await client
      .post(`/api/webtoons/${id}/cover`)
      .file('cover', await png(), { filename: 'c.png' })
      .loginAs(other)

    response.assertStatus(403)
    const stored = await Webtoon.findOrFail(id)
    assert.isNull(stored.coverUrl)
  })

  test('fiche sans auteur (avant l etape 25) : 403 pour un non admin', async ({ client }) => {
    const reader = await createUser('lectrice.brisevent')
    const legacy = await createWebtoon('Brisevent Ancienne Fiche')

    const response = await client
      .post(`/api/webtoons/${legacy.id}/cover`)
      .file('cover', await png(), { filename: 'c.png' })
      .loginAs(reader)
    response.assertStatus(403)
  })

  test('le createur ne peut pas retirer sa couverture (admin seulement)', async ({ client }) => {
    const reader = await createUser('lectrice.brisevent')
    const id = await createdBy(client, reader)
    const response = await client.delete(`/api/webtoons/${id}/cover`).loginAs(reader)
    response.assertStatus(403)
  })

  test('webtoon inconnu : 404, meme pour un non admin', async ({ client }) => {
    const reader = await createUser('lectrice.brisevent')
    const response = await client
      .post('/api/webtoons/00000000-0000-4000-8000-000000000000/cover')
      .file('cover', await png(), { filename: 'c.png' })
      .loginAs(reader)
    response.assertStatus(404)
  })
})

test.group('Titre en corbeille', (group) => {
  isolate(group)

  test('un membre ne peut pas le recreer, l admin oui', async ({ client }) => {
    const reader = await createUser('brisevent-lectrice')
    const trashed = await Webtoon.create({
      title: 'Brisevent Corbeille',
      author: 'Auteur',
      deletedAt: DateTime.now(),
    })
    await trashed
      .related('alternativeTitles')
      .create({ title: 'Brisevent Autre Nom', language: 'en' })

    for (const title of ['brisevent corbeille', 'Brisevent autre nom']) {
      const response = await client
        .post('/api/webtoons')
        .loginAs(reader)
        .json({ title, author: 'Auteur' })
      response.assertStatus(422)
      response.assertBodyContains({ errors: [{ field: 'title', rule: 'trashed' }] })
    }
    const created = await client
      .post('/api/webtoons')
      .loginAs(await adminUser())
      .json({ title: 'Brisevent Corbeille', author: 'Auteur' })
    created.assertStatus(201)
  })
})
