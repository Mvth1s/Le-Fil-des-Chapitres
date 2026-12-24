import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime, Settings } from 'luxon'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { createUser } from '#tests/helpers/auth'

test.group('Dates de lecture et messages (issue #122)', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('apres minuit a Paris, la date du jour est celle de Paris', async ({ assert, cleanup }) => {
    // 22 h 30 UTC le 10 juillet = 0 h 30 le 11 a Paris.
    const now = DateTime.fromISO('2026-07-10T22:30:00Z').toMillis()
    Settings.now = () => now
    cleanup(() => {
      Settings.now = () => Date.now()
    })
    const user = await createUser('minuit')
    const webtoon = await Webtoon.create({ title: 'Minuit Paris', author: 'Auteur' })
    const entry = await UserWebtoon.create({
      userId: user.id,
      webtoonId: webtoon.id,
      status: 'completed',
      chaptersRead: 0,
    })
    await entry.refresh()
    assert.equal(entry.finishedAt?.toISODate(), '2026-07-11')
  })

  test('date future, texte trop long et nombre enorme : 422 en francais', async ({
    client,
    assert,
  }) => {
    const user = await createUser('bornes')
    const webtoon = await Webtoon.create({ title: 'Bornes', author: 'Auteur' })
    const entry = await UserWebtoon.create({
      userId: user.id,
      webtoonId: webtoon.id,
      status: 'reading',
      chaptersRead: 0,
    })
    const day = (offset: number) =>
      DateTime.now().setZone('Europe/Paris').plus({ days: offset }).toISODate()!

    const rejected = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(user)
      .json({ startedAt: day(1), comment: 'x'.repeat(10_001), chaptersRead: 3_000_000_000 })
    rejected.assertStatus(422)
    const messages = Object.fromEntries(
      rejected.body().errors.map((error: any) => [error.field, error.message])
    )
    assert.deepEqual(messages, {
      startedAt: 'Cette date est dans le futur.',
      comment: 'Ce champ ne dépasse pas 10000 caractères.',
      chaptersRead: 'La valeur maximale est 1000000.',
    })
    const accepted = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(user)
      .json({ startedAt: day(0) })
    accepted.assertStatus(200)

    const missing = await client.post('/api/webtoons').loginAs(user).json({ author: 'Auteur' })
    missing.assertStatus(422)
    assert.equal(missing.body().errors[0].message, 'Ce champ est obligatoire.')
  })
})
