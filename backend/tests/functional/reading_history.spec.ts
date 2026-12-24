import { test } from '@japa/runner'
import type { Group } from '@japa/runner/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import ReadingLog from '#models/reading_log'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { testUser } from '#tests/helpers/auth'

const UNKNOWN_ID = '00000000-0000-0000-0000-000000000000'

/**
 * Meme isolation que user_list.spec.ts : transaction globale annulee a la
 * fin de chaque test.
 */
function isolateEachTest(group: Group) {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
}

async function createEntry(webtoon: Webtoon, chaptersRead = 0) {
  const user = await testUser()
  return UserWebtoon.create({
    userId: user.id,
    webtoonId: webtoon.id,
    status: 'reading',
    chaptersRead,
  })
}

/** Lignes du journal d'une entree, dans l'ordre d'insertion. */
async function logsOf(entryId: string) {
  const logs = await ReadingLog.query().where('userWebtoonId', entryId).orderBy('createdAt', 'asc')
  return logs.map((log) => [log.chaptersBefore, log.chaptersAfter])
}

test.group('Historique de lecture - ecriture du journal', (group) => {
  isolateEachTest(group)

  test('PATCH progress ecrit une ligne par appel qui change chaptersRead', async ({
    client,
    assert,
  }) => {
    const webtoon = await Webtoon.create({ title: 'Journal PATCH', author: 'Test' })
    const entry = await createEntry(webtoon, 10)

    await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 11 })
    await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 25 })

    assert.deepEqual(await logsOf(entry.id), [
      [10, 11],
      [11, 25],
    ])
  })

  test('aucune ligne quand la valeur envoyee est identique', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: 'Journal identique', author: 'Test' })
    const entry = await createEntry(webtoon, 7)

    const patch = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 7 })
    const put = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ chaptersRead: 7, comment: 'Sans changement de chapitre' })
    const putWithoutChapters = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ status: 'on_hold' })

    patch.assertStatus(200)
    put.assertStatus(200)
    putWithoutChapters.assertStatus(200)
    assert.deepEqual(await logsOf(entry.id), [])
  })

  test('une baisse de chapitre (correction) est tracee', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: 'Journal baisse', author: 'Test' })
    const entry = await createEntry(webtoon, 20)

    const response = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 18 })

    response.assertStatus(200)
    assert.deepEqual(await logsOf(entry.id), [[20, 18]])
  })

  test('PUT ecrit une ligne quand chaptersRead change', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: 'Journal PUT', author: 'Test' })
    const entry = await createEntry(webtoon, 3)

    const response = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ chaptersRead: 9, rating: 8 })

    response.assertStatus(200)
    assert.deepEqual(await logsOf(entry.id), [[3, 9]])
  })

  test('POST avec chaptersRead > 0 ecrit une ligne 0 -> N, rien a 0', async ({
    client,
    assert,
  }) => {
    const started = await Webtoon.create({ title: 'Journal POST commence', author: 'Test' })
    const fresh = await Webtoon.create({ title: 'Journal POST neuf', author: 'Test' })

    const withChapters = await client
      .post('/api/user/list')
      .loginAs(await testUser())
      .json({ webtoonId: started.id, status: 'reading', chaptersRead: 12 })
    const withoutChapters = await client
      .post('/api/user/list')
      .loginAs(await testUser())
      .json({ webtoonId: fresh.id, status: 'plan_to_read' })

    withChapters.assertStatus(201)
    withoutChapters.assertStatus(201)
    assert.deepEqual(await logsOf(withChapters.body().id), [[0, 12]])
    assert.deepEqual(await logsOf(withoutChapters.body().id), [])
  })

  test('aucune ligne quand la mise a jour est refusee (422)', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Journal refus',
      author: 'Test',
      chaptersTotal: 10,
      publicationStatus: 'finished',
    })
    const entry = await createEntry(webtoon, 5)

    const response = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 11 })

    response.assertStatus(422)
    assert.deepEqual(await logsOf(entry.id), [])
  })

  test('les lignes sont supprimees en cascade avec l entree', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: 'Journal cascade', author: 'Test' })
    const entry = await createEntry(webtoon, 1)
    await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 2 })
    assert.lengthOf(await logsOf(entry.id), 1)

    const response = await client.delete(`/api/user/list/${entry.id}`).loginAs(await testUser())

    response.assertStatus(204)
    assert.lengthOf(await logsOf(entry.id), 0)
  })
})

