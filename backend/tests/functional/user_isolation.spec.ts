import { test } from '@japa/runner'
import type { Group } from '@japa/runner/core'
import type { ApiResponse } from '@japa/api-client'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'
import Genre from '#models/genre'
import ReadingLog from '#models/reading_log'
import Tag from '#models/tag'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { adminUser, createUser } from '#tests/helpers/auth'
import { RESTORE_REQUIRES_ADMIN_MESSAGE } from '#services/data_import'

/**
 * Isolation des donnees par utilisateur (roadmap etape 25). Deux lectrices
 * ('user') partagent le meme catalogue ; chacune a sa liste, son
 * historique et ses tags. Pour CHAQUE endpoint utilisateur : aucune fuite
 * croisee. L'id d'une donnee d'autrui repond 404 (jamais 403 : rien n'est
 * revele de son existence).
 *
 * Transaction globale annulee a chaque test : les comptes crees
 * disparaissent avec elle. Mots inventes (Cendrelune, Vifargent...) :
 * aucune collision avec d'autres donnees.
 */
function isolate(group: Group) {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
}

async function expectStatus(request: PromiseLike<ApiResponse>, status: number) {
  const response = await request
  response.assertStatus(status)
  return response
}

async function bodyOf(request: PromiseLike<ApiResponse>) {
  const response = await request
  return response.body()
}

async function textOf(request: PromiseLike<ApiResponse>) {
  const response = await request
  return response.text()
}

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

/**
 * Entree de liste complete : webtoon hebdomadaire (lundi) lu a jour, deux
 * progressions anciennes (nouveau chapitre probable), note, tag.
 */
async function listed(user: User, webtoon: Webtoon, chapters: number, tagName: string) {
  const entry = await UserWebtoon.create({
    userId: user.id,
    webtoonId: webtoon.id,
    status: 'reading',
    chaptersRead: 0,
    rating: chapters / 2,
  })
  const old = DateTime.now().minus({ days: 20 })
  for (const after of [Math.floor(chapters / 2), chapters]) {
    const log = await ReadingLog.create({
      userWebtoonId: entry.id,
      chaptersBefore: entry.chaptersRead,
      chaptersAfter: after,
    })
    await db.from('reading_logs').where('id', log.id).update({ created_at: old.toJSDate() })
    entry.chaptersRead = after
    await entry.save()
  }
  const tag = await Tag.create({ userId: user.id, name: tagName, color: 'rose' })
  await entry.related('tags').attach([tag.id])
  return { entry, tag }
}

async function world() {
  const alice = await createUser('alice.cendrelune')
  const bruno = await createUser('bruno.cendrelune')
  const romance = await Genre.findByOrFail('slug', 'romance')
  const action = await Genre.findByOrFail('slug', 'action')

  // Webtoon partage, lu par les deux, et un webtoon par lectrice.
  const shared = await Webtoon.create({
    title: 'Cendrelune Partage',
    author: 'Test',
    chaptersTotal: 50,
    releaseDay: 0,
    releaseFrequency: 'weekly',
  })
  await shared.related('genres').attach([romance.id])
  const aliceOnly = await Webtoon.create({
    title: 'Cendrelune Alice',
    author: 'Test',
    chaptersTotal: 10,
    releaseDay: 0,
    releaseFrequency: 'weekly',
  })
  await aliceOnly.related('genres').attach([romance.id])
  const brunoOnly = await Webtoon.create({ title: 'Cendrelune Bruno', author: 'Test' })
  await brunoOnly.related('genres').attach([action.id])

  const a1 = await listed(alice, shared, 50, 'Coup de coeur')
  const a2 = await listed(alice, aliceOnly, 10, 'Alice seulement')
  const b1 = await listed(bruno, shared, 4, 'Coup de coeur')
  const b2 = await listed(bruno, brunoOnly, 6, 'Bruno seulement')
  return { alice, bruno, shared, aliceOnly, brunoOnly, a1, a2, b1, b2 }
}

type World = Awaited<ReturnType<typeof world>>

