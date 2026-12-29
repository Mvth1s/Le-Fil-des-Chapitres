import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { createUser } from '#tests/helpers/auth'

const URL = '/api/catalogue/preview'
const titles = (body: { data: { title: string }[] }) => body.data.map(({ title }) => title)

test.group('GET /api/catalogue/preview', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(async () => {
    await Webtoon.query().update({ deleted_at: new Date() })
  })

  test('une lettre suffit : debut du titre, puis debut de mot, puis le reste', async ({
    client,
    assert,
  }) => {
    const [, , , alternative] = await Webtoon.createMany([
      { title: 'Aqz', author: 'A' },
      { title: 'Bon Zéro', author: 'A' },
      { title: 'Zénith', author: 'A' },
      { title: 'Corail', author: 'A' },
      { title: 'Sans rapport', author: 'A' },
    ])
    await alternative.related('alternativeTitles').create({ title: 'Zoom', language: 'en' })
    const response = await client.get(URL).qs({ q: 'z' })
    response.assertStatus(200)
    assert.deepEqual(titles(response.body()), ['Zénith', 'Bon Zéro', 'Corail', 'Aqz'])
  })

  test('six fiches au plus, avec le nombre total', async ({ client, assert }) => {
    await Webtoon.createMany(
      Array.from({ length: 8 }, (_, index) => ({ title: `Zq ${index}`, author: 'A' }))
    )
    const response = await client.get(URL).qs({ q: 'zq' })
    assert.lengthOf(response.body().data, 6)
    assert.equal(response.body().meta.total, 8)
  })

  test('un caractere special est cherche tel quel', async ({ client, assert }) => {
    await Webtoon.createMany([
      { title: '100% Zq', author: 'A' },
      { title: 'Zq', author: 'A' },
    ])
    const response = await client.get(URL).qs({ q: '%' })
    assert.deepEqual(titles(response.body()), ['100% Zq'])
  })

  test('recherche vide : 422', async ({ client }) => {
    for (const q of ['', '  ']) {
      const response = await client.get(URL).qs({ q })
      response.assertStatus(422)
    }
  })

  test('entrees du compte connecte seulement, sans lien pour un visiteur', async ({
    client,
    assert,
  }) => {
    const [reader, other] = [await createUser('zq-lecteur'), await createUser('zq-autre')]
    const webtoon = await Webtoon.create({ title: 'Zq suivi', author: 'A' })
    await webtoon
      .related('links')
      .create({ url: 'https://tapas.io/zq', language: 'en', position: 0 })
    for (const [user, chaptersRead] of [
      [reader, 12],
      [other, 40],
    ] as const) {
      await UserWebtoon.create({
        userId: user.id,
        webtoonId: webtoon.id,
        status: 'reading',
        chaptersRead,
      })
    }
    const mine = await client.get(URL).qs({ q: 'zq' }).loginAs(reader)
    assert.deepEqual(
      mine.body().entries.map((entry: { chaptersRead: number }) => entry.chaptersRead),
      [12]
    )
    const visitor = await client.get(URL).qs({ q: 'zq' })
    visitor.assertStatus(200)
    assert.deepEqual(visitor.body().entries, [])
    assert.notProperty(visitor.body().data[0], 'links')
  })
})
