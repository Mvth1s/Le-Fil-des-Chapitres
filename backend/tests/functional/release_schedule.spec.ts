import { test } from '@japa/runner'
import type { Group } from '@japa/runner/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import UserWebtoon, { type UserWebtoonStatus } from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import ReadingLog from '#models/reading_log'
import { testUser } from '#tests/helpers/auth'

/*
 * Rythme de parution et "a jour" (roadmap etape 17). Chaque test tourne dans
 * une transaction globale annulee a la fin (voir user_list.spec.ts).
 */
function isolateEachTest(group: Group) {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
}

async function createEntry(webtoon: Webtoon, status: UserWebtoonStatus, chaptersRead: number) {
  const user = await testUser()
  return UserWebtoon.create({ userId: user.id, webtoonId: webtoon.id, status, chaptersRead })
}

// Jour de la semaine d'hier a Paris, dans la convention du projet (0 = lundi).
function yesterdayReleaseDay() {
  return DateTime.now().setZone('Europe/Paris').minus({ days: 1 }).weekday - 1
}

// Recule la derniere progression de l'entree (updated_at, faute de reading_logs).
async function backdateEntry(entry: UserWebtoon, days: number) {
  await db
    .from('user_webtoons')
    .where('id', entry.id)
    .update({ updated_at: DateTime.now().minus({ days }).toSQL() })
}

// Lecteur a jour (10 / 10) d'une serie hebdomadaire parue hier, derniere
// progression il y a 10 jours : nouveau chapitre probable.
async function createLikelyEntry(title: string, releaseDay = yesterdayReleaseDay()) {
  const webtoon = await Webtoon.create({
    title,
    author: 'Test',
    chaptersTotal: 10,
    publicationStatus: 'ongoing',
    releaseDay,
    releaseFrequency: 'weekly',
  })
  const entry = await createEntry(webtoon, 'reading', 10)
  await backdateEntry(entry, 10)
  return { webtoon, entry }
}

test.group('Rythme de parution - passage en completed', (group) => {
  isolateEachTest(group)

  test('serie ongoing : atteindre le total ne termine pas l entree', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Parution ongoing',
      author: 'Test',
      chaptersTotal: 5,
    })
    const entry = await createEntry(webtoon, 'reading', 4)

    const response = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 5 })

    response.assertStatus(200)
    assert.equal(response.body().status, 'reading')
    assert.isNull(response.body().finishedAt)
  })

  test('serie hiatus ou cancelled : pas de passage en completed', async ({ client, assert }) => {
    for (const publicationStatus of ['hiatus', 'cancelled'] as const) {
      const webtoon = await Webtoon.create({
        title: `Parution ${publicationStatus}`,
        author: 'Test',
        chaptersTotal: 5,
        publicationStatus,
      })
      const entry = await createEntry(webtoon, 'reading', 0)

      const response = await client
        .put(`/api/user/list/${entry.id}`)
        .loginAs(await testUser())
        .json({ chaptersRead: 5 })

      response.assertStatus(200)
      assert.equal(response.body().status, 'reading')
    }
  })

  test('serie finished : atteindre le total termine l entree (POST)', async ({
    client,
    assert,
  }) => {
    const webtoon = await Webtoon.create({
      title: 'Parution finished',
      author: 'Test',
      chaptersTotal: 5,
      publicationStatus: 'finished',
    })

    const response = await client
      .post('/api/user/list')
      .loginAs(await testUser())
      .json({ webtoonId: webtoon.id, status: 'reading', chaptersRead: 5 })

    response.assertStatus(201)
    assert.equal(response.body().status, 'completed')
  })

  test('ongoing puis finished : pas de completion retroactive', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Parution retro',
      author: 'Test',
      chaptersTotal: 5,
    })
    const entry = await createEntry(webtoon, 'reading', 5)

    const updated = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({ title: webtoon.title, author: 'Test', publicationStatus: 'finished' })
    updated.assertStatus(200)
    assert.equal(updated.body().publicationStatus, 'finished')

    await entry.refresh()
    assert.equal(entry.status, 'reading')
  })
})

