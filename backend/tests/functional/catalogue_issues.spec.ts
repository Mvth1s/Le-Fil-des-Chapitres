import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import Webtoon from '#models/webtoon'
import CleanSummaries from '#database/migrations/1799400000000_clean_link_only_summaries'
import { adminUser, createUser } from '#tests/helpers/auth'

const URL = '/api/catalogue-issues'

test.group('GET /api/catalogue-issues', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(async () => {
    await Webtoon.query().update({ deleted_at: new Date() })
  })

  test('admin seulement', async ({ client }) => {
    const visitor = await client.get(URL)
    visitor.assertStatus(401)
    const member = await client.get(URL).loginAs(await createUser('zq-membre'))
    member.assertStatus(403)
  })

  test('liste ce qui manque, sans les fiches completes', async ({ client }) => {
    const complete = {
      author: 'Auteur',
      mangaupdatesId: 'abc1234',
      coverUrl: 'https://img.test/a.jpg',
      descriptionFr: 'Un résumé.',
    }
    const [, partial, empty] = await Webtoon.createMany([
      { ...complete, title: 'Zq complete' },
      { ...complete, title: 'Zq partielle', coverUrl: null },
      { title: 'Zq vide', author: 'Inconnu' },
    ])
    const response = await client.get(URL).loginAs(await adminUser())
    response.assertStatus(200)
    response.assertBody([
      { id: partial.id, title: 'Zq partielle', issues: ['cover'] },
      { id: empty.id, title: 'Zq vide', issues: ['source', 'cover', 'summary', 'author'] },
    ])
  })

  test('migration : retire les resumes faits de liens, garde les autres', async ({ assert }) => {
    const links = 'Link: - Official French - Piccoma'
    const [boss, other, real] = await Webtoon.createMany([
      { title: 'Boss in School', author: 'A', descriptionFr: links },
      { title: 'Zq liens', author: 'A', descriptionFr: links, descriptionEn: links },
      { title: 'Zq vrai', author: 'A', descriptionFr: 'Un vrai résumé.' },
    ])
    const migration = new CleanSummaries(db.connection(), 'test.ts', false)
    await migration.execUp()
    await Promise.all([boss.refresh(), other.refresh(), real.refresh()])
    assert.match(boss.descriptionFr!, /^Seth Kwon/)
    assert.isNull(other.descriptionFr)
    assert.isNull(other.descriptionEn)
    assert.equal(real.descriptionFr, 'Un vrai résumé.')
  })
})
