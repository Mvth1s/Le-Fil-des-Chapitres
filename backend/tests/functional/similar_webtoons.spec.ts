import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import Genre from '#models/genre'
import Webtoon from '#models/webtoon'

test.group('Webtoons similaires', (group) => {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })

  test('les plus proches d abord, sans liens, corbeille ni fiche a un seul genre commun', async ({
    client,
    assert,
  }) => {
    const suffix = randomUUID()
    const genres = await Genre.createMany(
      ['a', 'b', 'c', 'd'].map((name) => ({
        name: `${name} ${suffix}`,
        slug: `${name}-${suffix}`,
        kind: 'theme' as const,
      }))
    )
    const make = async (title: string, indexes: number[]) => {
      const webtoon = await Webtoon.create({ title: `${title} ${suffix}`, author: 'A' })
      await webtoon.related('genres').attach(indexes.map((index) => genres[index].id))
      return webtoon
    }
    const own = await make('Base', [0, 1, 2])
    const partial = await make('Deux sur trois', [0, 1, 3])
    const same = await make('Identique', [0, 1, 2])
    await make('Un seul', [0, 3])
    const trashed = await make('Corbeille', [0, 1, 2])
    await Webtoon.query().where('id', trashed.id).update({ deleted_at: new Date() })
    await same
      .related('links')
      .create({ url: 'https://example.com/lire', language: 'fr', position: 0 })

    const response = await client.get(`/api/webtoons/${own.id}/similar`)
    response.assertStatus(200)
    const body: { id: string; genres: unknown[] }[] = response.body()
    assert.deepEqual(
      body.map((item) => item.id),
      [same.id, partial.id]
    )
    assert.lengthOf(body[0].genres, 3)
    assert.notProperty(body[0], 'links')

    const unknown = await client.get(`/api/webtoons/${randomUUID()}/similar`)
    unknown.assertStatus(200)
    assert.deepEqual(unknown.body(), [])
  })
})