/** Etat complet des donnees d'Alice, pour verifier qu'une requete de Bruno n'y touche pas. */
async function snapshotOf(user: User) {
  const entries = await db
    .from('user_webtoons')
    .where('user_id', user.id)
    .orderBy('id')
    .select('id', 'status', 'chapters_read', 'rating', 'comment', 'personal_link', 'updated_at')
  const tags = await db.from('tags').where('user_id', user.id).orderBy('id').select('id', 'name')
  const logs = await db
    .from('reading_logs')
    .join('user_webtoons', 'user_webtoons.id', 'reading_logs.user_webtoon_id')
    .where('user_webtoons.user_id', user.id)
    .count('* as total')
  const links = await db
    .from('user_webtoon_tags')
    .join('tags', 'tags.id', 'user_webtoon_tags.tag_id')
    .where('tags.user_id', user.id)
    .count('* as total')
  return { entries, tags, logs: Number(logs[0].total), links: Number(links[0].total) }
}

test.group('Isolation - liste de lecture', (group) => {
  isolate(group)

  test('GET /api/user/list : chacune ne voit que ses entrees', async ({ client, assert }) => {
    const w = await world()

    const alice = await bodyOf(client.get('/api/user/list').loginAs(w.alice))
    const bruno = await bodyOf(client.get('/api/user/list').loginAs(w.bruno))

    assert.sameMembers(
      alice.map((entry: { id: string }) => entry.id),
      [w.a1.entry.id, w.a2.entry.id]
    )
    assert.sameMembers(
      bruno.map((entry: { id: string }) => entry.id),
      [w.b1.entry.id, w.b2.entry.id]
    )
    for (const entry of alice) assert.equal(entry.userId, w.alice.id)
    // Meme webtoon partage, progression propre a chacune.
    const aliceShared = alice.find((e: { webtoonId: string }) => e.webtoonId === w.shared.id)
    const brunoShared = bruno.find((e: { webtoonId: string }) => e.webtoonId === w.shared.id)
    assert.equal(aliceShared.chaptersRead, 50)
    assert.equal(brunoShared.chaptersRead, 4)
    assert.deepEqual(
      aliceShared.tags.map((t: { id: string }) => t.id),
      [w.a1.tag.id]
    )
  })

  test('GET /api/user/list/to-read-this-week : seulement ses entrees', async ({
    client,
    assert,
  }) => {
    const w = await world()

    const alice = await bodyOf(client.get('/api/user/list/to-read-this-week').loginAs(w.alice))
    const bruno = await bodyOf(client.get('/api/user/list/to-read-this-week').loginAs(w.bruno))

    // Alice est a jour de ses deux series hebdomadaires ; Bruno de la sienne
    // n'est pas a jour (4 / 50) et sa seconde n'a pas de rythme connu.
    assert.sameMembers(
      alice.map((entry: { id: string }) => entry.id),
      [w.a1.entry.id, w.a2.entry.id]
    )
    assert.lengthOf(bruno, 0)
  })

  test('POST /api/user/list : le meme webtoon dans deux listes, sans conflit', async ({
    client,
    assert,
  }) => {
    const w = await world()

    const response = await client
      .post('/api/user/list')
      .json({ webtoonId: w.aliceOnly.id, status: 'plan_to_read' })
      .loginAs(w.bruno)

    response.assertStatus(201)
    assert.equal(response.body().userId, w.bruno.id)
    const aliceEntry = await UserWebtoon.findOrFail(w.a2.entry.id)
    assert.equal(aliceEntry.chaptersRead, 10)
  })

  test('POST /api/user/list : les tags d autrui sont refuses (422)', async ({ client }) => {
    const w = await world()
    const response = await client
      .post('/api/user/list')
      .json({ webtoonId: w.aliceOnly.id, status: 'reading', tagIds: [w.a2.tag.id] })
      .loginAs(w.bruno)
    response.assertStatus(422)
  })

  test('ecritures sur l entree d autrui : 404, rien ne change', async ({ client, assert }) => {
    const w = await world()
    const before = await snapshotOf(w.alice)
    const id = w.a1.entry.id

    const responses = [
      await client.put(`/api/user/list/${id}`).json({ status: 'dropped' }).loginAs(w.bruno),
      await client.put(`/api/user/list/${id}`).json({ tagIds: [] }).loginAs(w.bruno),
      await client
        .patch(`/api/user/list/${id}/progress`)
        .json({ chaptersRead: 1 })
        .loginAs(w.bruno),
      await client.delete(`/api/user/list/${id}`).loginAs(w.bruno),
    ]

    for (const response of responses) response.assertStatus(404)
    assert.deepEqual(await snapshotOf(w.alice), before)
  })

  test('PUT /api/user/list/:id : ses tags seulement, meme sur sa propre entree', async ({
    client,
  }) => {
    const w = await world()
    const response = await client
      .put(`/api/user/list/${w.b1.entry.id}`)
      .json({ tagIds: [w.a1.tag.id] })
      .loginAs(w.bruno)
    response.assertStatus(422)
  })

  test('GET /api/user/list/:id/history : 404 pour l entree d autrui', async ({
    client,
    assert,
  }) => {
    const w = await world()

    await expectStatus(client.get(`/api/user/list/${w.a1.entry.id}/history`).loginAs(w.bruno), 404)
    const own = await client.get(`/api/user/list/${w.a1.entry.id}/history`).loginAs(w.alice)
    own.assertStatus(200)
    assert.lengthOf(own.body().data, 2)
  })

  test('un id inconnu et l id d autrui repondent la meme 404', async ({ client, assert }) => {
    const w = await world()
    const unknown = await client.get(`/api/user/list/${UNKNOWN_ID}/history`).loginAs(w.bruno)
    const foreign = await client.get(`/api/user/list/${w.a1.entry.id}/history`).loginAs(w.bruno)
    unknown.assertStatus(404)
    foreign.assertStatus(404)
    assert.deepEqual(foreign.body(), unknown.body())
  })

  test('l admin n a aucun acces aux listes des autres (404)', async ({ client, assert }) => {
    const w = await world()
    const admin = await adminUser()

    await expectStatus(client.get(`/api/user/list/${w.a1.entry.id}/history`).loginAs(admin), 404)
    await expectStatus(client.delete(`/api/user/list/${w.a1.entry.id}`).loginAs(admin), 404)
    const list = await bodyOf(client.get('/api/user/list').loginAs(admin))
    const ids = list.map((entry: { id: string }) => entry.id)
    assert.notInclude(ids, w.a1.entry.id)
    assert.notInclude(ids, w.b1.entry.id)
  })
})

