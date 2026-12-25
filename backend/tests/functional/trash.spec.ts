import { test } from '@japa/runner'
import type { ApiResponse } from '@japa/api-client'
import type { Group } from '@japa/runner/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Genre from '#models/genre'
import ReadingLog from '#models/reading_log'
import Tag from '#models/tag'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import WebtoonTitle from '#models/webtoon_title'
import { testUser } from '#tests/helpers/auth'
import { purgeExpiredTrash, TRASH_RETENTION_DAYS } from '#services/trash'

/**
 * Corbeille (roadmap etape 19). Chaque test tourne dans une transaction
 * globale annulee a la fin et commence avec une liste et une corbeille
 * vides : les attentes sont des valeurs exactes.
 * Mots inventes (Quorbelin...) : aucune collision avec d'autres donnees.
 */
function isolateEachTest(group: Group) {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
  group.each.setup(async () => {
    const user = await testUser()
    await UserWebtoon.query().where('userId', user.id).delete()
    await Tag.query().where('userId', user.id).delete()
    await Webtoon.query().whereNotNull('deleted_at').delete()
  })
}

/** Webtoon (genre romance) dans la liste : 12 chapitres en 2 progressions, note 8, un tag. */
async function createListedWebtoon(title: string) {
  const user = await testUser()
  const romance = await Genre.findByOrFail('slug', 'romance')
  const webtoon = await Webtoon.create({ title, author: 'Test', chaptersTotal: 40 })
  await webtoon.related('genres').attach([romance.id])
  await webtoon.related('alternativeTitles').create({ title: `${title} Alt`, language: 'en' })
  const entry = await UserWebtoon.create({
    userId: user.id,
    webtoonId: webtoon.id,
    status: 'reading',
    chaptersRead: 0,
    rating: 8,
  })
  for (const chapters of [5, 12]) {
    await ReadingLog.create({
      userWebtoonId: entry.id,
      chaptersBefore: entry.chaptersRead,
      chaptersAfter: chapters,
    })
    entry.chaptersRead = chapters
    await entry.save()
  }
  const tag = await Tag.create({ userId: user.id, name: `${title} tag`, color: 'rose' })
  await entry.related('tags').attach([tag.id])
  return { webtoon, entry, tag }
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

async function trashAt(webtoon: Webtoon, deletedAt: DateTime) {
  webtoon.deletedAt = deletedAt
  await webtoon.save()
}

test.group('Corbeille - suppression douce', (group) => {
  isolateEachTest(group)

  test('DELETE /api/webtoons/:id met en corbeille (204) sans rien supprimer', async ({
    client,
    assert,
  }) => {
    const { webtoon, entry } = await createListedWebtoon('Quorbelin Un')

    const response = await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    response.assertStatus(204)

    const stored = await Webtoon.findOrFail(webtoon.id)
    assert.isNotNull(stored.deletedAt)
    assert.isNotNull(await UserWebtoon.find(entry.id))
    assert.lengthOf(await ReadingLog.query().where('userWebtoonId', entry.id), 2)
    assert.lengthOf(await WebtoonTitle.query().where('webtoonId', webtoon.id), 1)
  })

  test('un webtoon en corbeille disparait du catalogue et de la fiche (404)', async ({
    client,
    assert,
  }) => {
    const { webtoon } = await createListedWebtoon('Quorbelin Deux')
    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())

    const list = await client
      .get('/api/catalogue')
      .qs({ q: 'Quorbelin' })
      .loginAs(await testUser())
    list.assertStatus(200)
    assert.notInclude(
      (list.body().data as { id: string }[]).map((item) => item.id),
      webtoon.id
    )
    await expectStatus(client.get(`/api/webtoons/${webtoon.id}`).loginAs(await testUser()), 404)
    await expectStatus(
      client
        .put(`/api/webtoons/${webtoon.id}`)
        .loginAs(await testUser())
        .json({ title: 'Quorbelin X', author: 'T' }),
      404
    )
    // Deja en corbeille : 404, comme un id inconnu.
    await expectStatus(client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser()), 404)
  })

  test('les entrees du webtoon sont masquees de la liste et inaccessibles (404)', async ({
    client,
    assert,
  }) => {
    const { webtoon, entry } = await createListedWebtoon('Quorbelin Trois')
    const kept = await createListedWebtoon('Quorbelin Trois Bis')
    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())

    const list = await client.get('/api/user/list').loginAs(await testUser())
    list.assertStatus(200)
    assert.deepEqual(
      (list.body() as { id: string }[]).map((item) => item.id),
      [kept.entry.id]
    )

    await expectStatus(
      client
        .put(`/api/user/list/${entry.id}`)
        .loginAs(await testUser())
        .json({ rating: 2 }),
      404
    )
    await expectStatus(
      client
        .patch(`/api/user/list/${entry.id}/progress`)
        .loginAs(await testUser())
        .json({ chaptersRead: 13 }),
      404
    )
    await expectStatus(
      client.get(`/api/user/list/${entry.id}/history`).loginAs(await testUser()),
      404
    )
    await expectStatus(client.delete(`/api/user/list/${entry.id}`).loginAs(await testUser()), 404)
    // Rien n'a bouge.
    const stored = await UserWebtoon.findOrFail(entry.id)
    assert.equal(stored.chaptersRead, 12)
    assert.equal(stored.rating, 8)
  })

  test('to-read-this-week ignore les webtoons en corbeille', async ({ client, assert }) => {
    const user = await testUser()
    const yesterday = DateTime.now().setZone('Europe/Paris').minus({ days: 1 }).weekday - 1
    const webtoon = await Webtoon.create({
      title: 'Quorbelin Semaine',
      author: 'Test',
      chaptersTotal: 10,
      publicationStatus: 'ongoing',
      releaseDay: yesterday,
      releaseFrequency: 'weekly',
    })
    const entry = await UserWebtoon.create({
      userId: user.id,
      webtoonId: webtoon.id,
      status: 'reading',
      chaptersRead: 10,
    })
    await db
      .from('user_webtoons')
      .where('id', entry.id)
      .update({ updated_at: DateTime.now().minus({ days: 10 }).toSQL() })

    const before = await client.get('/api/user/list/to-read-this-week').loginAs(await testUser())
    assert.lengthOf(before.body(), 1)

    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    const after = await client.get('/api/user/list/to-read-this-week').loginAs(await testUser())
    after.assertStatus(200)
    assert.lengthOf(after.body(), 0)
  })

  test('POST /api/user/list refuse un webtoon en corbeille (404)', async ({ client }) => {
    const webtoon = await Webtoon.create({ title: 'Quorbelin Ajout', author: 'Test' })
    await trashAt(webtoon, DateTime.now())

    const response = await client
      .post('/api/user/list')
      .loginAs(await testUser())
      .json({ webtoonId: webtoon.id, status: 'plan_to_read' })
    response.assertStatus(404)
  })

  test('le nombre d entrees d un tag ignore les webtoons en corbeille', async ({
    client,
    assert,
  }) => {
    const { webtoon, entry, tag } = await createListedWebtoon('Quorbelin Tag')
    const other = await createListedWebtoon('Quorbelin Tag Bis')
    await other.entry.related('tags').attach([tag.id])
    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())

    const index = await client.get('/api/user/tags').loginAs(await testUser())
    const found = (index.body() as { id: string; entriesCount: number }[]).find(
      (item) => item.id === tag.id
    )
    assert.equal(found?.entriesCount, 1)

    const update = await client
      .put(`/api/user/tags/${tag.id}`)
      .loginAs(await testUser())
      .json({ color: 'blue' })
    update.assertStatus(200)
    assert.equal(update.body().entriesCount, 1)
    // L'association reste en base pour la restauration.
    await entry.load('tags')
    assert.lengthOf(entry.tags, 1)
  })
})

