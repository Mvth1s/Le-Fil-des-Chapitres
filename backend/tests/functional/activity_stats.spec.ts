import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { testUser } from '#tests/helpers/auth'

const PARIS = 'Europe/Paris'

/**
 * GET /api/stats/activity (roadmap etape 15). Meme isolation que
 * stats.spec.ts : transaction globale annulee a la fin de chaque test, liste
 * de l'utilisateur courant videe au debut (le journal part en cascade).
 * Les lignes de reading_logs sont inserees directement avec un created_at
 * explicite : c'est le seul moyen de dater une lecture dans le passe.
 */
test.group('Stats API - activite', (group) => {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
  group.each.setup(async () => {
    const user = await testUser()
    await UserWebtoon.query().where('userId', user.id).delete()
  })

  let counter = 0
  async function createEntry() {
    const user = await testUser()
    counter += 1
    const webtoon = await Webtoon.create({ title: `Activite ${counter}`, author: 'Test' })
    return UserWebtoon.create({ userId: user.id, webtoonId: webtoon.id, status: 'reading' })
  }

  /** Une ligne de journal : before -> after, a l'instant donne (ISO UTC ou DateTime). */
  async function log(entry: UserWebtoon, before: number, after: number, at: string | DateTime) {
    const createdAt = typeof at === 'string' ? new Date(at) : at.toJSDate()
    await db.table('reading_logs').insert({
      id: randomUUID(),
      user_webtoon_id: entry.id,
      chapters_before: before,
      chapters_after: after,
      created_at: createdAt,
    })
  }

  /** Midi a Paris, n jours avant aujourd'hui (jour civil parisien). */
  function parisNoon(daysAgo: number) {
    return DateTime.now().setZone(PARIS).startOf('day').minus({ days: daysAgo }).set({ hour: 12 })
  }

  test('sans journal : plage par defaut de 365 jours et compteurs a zero', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/api/stats/activity').loginAs(await testUser())

    response.assertStatus(200)
    const today = DateTime.now().setZone(PARIS)
    assert.deepEqual(response.body(), {
      from: today.minus({ days: 364 }).toISODate(),
      to: today.toISODate(),
      timezone: PARIS,
      days: [],
      totalChapters: 0,
      currentStreak: 0,
      longestStreak: 0,
      chaptersThisMonth: 0,
    })
  })

  test('additionne les hausses par jour, toutes entrees confondues, dans la plage', async ({
    client,
    assert,
  }) => {
    const a = await createEntry()
    const b = await createEntry()
    await log(a, 0, 3, '2026-01-10T09:00:00Z')
    await log(b, 4, 6, '2026-01-10T15:00:00Z')
    await log(a, 3, 4, '2026-01-12T12:00:00Z')
    // Hors plage : la veille de from et le lendemain de to.
    await log(a, 4, 9, '2025-12-31T12:00:00Z')
    await log(a, 9, 10, '2026-02-01T12:00:00Z')

    const response = await client
      .get('/api/stats/activity?from=2026-01-01&to=2026-01-31')
      .loginAs(await testUser())

    response.assertStatus(200)
    assert.equal(response.body().from, '2026-01-01')
    assert.equal(response.body().to, '2026-01-31')
    assert.deepEqual(response.body().days, [
      { date: '2026-01-10', chapters: 5 },
      { date: '2026-01-12', chapters: 1 },
    ])
    assert.equal(response.body().totalChapters, 6)
  })

  test('decoupe les jours a minuit heure de Paris (hiver et ete)', async ({ client, assert }) => {
    const entry = await createEntry()
    // Hiver (UTC+1) : 22h59 UTC = 23h59 le 14 ; 23h30 UTC = 00h30 le 15.
    await log(entry, 0, 1, '2026-01-14T22:59:00Z')
    await log(entry, 1, 3, '2026-01-14T23:30:00Z')
    // Ete (UTC+2) : 22h30 UTC = 00h30 le 15 juillet.
    await log(entry, 3, 7, '2026-07-14T22:30:00Z')

    const response = await client
      .get('/api/stats/activity?from=2026-01-01&to=2026-07-31')
      .loginAs(await testUser())

    response.assertStatus(200)
    assert.deepEqual(response.body().days, [
      { date: '2026-01-14', chapters: 1 },
      { date: '2026-01-15', chapters: 2 },
      { date: '2026-07-15', chapters: 4 },
    ])
  })

  test('les baisses ne comptent pas et ne sont pas soustraites', async ({ client, assert }) => {
    const entry = await createEntry()
    await log(entry, 0, 5, '2026-03-02T10:00:00Z')
    await log(entry, 5, 2, '2026-03-02T11:00:00Z')
    // Journee avec seulement une correction : absente des jours.
    await log(entry, 2, 1, '2026-03-03T10:00:00Z')

    const response = await client
      .get('/api/stats/activity?from=2026-03-01&to=2026-03-31')
      .loginAs(await testUser())

    response.assertStatus(200)
    assert.deepEqual(response.body().days, [{ date: '2026-03-02', chapters: 5 }])
    assert.equal(response.body().totalChapters, 5)
  })

  test('serie en cours jusqu a aujourd hui et meilleure serie sur tout l historique', async ({
    client,
    assert,
  }) => {
    const entry = await createEntry()
    // Serie en cours : avant-hier, hier, aujourd'hui.
    for (const daysAgo of [2, 1, 0]) await log(entry, 0, 1, parisNoon(daysAgo))
    // Meilleure serie, ancienne : 4 jours consecutifs il y a 20 a 17 jours.
    for (const daysAgo of [20, 19, 18, 17]) await log(entry, 0, 1, parisNoon(daysAgo))
    // Une baisse seule ne prolonge pas une serie.
    await log(entry, 1, 0, parisNoon(3))

    // Plage reduite a aujourd'hui : les series restent calculees sur tout
    // l'historique.
    const today = DateTime.now().setZone(PARIS).toISODate()
    const response = await client
      .get(`/api/stats/activity?from=${today}&to=${today}`)
      .loginAs(await testUser())

    response.assertStatus(200)
    assert.equal(response.body().currentStreak, 3)
    assert.equal(response.body().longestStreak, 4)
  })

  test('une serie qui finit hier est toujours en cours', async ({ client, assert }) => {
    const entry = await createEntry()
    for (const daysAgo of [2, 1]) await log(entry, 0, 1, parisNoon(daysAgo))

    const response = await client.get('/api/stats/activity').loginAs(await testUser())

    response.assertStatus(200)
    assert.equal(response.body().currentStreak, 2)
    assert.equal(response.body().longestStreak, 2)
  })

  test('une serie qui finit avant-hier est cassee', async ({ client, assert }) => {
    const entry = await createEntry()
    for (const daysAgo of [4, 3, 2]) await log(entry, 0, 1, parisNoon(daysAgo))

    const response = await client.get('/api/stats/activity').loginAs(await testUser())

    response.assertStatus(200)
    assert.equal(response.body().currentStreak, 0)
    assert.equal(response.body().longestStreak, 3)
  })

  test('chaptersThisMonth porte sur le mois civil courant a Paris', async ({ client, assert }) => {
    const entry = await createEntry()
    const startOfMonth = DateTime.now().setZone(PARIS).startOf('month')
    // Premier instant du mois a Paris : compte.
    await log(entry, 0, 4, startOfMonth)
    await log(entry, 4, 6, parisNoon(0))
    // Une seconde avant : mois precedent, ne compte pas.
    await log(entry, 0, 10, startOfMonth.minus({ seconds: 1 }))
    // Baisse du mois : ignoree.
    await log(entry, 6, 5, parisNoon(0))

    const response = await client.get('/api/stats/activity').loginAs(await testUser())

    response.assertStatus(200)
    assert.equal(response.body().chaptersThisMonth, 6)
  })

  test('isolation : le journal d un autre utilisateur ne compte pas', async ({
    client,
    assert,
  }) => {
    const own = await createEntry()
    await log(own, 0, 2, parisNoon(0))

    // Second utilisateur, lecture plus intense : jours, series et mois a lui.
    const other = await User.create({ username: 'activity-other', password: 'not-a-real-hash' })
    const webtoon = await Webtoon.create({ title: 'Activite autre', author: 'Test' })
    const otherEntry = await UserWebtoon.create({
      userId: other.id,
      webtoonId: webtoon.id,
      status: 'reading',
    })
    for (const daysAgo of [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]) {
      await log(otherEntry, 0, 50, parisNoon(daysAgo))
    }
    // La requete est authentifiee comme le compte de test : seul son
    // journal compte (getCurrentUser lit la session, etape 24).
    const response = await client.get('/api/stats/activity').loginAs(await testUser())

    response.assertStatus(200)
    assert.deepEqual(response.body().days, [
      { date: DateTime.now().setZone(PARIS).toISODate(), chapters: 2 },
    ])
    assert.equal(response.body().totalChapters, 2)
    assert.equal(response.body().currentStreak, 1)
    assert.equal(response.body().longestStreak, 1)
    assert.equal(response.body().chaptersThisMonth, 2)
  })

  test('accepte une plage de 366 jours', async ({ client }) => {
    const response = await client
      .get('/api/stats/activity?from=2024-01-01&to=2024-12-31')
      .loginAs(await testUser())
    response.assertStatus(200)
  })

  test('422 sur une date mal formee ou inexistante', async ({ client }) => {
    for (const query of [
      'from=2026-1-5',
      'to=18/12/2026',
      'from=2026-02-30',
      'to=pas-une-date',
      'from=2026-13-01',
    ]) {
      const response = await client.get(`/api/stats/activity?${query}`).loginAs(await testUser())
      response.assertStatus(422)
    }
  })

  test('422 quand from est apres to', async ({ client, assert }) => {
    const response = await client
      .get('/api/stats/activity?from=2026-03-02&to=2026-03-01')
      .loginAs(await testUser())
    response.assertStatus(422)
    assert.equal(response.body().errors[0].field, 'from')
  })

  test('422 au-dela de 366 jours', async ({ client, assert }) => {
    const response = await client
      .get('/api/stats/activity?from=2025-01-01&to=2026-01-02')
      .loginAs(await testUser())
    response.assertStatus(422)
    assert.equal(response.body().errors[0].rule, 'maxRange')
  })
})