test.group('Isolation - catalogue partage', (group) => {
  isolate(group)

  test('lien personnel : visible de son auteur seul, efface par null', async ({
    client,
    assert,
  }) => {
    const w = await world()
    const secret = 'https://lecture.test/secret'
    const entryUrl = `/api/user/list/${w.a1.entry.id}`
    const saved = await client.put(entryUrl).json({ personalLink: secret }).loginAs(w.alice)
    saved.assertStatus(200)
    assert.equal(saved.body().personalLink, secret)

    const admin = await adminUser()
    for (const [url, user] of [
      ['/api/user/list', w.bruno],
      ['/api/user/list', admin],
      ['/api/catalogue', w.bruno],
      [`/api/webtoons/${w.shared.id}`, w.alice],
      ['/api/user/export', w.bruno],
      ['/api/reading-sites', w.bruno],
    ] as const) {
      assert.notInclude(await textOf(client.get(url).loginAs(user)), 'lecture.test', url)
    }
    assert.notInclude(await textOf(client.get('/api/catalogue')), 'lecture.test')

    const stolen = await client.put(entryUrl).json({ personalLink: null }).loginAs(w.bruno)
    stolen.assertStatus(404)
    const unsafe = await client
      .put(entryUrl)
      .json({ personalLink: 'javascript:alert(1)' })
      .loginAs(w.alice)
    unsafe.assertStatus(422)
    const cleared = await client.put(entryUrl).json({ personalLink: null }).loginAs(w.alice)
    assert.isNull(cleared.body().personalLink)
  })

  test('GET /api/catalogue et /api/webtoons/:id : aucune donnee de liste', async ({
    client,
    assert,
  }) => {
    const w = await world()

    const detail = await client.get(`/api/webtoons/${w.shared.id}`).loginAs(w.bruno)
    detail.assertStatus(200)
    assert.sameMembers(Object.keys(detail.body()), [
      'id',
      'title',
      'author',
      'descriptionFr',
      'descriptionFrBySite',
      'descriptionEn',
      'mangaupdatesId',
      'mangadexId',
      'coverUrl',
      'chaptersTotal',
      'links',
      'artist',
      'originCountry',
      'releaseStart',
      'releaseEnd',
      'latestChapterFr',
      'latestChapterEn',
      'publicationStatus',
      'releaseDay',
      'releaseFrequency',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'genres',
      'alternativeTitles',
    ])
    const { data: catalogue } = await bodyOf(client.get('/api/catalogue').loginAs(w.bruno))
    const shared = catalogue.find((webtoon: { id: string }) => webtoon.id === w.shared.id)
    assert.notProperty(shared, 'userWebtoons')
    assert.notProperty(shared, 'createdBy')
    // Le catalogue est partage : Bruno voit aussi le webtoon d'Alice.
    assert.isDefined(catalogue.find((webtoon: { id: string }) => webtoon.id === w.aliceOnly.id))
  })
})

