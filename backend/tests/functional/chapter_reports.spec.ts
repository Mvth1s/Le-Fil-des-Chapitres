import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import UserWebtoon, { type ReadingLanguage } from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { countPendingChapterReports, pendingChapterReports } from '#services/chapter_reports'
import { adminUser, createUser } from '#tests/helpers/auth'

const URL = '/api/chapter-reports'

test.group('Chapitres lus au-dela des chapitres connus', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(async () => {
    await Webtoon.query().update({ deleted_at: new Date() })
  })

  const webtoonWith = (title: string, fr: number | null, en: number | null, total: number | null) =>
    Webtoon.create({
      title,
      author: 'A',
      latestChapterFr: fr,
      latestChapterEn: en,
      chaptersTotal: total,
    })

  async function read(
    username: string,
    webtoon: Webtoon,
    chaptersRead: number,
    readingLanguage: ReadingLanguage = 'fr'
  ) {
    const user = await createUser(username)
    const entry = await UserWebtoon.create({
      userId: user.id,
      webtoonId: webtoon.id,
      status: 'reading',
      chaptersRead,
      readingLanguage,
    })
    return { user, entry }
  }

  test('admin seulement', async ({ client }) => {
    const member = await createUser('zq-membre')
    for (const path of [URL, `${URL}/approve`, `${URL}/dismiss`]) {
      const send = () => (path === URL ? client.get(path) : client.post(path).json({ reports: [] }))
      const visitor = await send()
      visitor.assertStatus(401)
      const refused = await send().loginAs(member)
      refused.assertStatus(403)
    }
  })

  test('compare a la langue lue, le plus haut par fiche, sans pseudo', async ({
    client,
    assert,
  }) => {
    const late = await webtoonWith('Zq retard', 10, 40, 40)
    const over = await webtoonWith('Zq total', null, 40, 40)
    await read('zq-a', late, 12)
    await read('zq-b', late, 15)
    await read('zq-c', late, 40, 'en')
    await read('zq-d', over, 41, 'en')
    await read('zq-e', over, 0)
    const trashed = await webtoonWith('Zq corbeille', 1, 1, 1)
    await read('zq-f', trashed, 9)
    await trashed.merge({ deletedAt: trashed.createdAt }).save()

    const response = await client.get(URL).loginAs(await adminUser())
    response.assertStatus(200)
    assert.deepEqual(response.body(), [
      {
        webtoonId: over.id,
        title: 'Zq total',
        language: 'en',
        chapter: 41,
        known: 40,
        chaptersTotal: 40,
      },
      {
        webtoonId: late.id,
        title: 'Zq retard',
        language: 'fr',
        chapter: 15,
        known: 10,
        chaptersTotal: 40,
      },
    ])
    const me = await client.get('/api/auth/me').loginAs(await adminUser())
    assert.equal(me.body().pendingChapterReports, 2)
    const member = await client.get('/api/auth/me').loginAs(await createUser('zq-membre'))
    assert.notProperty(member.body(), 'pendingChapterReports')
  })

  test('accepter monte la langue et le total, jamais en baisse', async ({ client, assert }) => {
    const webtoon = await webtoonWith('Zq accepte', 10, 40, 40)
    await read('zq-a', webtoon, 55)
    const approve = async (chapter: number) => {
      const response = await client
        .post(`${URL}/approve`)
        .loginAs(await adminUser())
        .json({ reports: [{ webtoonId: webtoon.id, language: 'fr', chapter }] })
      response.assertStatus(204)
      await webtoon.refresh()
      return [webtoon.latestChapterFr, webtoon.latestChapterEn, webtoon.chaptersTotal]
    }
    assert.deepEqual(await approve(55), [55, 40, 55])
    assert.deepEqual(await approve(3), [55, 40, 55])
    assert.deepEqual(await pendingChapterReports(), [])
  })

  test('saisie corrigee avant la reponse : accepter ne change rien', async ({ client, assert }) => {
    const webtoon = await webtoonWith('Zq faute', 40, 40, 40)
    const { entry } = await read('zq-a', webtoon, 500)
    await entry.merge({ chaptersRead: 50 }).save()
    const response = await client
      .post(`${URL}/approve`)
      .loginAs(await adminUser())
      .json({ reports: [{ webtoonId: webtoon.id, language: 'fr', chapter: 500 }] })
    response.assertStatus(204)
    await webtoon.refresh()
    assert.equal(webtoon.latestChapterFr, 40)
  })

  test('refuser : ce nombre n est plus signale, un autre membre ou un autre nombre oui', async ({
    client,
    assert,
  }) => {
    const webtoon = await webtoonWith('Zq refuse', 40, 40, 40)
    const { user, entry } = await read('zq-a', webtoon, 500)
    await read('zq-b', webtoon, 42)
    const response = await client
      .post(`${URL}/dismiss`)
      .loginAs(await adminUser())
      .json({ reports: [{ webtoonId: webtoon.id, language: 'fr', chapter: 500 }] })
    response.assertStatus(204)
    const chapters = async () => {
      const reports = await pendingChapterReports()
      return reports.map(({ chapter }) => chapter)
    }
    assert.deepEqual(await chapters(), [42])

    const update = async (body: object) => {
      const saved = await client.put(`/api/user/list/${entry.id}`).loginAs(user).json(body)
      saved.assertStatus(200)
      assert.notProperty(saved.body(), 'dismissedChapter')
      return saved.body()
    }
    await update({ chaptersRead: 51 })
    assert.deepEqual(await chapters(), [51])
    const changed = await update({ readingLanguage: 'en' })
    assert.equal(changed.readingLanguage, 'en')
    assert.equal(await countPendingChapterReports(), 2)
  })

  test('langue ou nombre invalide : 422', async ({ client }) => {
    const webtoon = await webtoonWith('Zq invalide', 1, 1, 1)
    const { user, entry } = await read('zq-a', webtoon, 1)
    const language = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(user)
      .json({ readingLanguage: 'ko' })
    language.assertStatus(422)
    for (const report of [
      { language: 'ko', chapter: 1 },
      { language: 'fr', chapter: 0 },
    ]) {
      const response = await client
        .post(`${URL}/approve`)
        .loginAs(await adminUser())
        .json({ reports: [{ webtoonId: webtoon.id, ...report }] })
      response.assertStatus(422)
    }
  })
})
