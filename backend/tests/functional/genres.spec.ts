import { test } from '@japa/runner'
import { testUser } from '#tests/helpers/auth'

test.group('Genres API', () => {
  test('GET /api/genres renvoie le referentiel classe', async ({ client, assert }) => {
    const response = await client.get('/api/genres').loginAs(await testUser())

    response.assertStatus(200)
    const kinds: string[] = response.body().map((genre: { kind: string }) => genre.kind)
    assert.sameMembers([...new Set(kinds)], ['genre', 'public', 'theme'])
    // Genres d'abord, puis public et themes.
    assert.deepEqual(kinds, [...kinds].sort())
  })
})
