import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import Webtoon from '#models/webtoon'
import UserWebtoon from '#models/user_webtoon'
import { lookupSources } from '#services/catalogue_lookup'
import { splitDescription } from '#services/webtoon_description'
import { createUser } from '#tests/helpers/auth'

const SERIES_ID = Number.parseInt('abc1234', 36)
const record = (id: number, title: string, type = 'Manhwa') => ({
  record: {
    series_id: id,
    title,
    type,
    year: '2019',
    image: { url: { thumb: 'https://cdn.example.test/t.jpg' } },
  },
})

test.group('Recherche a l ajout', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => {
    const { get } = lookupSources
    lookupSources.get = async (url, body) => {
      if (url.endsWith('/series/search')) {
        if ((body as { search: string }).search === 'panne') throw new Error('HTTP 503')
        return {
          results: [
            record(SERIES_ID, 'L&#039;Aube &amp; moi'),
            record(42, 'Roman', 'Novel'),
            record(43, 'Autre'),
          ],
        }
      }
      if (url === `https://api.mangaupdates.com/v1/series/${SERIES_ID}`) {
        return {
          title: 'L&#039;Aube &amp; moi',
          type: 'Manhwa',
          year: '2019',
          // Traduction terminee, serie en pause : c'est la serie qui compte.
          completed: true,
          status: '60 Chapters (Hiatus)',
          latest_chapter: 12,
          description: 'A story of the dawn.\n\n**Original Webtoon:**\n[Naver](https://naver.com)',
          authors: [{ name: 'Autrice', type: 'Author' }],
          genres: [{ genre: 'Action' }],
          categories: [],
          associated: [{ title: '새벽' }, { title: 'Déjà là' }],
          image: { url: { original: 'https://cdn.example.test/a.jpg' } },
        }
      }
      if (url.startsWith('https://api.mangadex.org/manga?')) return { data: [] }
      throw new Error(`adresse inattendue : ${url}`)
    }
    return () => {
      lookupSources.get = get
    }
  })

  test('liste, fiche deja connue, puis champs du formulaire', async ({ client, assert }) => {
    const user = await createUser('chercheuse')
    const known = await Webtoon.create({
      title: 'Deja la',
      author: 'A',
      mangaupdatesId: (43).toString(36),
    })
    const list = await client.get('/api/catalogue-lookup').qs({ title: 'aube' }).loginAs(user)
    list.assertStatus(200)
    assert.deepEqual(list.body(), [
      {
        sourceId: 'abc1234',
        title: "L'Aube & moi",
        type: 'Manhwa',
        year: '2019',
        coverUrl: 'https://cdn.example.test/t.jpg',
        webtoonId: null,
      },
      {
        sourceId: '17',
        title: 'Autre',
        type: 'Manhwa',
        year: '2019',
        coverUrl: 'https://cdn.example.test/t.jpg',
        webtoonId: known.id,
      },
    ])

    const details = await client.get('/api/catalogue-lookup/abc1234').loginAs(user)
    details.assertStatus(200)
    assert.containSubset(details.body(), {
      title: "L'Aube & moi",
      author: 'Autrice',
      descriptionFr: null,
      descriptionEn: 'A story of the dawn.',
      originCountry: 'KR',
      releaseStart: '2019',
      publicationStatus: 'hiatus',
      latestChapterEn: 12,
      chaptersTotal: 12,
      // "Deja la" est le titre d'une autre fiche : ecarte.
      alternativeTitles: [{ title: '새벽', language: 'ko' }],
      coverUrl: 'https://cdn.example.test/a.jpg',
      mangaupdatesId: 'abc1234',
      genres: [{ slug: 'action' }],
    })
  })

  test('panne : 502, visiteur : 401, abus : 429', async ({ client }) => {
    const user = await createUser('pressee')
    const search = (title: string) =>
      client.get('/api/catalogue-lookup').qs({ title }).loginAs(user)
    const down = await search('panne')
    down.assertStatus(502)
    const visitor = await client.get('/api/catalogue-lookup').qs({ title: 'aube' })
    visitor.assertStatus(401)
    for (let index = 0; index < 39; index++) await search('aube')
    const blocked = await search('aube')
    blocked.assertStatus(429)
  })
})

test.group('Sites de lecture', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('changer un domaine corrige ses propres liens, jamais ceux des autres', async ({
    client,
    assert,
  }) => {
    const [first, second] = await Webtoon.createMany([
      { title: 'Site Un', author: 'A' },
      { title: 'Site Deux', author: 'A' },
    ])
    const reader = await createUser('lectrice-sites')
    const other = await createUser('lecteur-sites')
    const add = (userId: string, webtoonId: string, personalLink: string) =>
      UserWebtoon.create({ userId, webtoonId, status: 'reading', chaptersRead: 0, personalLink })
    const mine = await add(reader.id, first.id, 'https://Lecture.test/manga/un/?p=1')
    await add(reader.id, second.id, 'https://autre.test/deux')
    const foreign = await add(other.id, first.id, 'https://lecture.test/manga/un')

    const sites = await client.get('/api/reading-sites').loginAs(reader)
    assert.sameDeepMembers(sites.body(), [
      { host: 'autre.test', links: 1 },
      { host: 'lecture.test', links: 1 },
    ])
    const moved = await client
      .put('/api/reading-sites')
      .loginAs(reader)
      .json({ from: 'lecture.test', to: 'LECTURE2.test' })
    moved.assertStatus(200)
    moved.assertBody({ updated: 1 })
    await mine.refresh()
    await foreign.refresh()
    assert.equal(mine.personalLink, 'https://lecture2.test/manga/un/?p=1')
    assert.equal(foreign.personalLink, 'https://lecture.test/manga/un')

    const invalid = await client
      .put('/api/reading-sites')
      .loginAs(reader)
      .json({ from: 'lecture2.test', to: 'evil.test/x' })
    invalid.assertStatus(422)
  })
})

test.group('Decoupage de l ancienne description', () => {
  test('langue, sources et blocs de liens', ({ assert }) => {
    assert.deepEqual(
      splitDescription(
        'The hero is back in the past.\n\n[Original Novel](https://a.test) \n\n**Official:**\n[X](https://b.test)\n\nSource : https://www.mangaupdates.com/series/abc1234/titre'
      ),
      {
        descriptionFr: null,
        descriptionEn: 'The hero is back in the past.',
        mangaupdatesId: 'abc1234',
        mangadexId: null,
      }
    )
    const id = '11111111-2222-4333-8444-555555555555'
    assert.deepEqual(
      splitDescription(
        `Dans un monde de donjons, le héros est seul.\n\nSource : https://mangadex.org/title/${id}`
      ),
      {
        descriptionFr: 'Dans un monde de donjons, le héros est seul.',
        descriptionEn: null,
        mangaupdatesId: null,
        mangadexId: id,
      }
    )
    assert.deepEqual(splitDescription(null), {
      descriptionFr: null,
      descriptionEn: null,
      mangaupdatesId: null,
      mangadexId: null,
    })
  })
})