test.group('Historique de lecture - GET /api/user/list/:id/history', (group) => {
  isolateEachTest(group)

  /** Cree n lignes datees d'une minute d'ecart (la plus recente en dernier). */
  async function seedLogs(entry: UserWebtoon, count: number) {
    const start = DateTime.fromISO('2026-12-01T10:00:00Z')
    for (let i = 0; i < count; i++) {
      await ReadingLog.create({
        userWebtoonId: entry.id,
        chaptersBefore: i,
        chaptersAfter: i + 1,
        createdAt: start.plus({ minutes: i }),
      })
    }
  }

  test('renvoie l historique du plus recent au plus ancien, en camelCase', async ({
    client,
    assert,
  }) => {
    const webtoon = await Webtoon.create({ title: 'Historique GET', author: 'Test' })
    const entry = await createEntry(webtoon, 3)
    await seedLogs(entry, 3)

    const response = await client
      .get(`/api/user/list/${entry.id}/history`)
      .loginAs(await testUser())

    response.assertStatus(200)
    const body = response.body()
    assert.equal(body.meta.total, 3)
    assert.equal(body.meta.currentPage, 1)
    assert.equal(body.meta.perPage, 10)
    assert.deepEqual(
      body.data.map((log: { chaptersBefore: number; chaptersAfter: number }) => [
        log.chaptersBefore,
        log.chaptersAfter,
      ]),
      [
        [2, 3],
        [1, 2],
        [0, 1],
      ]
    )
    assert.properties(body.data[0], ['id', 'userWebtoonId', 'createdAt'])
  })

  test('pagine avec page et limit', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: 'Historique pages', author: 'Test' })
    const entry = await createEntry(webtoon, 5)
    await seedLogs(entry, 5)

    const response = await client
      .get(`/api/user/list/${entry.id}/history`)
      .loginAs(await testUser())
      .qs({ page: 2, limit: 2 })

    response.assertStatus(200)
    const body = response.body()
    assert.equal(body.meta.total, 5)
    assert.equal(body.meta.lastPage, 3)
    assert.equal(body.meta.currentPage, 2)
    assert.equal(body.meta.nextPageUrl, `/api/user/list/${entry.id}/history?limit=2&page=3`)
    assert.deepEqual(
      body.data.map((log: { chaptersAfter: number }) => log.chaptersAfter),
      [3, 2]
    )
  })

  test('n inclut pas les lignes des autres entrees', async ({ client, assert }) => {
    const first = await createEntry(await Webtoon.create({ title: 'Histo A', author: 'Test' }))
    const second = await createEntry(await Webtoon.create({ title: 'Histo B', author: 'Test' }))
    await seedLogs(first, 2)
    await seedLogs(second, 1)

    const response = await client
      .get(`/api/user/list/${second.id}/history`)
      .loginAs(await testUser())

    response.assertStatus(200)
    assert.equal(response.body().meta.total, 1)
  })

  test('renvoie une liste vide pour une entree sans historique', async ({ client, assert }) => {
    const entry = await createEntry(await Webtoon.create({ title: 'Histo vide', author: 'Test' }))

    const response = await client
      .get(`/api/user/list/${entry.id}/history`)
      .loginAs(await testUser())

    response.assertStatus(200)
    assert.equal(response.body().meta.total, 0)
    assert.deepEqual(response.body().data, [])
  })

  test('renvoie 404 pour une entree inconnue ou un id non UUID', async ({ client }) => {
    const unknown = await client
      .get(`/api/user/list/${UNKNOWN_ID}/history`)
      .loginAs(await testUser())
    const notUuid = await client.get('/api/user/list/not-a-uuid/history').loginAs(await testUser())

    unknown.assertStatus(404)
    notUuid.assertStatus(404)
  })

  test('renvoie 422 pour des parametres de pagination invalides', async ({ client }) => {
    const entry = await createEntry(await Webtoon.create({ title: 'Histo 422', author: 'Test' }))

    const zeroPage = await client
      .get(`/api/user/list/${entry.id}/history`)
      .loginAs(await testUser())
      .qs({ page: 0 })
    const tooBig = await client
      .get(`/api/user/list/${entry.id}/history`)
      .loginAs(await testUser())
      .qs({ limit: 51 })
    const notNumber = await client
      .get(`/api/user/list/${entry.id}/history`)
      .loginAs(await testUser())
      .qs({ limit: 'abc' })

    zeroPage.assertStatus(422)
    tooBig.assertStatus(422)
    notNumber.assertStatus(422)
  })
})