test.group('Isolation - tags', (group) => {
  isolate(group)

  test('GET /api/user/tags : ses tags et ses comptes d entrees', async ({ client, assert }) => {
    const w = await world()

    const alice = await bodyOf(client.get('/api/user/tags').loginAs(w.alice))
    const bruno = await bodyOf(client.get('/api/user/tags').loginAs(w.bruno))

    assert.sameMembers(
      alice.map((tag: { id: string }) => tag.id),
      [w.a1.tag.id, w.a2.tag.id]
    )
    assert.sameMembers(
      bruno.map((tag: { id: string }) => tag.id),
      [w.b1.tag.id, w.b2.tag.id]
    )
    for (const tag of [...alice, ...bruno]) assert.equal(tag.entriesCount, 1)
  })

  test('meme nom de tag chez deux comptes : autorise', async ({ client, assert }) => {
    const w = await world()
    const response = await client
      .post('/api/user/tags')
      .json({ name: 'Alice seulement', color: 'blue' })
      .loginAs(w.bruno)
    response.assertStatus(201)
    assert.equal(response.body().userId, w.bruno.id)
  })

  test('PUT et DELETE du tag d autrui : 404, rien ne change', async ({ client, assert }) => {
    const w = await world()
    const before = await snapshotOf(w.alice)

    await expectStatus(
      client.put(`/api/user/tags/${w.a1.tag.id}`).json({ name: 'Vole' }).loginAs(w.bruno),
      404
    )
    await expectStatus(client.delete(`/api/user/tags/${w.a1.tag.id}`).loginAs(w.bruno), 404)

    assert.deepEqual(await snapshotOf(w.alice), before)
  })
})

test.group('Isolation - statistiques', (group) => {
  isolate(group)

  test('GET /api/stats : chiffres separes', async ({ client, assert }) => {
    const w = await world()

    const alice = await bodyOf(client.get('/api/stats').loginAs(w.alice))
    const bruno = await bodyOf(client.get('/api/stats').loginAs(w.bruno))

    assert.equal(alice.totalWebtoons, 2)
    assert.equal(alice.totalChaptersRead, 60)
    assert.equal(bruno.totalWebtoons, 2)
    assert.equal(bruno.totalChaptersRead, 10)
    assert.deepEqual(
      alice.topGenres.map((g: { slug: string }) => g.slug),
      ['romance']
    )
    assert.sameMembers(
      bruno.topGenres.map((g: { slug: string }) => g.slug),
      ['romance', 'action']
    )
    assert.sameMembers(
      alice.topRated.map((e: { id: string }) => e.id),
      [w.a1.entry.id, w.a2.entry.id]
    )
  })

  test('GET /api/stats/activity : jours et totaux separes', async ({ client, assert }) => {
    const w = await world()
    const day = DateTime.now().minus({ days: 20 }).setZone('Europe/Paris').toISODate()!
    const qs = { from: day, to: day }

    const alice = await bodyOf(client.get('/api/stats/activity').qs(qs).loginAs(w.alice))
    const bruno = await bodyOf(client.get('/api/stats/activity').qs(qs).loginAs(w.bruno))

    assert.equal(alice.totalChapters, 60)
    assert.equal(bruno.totalChapters, 10)
    assert.equal(alice.longestStreak, 1)
    assert.equal(bruno.longestStreak, 1)
  })
})

