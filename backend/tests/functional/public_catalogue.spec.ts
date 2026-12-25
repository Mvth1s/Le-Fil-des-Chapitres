import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import Webtoon from '#models/webtoon'
import { testUser } from '#tests/helpers/auth'

const LINK = 'https://example.com/lire'

test.group('Catalogue public', (group) => {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })

  test('sans session : fiches lisibles, lien de lecture absent', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: 'Public', author: 'Test' })
    await webtoon.related('links').create({ url: LINK, language: 'fr', position: 0 })

    const list = await client.get('/api/catalogue').qs({ q: 'Public' })
    list.assertStatus(200)
    const listed = list.body().data.find((item: { id: string }) => item.id === webtoon.id)
    assert.equal(listed.title, 'Public')
    assert.isArray(listed.genres)
    assert.notProperty(listed, 'links')

    const detail = await client.get(`/api/webtoons/${webtoon.id}`)
    detail.assertStatus(200)
    assert.notProperty(detail.body(), 'links')

    const genres = await client.get('/api/genres')
    genres.assertStatus(200)
    // 404 et non 401 : la route est publique, le fichier n'existe pas.
    const cover = await client.get(`/api/covers/${randomUUID()}.webp`)
    cover.assertStatus(404)
  })

  test('avec session : lien de lecture present', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: 'Prive', author: 'Test' })
    await webtoon.related('links').create({ url: LINK, language: 'fr', position: 0 })
    const user = await testUser()

    const list = await client.get('/api/catalogue').qs({ q: 'Prive' }).loginAs(user)
    const listed = list.body().data.find((item: { id: string }) => item.id === webtoon.id)
    assert.deepEqual(listed.links, [{ url: LINK, language: 'fr' }])
    const detail = await client.get(`/api/webtoons/${webtoon.id}`).loginAs(user)
    assert.deepEqual(detail.body().links, [{ url: LINK, language: 'fr' }])
  })

  test('une fiche en corbeille reste invisible', async ({ client }) => {
    const webtoon = await Webtoon.create({ title: 'Jetee', author: 'Test' })
    await Webtoon.query().where('id', webtoon.id).update({ deleted_at: new Date() })
    const detail = await client.get(`/api/webtoons/${webtoon.id}`)
    detail.assertStatus(404)
  })
})