test.group('Corbeille - statistiques', (group) => {
  isolateEachTest(group)

  test('GET /api/stats ignore les entrees des webtoons en corbeille', async ({
    client,
    assert,
  }) => {
    const { webtoon } = await createListedWebtoon('Quorbelin Stats')
    const before = await client.get('/api/stats').loginAs(await testUser())
    assert.equal(before.body().totalWebtoons, 1)

    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    const response = await client.get('/api/stats').loginAs(await testUser())
    response.assertStatus(200)
    assert.deepEqual(response.body(), {
      totalWebtoons: 0,
      totalChaptersRead: 0,
      byStatus: { reading: 0, completed: 0, on_hold: 0, dropped: 0, plan_to_read: 0 },
      topGenres: [],
      topRated: [],
      distinctGenres: 0,
    })
  })

  test('GET /api/stats/activity ignore le journal des webtoons en corbeille', async ({
    client,
    assert,
  }) => {
    const { webtoon } = await createListedWebtoon('Quorbelin Activite')
    const before = await client.get('/api/stats/activity').loginAs(await testUser())
    assert.equal(before.body().totalChapters, 12)
    assert.equal(before.body().chaptersThisMonth, 12)
    assert.equal(before.body().longestStreak, 1)

    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    const after = await client.get('/api/stats/activity').loginAs(await testUser())
    after.assertStatus(200)
    assert.deepEqual(after.body().days, [])
    assert.equal(after.body().totalChapters, 0)
    assert.equal(after.body().chaptersThisMonth, 0)
    assert.equal(after.body().currentStreak, 0)
    assert.equal(after.body().longestStreak, 0)
  })
})