test.group('Rythme de parution - champs du webtoon', (group) => {
  isolateEachTest(group)

  test('POST sans rythme : ongoing et NULL par defaut', async ({ client, assert }) => {
    const response = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({ title: 'Parution defaut', author: 'Test' })

    response.assertStatus(201)
    assert.equal(response.body().publicationStatus, 'ongoing')
    assert.isNull(response.body().releaseDay)
    assert.isNull(response.body().releaseFrequency)
  })

  test('POST puis PUT : enregistre, conserve puis efface le rythme', async ({ client, assert }) => {
    const created = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({
        title: 'Parution complete',
        author: 'Test',
        publicationStatus: 'hiatus',
        releaseDay: 6,
        releaseFrequency: 'biweekly',
      })
    created.assertStatus(201)
    assert.include(created.body(), {
      publicationStatus: 'hiatus',
      releaseDay: 6,
      releaseFrequency: 'biweekly',
    })
    const id = created.body().id

    // Champs absents : inchanges.
    const kept = await client
      .put(`/api/webtoons/${id}`)
      .loginAs(await testUser())
      .json({ title: 'Parution complete', author: 'Test' })
    kept.assertStatus(200)
    assert.include(kept.body(), { releaseDay: 6, releaseFrequency: 'biweekly' })

    // null : efface.
    const cleared = await client
      .put(`/api/webtoons/${id}`)
      .loginAs(await testUser())
      .json({
        title: 'Parution complete',
        author: 'Test',
        releaseDay: null,
        releaseFrequency: null,
      })
    cleared.assertStatus(200)
    assert.isNull(cleared.body().releaseDay)
    assert.isNull(cleared.body().releaseFrequency)

    const listed = await client
      .get('/api/catalogue')
      .qs({ q: 'Parution complete' })
      .loginAs(await testUser())
    const found = listed.body().data.find((row: { id: string }) => row.id === id)
    assert.equal(found.publicationStatus, 'hiatus')
  })

  const invalidPayloads: Array<[string, Record<string, unknown>]> = [
    ['publicationStatus inconnu', { publicationStatus: 'paused' }],
    ['releaseDay 7', { releaseDay: 7 }],
    ['releaseDay -1', { releaseDay: -1 }],
    ['releaseDay decimal', { releaseDay: 1.5 }],
    ['releaseDay texte', { releaseDay: 'lundi' }],
    ['releaseFrequency inconnue', { releaseFrequency: 'daily' }],
  ]
  for (const [label, extra] of invalidPayloads) {
    test(`POST et PUT refusent ${label} (422)`, async ({ client, assert }) => {
      const created = await client
        .post('/api/webtoons')
        .loginAs(await testUser())
        .json({ title: `Parution 422 ${label}`, author: 'Test', ...extra })
      created.assertStatus(422)
      const field = Object.keys(extra)[0]
      assert.isTrue(created.body().errors.some((error: { field: string }) => error.field === field))

      const webtoon = await Webtoon.create({ title: `Parution PUT 422 ${label}`, author: 'Test' })
      const updated = await client
        .put(`/api/webtoons/${webtoon.id}`)
        .loginAs(await testUser())
        .json({ title: webtoon.title, author: 'Test', ...extra })
      updated.assertStatus(422)
    })
  }
})

test.group('Rythme de parution - nouveau chapitre probable', (group) => {
  isolateEachTest(group)

  test('GET /api/user/list expose newChapterLikely sur chaque entree', async ({
    client,
    assert,
  }) => {
    const { entry } = await createLikelyEntry('Parution probable')
    const other = await Webtoon.create({ title: 'Parution sans rythme', author: 'Test' })
    const otherEntry = await createEntry(other, 'reading', 0)

    const response = await client.get('/api/user/list').loginAs(await testUser())

    response.assertStatus(200)
    const byId = new Map(response.body().map((row: { id: string }) => [row.id, row]))
    assert.include(byId.get(entry.id), { newChapterLikely: true })
    assert.include(byId.get(otherEntry.id), { newChapterLikely: false })
    assert.equal(
      (byId.get(entry.id) as { webtoon: { releaseFrequency: string } }).webtoon.releaseFrequency,
      'weekly'
    )
  })

  test('une progression posterieure au jour de parution annule le signal', async ({
    client,
    assert,
  }) => {
    const { entry } = await createLikelyEntry('Parution lue')
    // Journal du jour : la derniere progression prime sur updated_at.
    await ReadingLog.create({ userWebtoonId: entry.id, chaptersBefore: 9, chaptersAfter: 10 })

    const response = await client.get('/api/user/list').loginAs(await testUser())

    const found = response.body().find((row: { id: string }) => row.id === entry.id)
    assert.isFalse(found.newChapterLikely)
  })

  test('GET /api/user/list/to-read-this-week ne renvoie que les entrees probables, par jour', async ({
    client,
    assert,
  }) => {
    // Deux series parues il y a 2 et 3 jours, plus une entree non probable.
    const today = DateTime.now().setZone('Europe/Paris')
    const dayOf = (days: number) => today.minus({ days }).weekday - 1
    const { entry: first } = await createLikelyEntry('Parution semaine A', dayOf(2))
    const { entry: second } = await createLikelyEntry('Parution semaine B', dayOf(3))
    const hiatus = await Webtoon.create({
      title: 'Parution semaine pause',
      author: 'Test',
      chaptersTotal: 3,
      publicationStatus: 'hiatus',
      releaseDay: dayOf(2),
      releaseFrequency: 'weekly',
    })
    const hiatusEntry = await createEntry(hiatus, 'reading', 3)
    await backdateEntry(hiatusEntry, 10)

    const response = await client.get('/api/user/list/to-read-this-week').loginAs(await testUser())

    response.assertStatus(200)
    const ids = response.body().map((row: { id: string }) => row.id)
    assert.notInclude(ids, hiatusEntry.id)
    assert.includeMembers(ids, [first.id, second.id])
    for (const row of response.body()) assert.isTrue(row.newChapterLikely)
    const days = response
      .body()
      .map((row: { webtoon: { releaseDay: number } }) => row.webtoon.releaseDay)
    assert.deepEqual(
      days,
      [...days].sort((a, b) => a - b)
    )
  })

  test('PATCH progress renvoie aussi newChapterLikely', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Parution PATCH',
      author: 'Test',
      chaptersTotal: 5,
    })
    const entry = await createEntry(webtoon, 'reading', 0)

    const response = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 1 })

    response.assertStatus(200)
    assert.isFalse(response.body().newChapterLikely)
  })
})

