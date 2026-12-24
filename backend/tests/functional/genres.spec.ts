import { test } from '@japa/runner'
import { testUser } from '#tests/helpers/auth'

test.group('Genres API', () => {
  test('GET /api/genres renvoie les 14 genres seedes', async ({ client, assert }) => {
    const response = await client.get('/api/genres').loginAs(await testUser())

    response.assertStatus(200)
    assert.lengthOf(response.body(), 14)
  })
})