test.group('Corbeille - titres et anti-doublon', (group) => {
  isolateEachTest(group)

  test('un titre en corbeille peut etre recree, principal ou alternatif', async ({ client }) => {
    const { webtoon } = await createListedWebtoon('Quorbelin Titre')
    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())

    const response = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({
        title: 'Quorbelin Titre',
        author: 'Test',
        alternativeTitles: [{ title: 'Quorbelin Titre Alt', language: 'en' }],
      })
    response.assertStatus(201)
  })

  test('check-duplicate ignore les webtoons en corbeille', async ({ client, assert }) => {
    const { webtoon } = await createListedWebtoon('Quorbelin Doublon')
    const before = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: 'quorbelin doublon' })
    assert.lengthOf(before.body(), 1)

    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    for (const title of ['quorbelin doublon', 'Quorbelin Doublon Alt']) {
      const after = await client
        .get('/api/webtoons/check-duplicate')
        .loginAs(await testUser())
        .qs({ title })
      after.assertStatus(200)
      assert.lengthOf(after.body(), 0)
    }
  })
})

test.group('Corbeille - liste, restauration, suppression definitive', (group) => {
  isolateEachTest(group)

  test('GET /api/trash liste les webtoons supprimes, plus recents d abord', async ({
    client,
    assert,
  }) => {
    const older = await Webtoon.create({ title: 'Quorbelin Ancien', author: 'Test' })
    const newer = await Webtoon.create({ title: 'Quorbelin Recent', author: 'Test' })
    await Webtoon.create({ title: 'Quorbelin Actif', author: 'Test' })
    const olderAt = DateTime.now().minus({ days: 3 }).startOf('second')
    await trashAt(older, olderAt)
    await trashAt(newer, DateTime.now().minus({ hours: 1 }))

    const response = await client.get('/api/trash').loginAs(await testUser())
    response.assertStatus(200)
    const body = response.body() as { id: string; deletedAt: string; purgeAt: string }[]
    assert.deepEqual(
      body.map((item) => item.id),
      [newer.id, older.id]
    )
    assert.equal(DateTime.fromISO(body[1].deletedAt).toMillis(), olderAt.toMillis())
    assert.equal(
      DateTime.fromISO(body[1].purgeAt).toMillis(),
      olderAt.plus({ days: TRASH_RETENTION_DAYS }).toMillis()
    )
  })

  test('restaurer remet liste, progression, note, historique et tags a l identique', async ({
    client,
    assert,
  }) => {
    const { webtoon, entry, tag } = await createListedWebtoon('Quorbelin Retour')
    const listBefore = await bodyOf(client.get('/api/user/list').loginAs(await testUser()))
    const historyBefore = await bodyOf(
      client.get(`/api/user/list/${entry.id}/history`).loginAs(await testUser())
    )
    const statsBefore = await bodyOf(client.get('/api/stats').loginAs(await testUser()))

    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    const response = await client
      .post(`/api/webtoons/${webtoon.id}/restore`)
      .loginAs(await testUser())
    response.assertStatus(200)
    assert.isNull(response.body().deletedAt)
    assert.lengthOf(response.body().alternativeTitles, 1)

    const listAfter = await bodyOf(client.get('/api/user/list').loginAs(await testUser()))
    assert.deepEqual(listAfter, listBefore)
    assert.equal(listAfter[0].chaptersRead, 12)
    assert.equal(listAfter[0].rating, 8)
    assert.deepEqual(
      listAfter[0].tags.map((item: { id: string }) => item.id),
      [tag.id]
    )
    assert.deepEqual(
      await bodyOf(client.get(`/api/user/list/${entry.id}/history`).loginAs(await testUser())),
      historyBefore
    )
    assert.deepEqual(await bodyOf(client.get('/api/stats').loginAs(await testUser())), statsBefore)
    await expectStatus(client.get(`/api/webtoons/${webtoon.id}`).loginAs(await testUser()), 200)
  })

  test('restaurer un webtoon absent de la corbeille renvoie 404', async ({ client }) => {
    const active = await Webtoon.create({ title: 'Quorbelin Pas Supprime', author: 'Test' })
    await expectStatus(
      client.post(`/api/webtoons/${active.id}/restore`).loginAs(await testUser()),
      404
    )
    await expectStatus(
      client
        .post('/api/webtoons/00000000-0000-0000-0000-000000000000/restore')
        .loginAs(await testUser()),
      404
    )
  })

  test('restauration refusee (409) si le titre a ete repris entre-temps', async ({
    client,
    assert,
  }) => {
    const webtoon = await Webtoon.create({ title: 'Quorbelin Repris', author: 'Test' })
    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    // Meme titre une fois normalise (casse, accent).
    await Webtoon.create({ title: 'quorbelin REPRÎS', author: 'Autre' })

    const response = await client
      .post(`/api/webtoons/${webtoon.id}/restore`)
      .loginAs(await testUser())
    response.assertStatus(409)
    assert.include(response.body().errors[0].message, 'Quorbelin Repris')
    const stored = await Webtoon.findOrFail(webtoon.id)
    assert.isNotNull(stored.deletedAt)
  })

  test('restauration refusee (409) si un titre alternatif a ete repris', async ({
    client,
    assert,
  }) => {
    const { webtoon } = await createListedWebtoon('Quorbelin Alterne')
    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    const other = await Webtoon.create({ title: 'Quorbelin Autre', author: 'Test' })
    await other.related('alternativeTitles').create({
      title: 'Quorbelin Alterne Alt',
      language: 'fr',
    })

    const response = await client
      .post(`/api/webtoons/${webtoon.id}/restore`)
      .loginAs(await testUser())
    response.assertStatus(409)
    assert.include(response.body().errors[0].message, 'Quorbelin Alterne Alt')
  })

  test('DELETE /api/trash/:id supprime definitivement, en cascade (204)', async ({
    client,
    assert,
  }) => {
    const { webtoon, entry, tag } = await createListedWebtoon('Quorbelin Fin')
    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())

    const response = await client.delete(`/api/trash/${webtoon.id}`).loginAs(await testUser())
    response.assertStatus(204)
    assert.isNull(await Webtoon.find(webtoon.id))
    assert.isNull(await UserWebtoon.find(entry.id))
    assert.lengthOf(await ReadingLog.query().where('userWebtoonId', entry.id), 0)
    assert.lengthOf(await WebtoonTitle.query().where('webtoonId', webtoon.id), 0)
    // Le tag lui-meme survit : il appartient a l'utilisateur.
    assert.isNotNull(await Tag.find(tag.id))
    await expectStatus(
      client.post(`/api/webtoons/${webtoon.id}/restore`).loginAs(await testUser()),
      404
    )
  })

  test('DELETE /api/trash/:id refuse un webtoon actif ou inconnu (404)', async ({
    client,
    assert,
  }) => {
    const active = await Webtoon.create({ title: 'Quorbelin Actif Bis', author: 'Test' })
    await expectStatus(client.delete(`/api/trash/${active.id}`).loginAs(await testUser()), 404)
    assert.isNotNull(await Webtoon.find(active.id))
    await expectStatus(
      client.delete('/api/trash/00000000-0000-0000-0000-000000000000').loginAs(await testUser()),
      404
    )
    await expectStatus(client.delete('/api/trash/abc').loginAs(await testUser()), 404)
  })
})