test.group('Rythme de parution - depassement de chapters_total', (group) => {
  isolateEachTest(group)

  for (const publicationStatus of ['ongoing', 'hiatus', 'cancelled'] as const) {
    test(`serie ${publicationStatus} : depassement accepte (POST, PUT, PATCH)`, async ({
      client,
      assert,
    }) => {
      const webtoon = await Webtoon.create({
        title: `Depassement ${publicationStatus}`,
        author: 'Test',
        chaptersTotal: 10,
        publicationStatus,
      })

      const created = await client
        .post('/api/user/list')
        .loginAs(await testUser())
        .json({ webtoonId: webtoon.id, status: 'reading', chaptersRead: 11 })
      created.assertStatus(201)
      const id = created.body().id

      const put = await client
        .put(`/api/user/list/${id}`)
        .loginAs(await testUser())
        .json({ chaptersRead: 12 })
      put.assertStatus(200)

      const patch = await client
        .patch(`/api/user/list/${id}/progress`)
        .loginAs(await testUser())
        .json({ chaptersRead: 13 })
      patch.assertStatus(200)
      assert.equal(patch.body().chaptersRead, 13)
      assert.equal(patch.body().status, 'reading')

      // Le catalogue n'est jamais modifie par la progression.
      await webtoon.refresh()
      assert.equal(webtoon.chaptersTotal, 10)
    })
  }

  test('serie finished : une valeur saisie peut depasser le total, pas le +1', async ({
    client,
  }) => {
    const webtoon = await Webtoon.create({
      title: 'Depassement finished',
      author: 'Test',
      chaptersTotal: 10,
      publicationStatus: 'finished',
    })
    const created = await client
      .post('/api/user/list')
      .loginAs(await testUser())
      .json({ webtoonId: webtoon.id, status: 'reading', chaptersRead: 11 })
    created.assertStatus(201)
    const entry = created.body()
    const put = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ chaptersRead: 12 })
    put.assertStatus(200)
    put.assertBodyContains({ chaptersRead: 12, status: 'completed' })
    const patch = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 11 })
    patch.assertStatus(200)
    const plus = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ increment: true })
    plus.assertStatus(422)
  })

  test('serie passee a finished, lecteur au-dela du total : modifier la note reste possible', async ({
    client,
    assert,
  }) => {
    const webtoon = await Webtoon.create({
      title: 'Depassement puis finished',
      author: 'Test',
      chaptersTotal: 10,
    })
    const entry = await createEntry(webtoon, 'reading', 12)
    webtoon.publicationStatus = 'finished'
    await webtoon.save()

    // Le formulaire renvoie chaptersRead inchange avec la nouvelle note.
    const put = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ rating: 8, chaptersRead: 12 })
    put.assertStatus(200)
    assert.equal(put.body().rating, 8)
    assert.equal(put.body().chaptersRead, 12)

    const same = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 12 })
    same.assertStatus(200)
  })

  test('nouveau chapitre probable puis +1 au-dela du total : le signal disparait', async ({
    client,
    assert,
  }) => {
    const { entry } = await createLikelyEntry('Depassement probable')

    const before = await client.get('/api/user/list/to-read-this-week').loginAs(await testUser())
    assert.include(
      before.body().map((row: { id: string }) => row.id),
      entry.id
    )

    const patch = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 11 })
    patch.assertStatus(200)
    assert.equal(patch.body().status, 'reading')
    assert.isFalse(patch.body().newChapterLikely)

    const after = await client.get('/api/user/list/to-read-this-week').loginAs(await testUser())
    assert.notInclude(
      after.body().map((row: { id: string }) => row.id),
      entry.id
    )
  })
})