test.group('Isolation - export et import', (group) => {
  isolate(group)

  test('GET /api/user/export : seulement ses entrees, son historique et ses tags', async ({
    client,
    assert,
  }) => {
    const w = await world()

    const json = JSON.parse(await textOf(client.get('/api/user/export').loginAs(w.bruno)))
    const titles = json.entries.map((entry: { webtoon: { title: string } }) => entry.webtoon.title)
    assert.sameMembers(titles, ['Cendrelune Partage', 'Cendrelune Bruno'])
    const shared = json.entries.find(
      (entry: { webtoon: { title: string } }) => entry.webtoon.title === 'Cendrelune Partage'
    )
    assert.equal(shared.chaptersRead, 4)
    assert.deepEqual(shared.tags, ['Coup de coeur'])
    assert.lengthOf(shared.history, 2)
    assert.sameMembers(
      json.tags.map((tag: { name: string }) => tag.name),
      ['Coup de coeur', 'Bruno seulement']
    )

    const csv = await textOf(client.get('/api/user/export').qs({ format: 'csv' }).loginAs(w.bruno))
    assert.include(csv, 'Cendrelune Bruno')
    assert.notInclude(csv, 'Cendrelune Alice')
    assert.notInclude(csv, 'Alice seulement')
  })

  test('POST /api/user/import : n ecrit que chez soi', async ({ client, assert }) => {
    const w: World = await world()
    const before = await snapshotOf(w.alice)

    const file = {
      version: 1,
      tags: [{ name: 'Alice seulement', color: 'blue' }],
      entries: [
        {
          webtoon: { title: 'Cendrelune Alice', author: 'Test' },
          status: 'reading',
          chaptersRead: 3,
          tags: ['Alice seulement'],
        },
        {
          webtoon: { title: 'Cendrelune Partage', author: 'Test' },
          status: 'reading',
          chaptersRead: 40,
          tags: ['Coup de coeur'],
        },
        {
          webtoon: { title: 'Vifargent Importe', author: 'Import' },
          status: 'plan_to_read',
          chaptersRead: 0,
        },
      ],
    }

    const response = await client
      .post('/api/user/import')
      .qs({ mode: 'apply' })
      .json(file)
      .loginAs(w.bruno)

    response.assertStatus(200)
    assert.isTrue(response.body().applied)
    // Aucune donnee d'Alice touchee, ni ses entrees, ni ses tags.
    assert.deepEqual(await snapshotOf(w.alice), before)

    const brunoEntries = await UserWebtoon.query().where('userId', w.bruno.id)
    assert.lengthOf(brunoEntries, 4)
    const sharedEntry = brunoEntries.find((entry) => entry.webtoonId === w.shared.id)!
    assert.equal(sharedEntry.chaptersRead, 40)
    // Le tag "Alice seulement" de Bruno est un tag NEUF, a lui.
    const brunoTags = await Tag.query().where('userId', w.bruno.id)
    const named = brunoTags.find((tag) => tag.name === 'Alice seulement')!
    assert.notEqual(named.id, w.a2.tag.id)
    // Fiche creee par l'import : Bruno en est l'auteur.
    const created = await Webtoon.findByOrFail('title', 'Vifargent Importe')
    assert.equal(created.createdBy, w.bruno.id)
  })

  test('import d un non admin : un webtoon en corbeille est une erreur, rien n est restaure', async ({
    client,
    assert,
  }) => {
    const w = await world()
    const trashed = await Webtoon.create({ title: 'Vifargent Corbeille', author: 'Test' })
    trashed.deletedAt = DateTime.now()
    await trashed.save()
    const file = {
      version: 1,
      entries: [
        {
          webtoon: { title: 'Vifargent Corbeille', author: 'Test' },
          status: 'reading',
          chaptersRead: 2,
        },
      ],
    }

    const preview = await client.post('/api/user/import').json(file).loginAs(w.bruno)
    preview.assertStatus(200)
    assert.deepEqual(preview.body().errors, [
      { index: 0, title: 'Vifargent Corbeille', message: RESTORE_REQUIRES_ADMIN_MESSAGE },
    ])
    assert.equal(preview.body().summary.webtoonsToRestore, 0)

    const apply = await client
      .post('/api/user/import')
      .qs({ mode: 'apply' })
      .json(file)
      .loginAs(w.bruno)
    apply.assertStatus(422)
    await trashed.refresh()
    assert.isNotNull(trashed.deletedAt)
    assert.lengthOf(await UserWebtoon.query().where('webtoonId', trashed.id), 0)
    assert.isNull(
      await Webtoon.query().where('title', 'Vifargent Corbeille').whereNull('deleted_at').first()
    )
  })

  test('import de l admin : le webtoon en corbeille est restaure', async ({ client, assert }) => {
    const admin = await adminUser()
    const trashed = await Webtoon.create({ title: 'Vifargent Corbeille', author: 'Test' })
    trashed.deletedAt = DateTime.now()
    await trashed.save()

    const apply = await client
      .post('/api/user/import')
      .qs({ mode: 'apply' })
      .json({
        version: 1,
        entries: [
          {
            webtoon: { title: 'Vifargent Corbeille', author: 'Test' },
            status: 'reading',
            chaptersRead: 2,
          },
        ],
      })
      .loginAs(admin)

    apply.assertStatus(200)
    await trashed.refresh()
    assert.isNull(trashed.deletedAt)
  })
})