test.group('Corbeille - purge automatique', (group) => {
  isolateEachTest(group)

  test('purgeExpiredTrash supprime les elements de 30 jours ou plus', async ({ assert }) => {
    const now = DateTime.fromISO('2026-12-31T12:00:00Z')
    const expired = await Webtoon.create({ title: 'Quorbelin Expire', author: 'Test' })
    const limit = await Webtoon.create({ title: 'Quorbelin Limite', author: 'Test' })
    const recent = await Webtoon.create({ title: 'Quorbelin Garde', author: 'Test' })
    const active = await Webtoon.create({ title: 'Quorbelin Vivant', author: 'Test' })
    await trashAt(expired, now.minus({ days: 45 }))
    await trashAt(limit, now.minus({ days: TRASH_RETENTION_DAYS }))
    await trashAt(recent, now.minus({ days: TRASH_RETENTION_DAYS - 1 }))

    assert.equal(await purgeExpiredTrash(now), 2)
    assert.isNull(await Webtoon.find(expired.id))
    assert.isNull(await Webtoon.find(limit.id))
    assert.isNotNull(await Webtoon.find(recent.id))
    assert.isNotNull(await Webtoon.find(active.id))
  })

  test('GET /api/trash purge les elements expires avant de lister', async ({ client, assert }) => {
    const { webtoon, entry } = await createListedWebtoon('Quorbelin Perime')
    const kept = await Webtoon.create({ title: 'Quorbelin Pas Perime', author: 'Test' })
    await trashAt(webtoon, DateTime.now().minus({ days: TRASH_RETENTION_DAYS + 1 }))
    await trashAt(kept, DateTime.now().minus({ days: 1 }))

    const response = await client.get('/api/trash').loginAs(await testUser())
    response.assertStatus(200)
    assert.deepEqual(
      (response.body() as { id: string }[]).map((item) => item.id),
      [kept.id]
    )
    assert.isNull(await Webtoon.find(webtoon.id))
    assert.isNull(await UserWebtoon.find(entry.id))
  })
})