/*
 * Concurrence : PAS de transaction globale ici. Avec elle, toutes les
 * requetes partageraient une seule connexion et le verrou FOR UPDATE ne
 * serait pas reellement exerce. Chaque requete prend donc sa propre
 * connexion du pool ; les donnees creees sont supprimees a la main.
 */
test.group('Historique de lecture - requetes simultanees', (group) => {
  const createdWebtoonIds: string[] = []
  group.each.teardown(async () => {
    // Cascade : supprime aussi l'entree de liste et ses lignes de journal.
    await Webtoon.query().whereIn('id', createdWebtoonIds).delete()
    createdWebtoonIds.length = 0
  })

  async function createCommittedEntry(title: string, chaptersRead: number) {
    const webtoon = await Webtoon.create({ title, author: 'Test' })
    createdWebtoonIds.push(webtoon.id)
    return createEntry(webtoon, chaptersRead)
  }

  /** Chaque ligne doit partir de l'arrivee de la precedente. */
  function assertConsistentChain(
    assert: { equal: (actual: unknown, expected: unknown) => void },
    logs: number[][],
    start: number
  ) {
    let previous = start
    for (const [before, after] of logs) {
      assert.equal(before, previous)
      previous = after
    }
  }

  test('deux PATCH +1 paralleles : une seule ligne 5 -> 6', async ({ client, assert }) => {
    const entry = await createCommittedEntry(`Concurrence +1 ${Date.now()}`, 5)

    const responses = await Promise.all([
      client
        .patch(`/api/user/list/${entry.id}/progress`)
        .loginAs(await testUser())
        .json({ chaptersRead: 6 }),
      client
        .patch(`/api/user/list/${entry.id}/progress`)
        .loginAs(await testUser())
        .json({ chaptersRead: 6 }),
    ])

    responses.forEach((response) => response.assertStatus(200))
    assert.deepEqual(await logsOf(entry.id), [[5, 6]])
    await entry.refresh()
    assert.equal(entry.chaptersRead, 6)
  })

  test('deux increments paralleles : +2, journal en chaine coherente', async ({
    client,
    assert,
  }) => {
    const entry = await createCommittedEntry(`Concurrence increment ${Date.now()}`, 5)
    const user = await testUser()

    const responses = await Promise.all(
      [1, 2].map(() =>
        client.patch(`/api/user/list/${entry.id}/progress`).loginAs(user).json({ increment: true })
      )
    )

    responses.forEach((response) => response.assertStatus(200))
    const logs = await logsOf(entry.id)
    assert.lengthOf(logs, 2)
    assertConsistentChain(assert, logs, 5)
    await entry.refresh()
    assert.equal(entry.chaptersRead, 7)
  })

  test('deux PATCH paralleles differents : journal en chaine coherente', async ({
    client,
    assert,
  }) => {
    const entry = await createCommittedEntry(`Concurrence chaine ${Date.now()}`, 5)

    const responses = await Promise.all([
      client
        .patch(`/api/user/list/${entry.id}/progress`)
        .loginAs(await testUser())
        .json({ chaptersRead: 6 }),
      client
        .patch(`/api/user/list/${entry.id}/progress`)
        .loginAs(await testUser())
        .json({ chaptersRead: 7 }),
    ])

    responses.forEach((response) => response.assertStatus(200))
    const logs = await logsOf(entry.id)
    assert.lengthOf(logs, 2)
    assertConsistentChain(assert, logs, 5)
    await entry.refresh()
    assert.equal(entry.chaptersRead, logs[1][1])
  })
})
