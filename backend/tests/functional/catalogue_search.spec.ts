import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Genre from '#models/genre'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { createUser } from '#tests/helpers/auth'

const titles = (body: { data: { title: string }[] }) => body.data.map(({ title }) => title)

test.group('GET /api/catalogue', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  async function seed() {
    const romance = await Genre.findByOrFail('slug', 'romance')
    const action = await Genre.findByOrFail('slug', 'action')
    const [aube, brume, zephyr] = await Webtoon.createMany([
      {
        title: 'Zqélia Aube',
        author: 'Zq Autrice',
        chaptersTotal: 10,
        originCountry: 'KR',
      },
      { title: 'Zqelia brume 100%', author: 'Zq Auteur', artist: 'Zq Dessin', originCountry: 'JP' },
      { title: 'Zqelia Zéphyr', author: 'Zq Auteur', chaptersTotal: 90 },
    ])
    await aube.related('genres').attach([romance.id, action.id])
    await brume.related('genres').attach([romance.id])
    await brume.related('alternativeTitles').create({ title: 'Zqelia Mist', language: 'en' })
    await aube.related('links').create({ url: 'https://tapas.io/zq', language: 'en', position: 0 })
    return { aube, brume, zephyr }
  }

  test('pages : total, derniere page, page trop grande', async ({ client, assert }) => {
    await seed()
    const first = await client.get('/api/catalogue').qs({ q: 'zqelia', perPage: 2 })
    first.assertStatus(200)
    assert.deepEqual(titles(first.body()), ['Zqélia Aube', 'Zqelia brume 100%'])
    assert.deepEqual(first.body().meta, {
      total: 3,
      page: 1,
      perPage: 2,
      lastPage: 2,
      approximate: false,
    })
    const beyond = await client.get('/api/catalogue').qs({ q: 'zqelia', perPage: 2, page: 99 })
    assert.deepEqual(titles(beyond.body()), ['Zqelia Zéphyr'])
    assert.equal(beyond.body().meta.page, 2)
  })

  test('faute de frappe : titres proches, seulement sans resultat exact', async ({
    client,
    assert,
  }) => {
    await Webtoon.createMany([
      { title: 'Zqarchiviste Omniscient', author: 'Zq Auteur' },
      { title: 'Tower of Zq', author: 'SIU' },
    ])
    const search = async (q: string) => {
      const response = await client.get('/api/catalogue').qs({ q })
      return response.body()
    }

    const typo = await search('zqarchivste omnicient')
    assert.equal(titles(typo)[0], 'Zqarchiviste Omniscient')
    assert.isTrue(typo.meta.approximate)

    const exact = await search('zqarchiviste')
    assert.isFalse(exact.meta.approximate)

    const nothing = await search('xqwzkj vbnmpl')
    assert.deepEqual(titles(nothing), [])
    assert.isFalse(nothing.meta.approximate)
  })

  test('recherche sans casse ni accents : titre, titre alternatif, auteur, artiste', async ({
    client,
    assert,
  }) => {
    await seed()
    for (const [q, expected] of [
      ['ZQÉLIA AUBE', ['Zqélia Aube']],
      ['zqelia mist', ['Zqelia brume 100%']],
      ['zq dessin', ['Zqelia brume 100%']],
      ['zq autrice', ['Zqélia Aube']],
      // % et _ sont du texte, pas des jokers.
      ['brume 100%', ['Zqelia brume 100%']],
      ['zq_autrice', []],
    ] as const) {
      const response = await client.get('/api/catalogue').qs({ q })
      assert.deepEqual(titles(response.body()), [...expected], q)
    }
  })

  test('filtres cumules et tris', async ({ client, assert }) => {
    await seed()
    const search = async (qs: Record<string, string>) => {
      const response = await client.get('/api/catalogue').qs({ q: 'zqelia', ...qs })
      response.assertStatus(200)
      return titles(response.body())
    }
    assert.lengthOf(await search({ genre: 'romance' }), 2)
    assert.deepEqual(await search({ genre: 'romance', country: 'JP' }), ['Zqelia brume 100%'])
    assert.deepEqual(await search({ genre: 'action' }), ['Zqélia Aube'])
    assert.deepEqual(await search({ author: 'autrice' }), ['Zqélia Aube'])
    assert.deepEqual(await search({ sort: 'chapters' }), [
      'Zqelia Zéphyr',
      'Zqélia Aube',
      'Zqelia brume 100%',
    ])
    const invalid = await client.get('/api/catalogue').qs({ perPage: 5000 })
    invalid.assertStatus(422)
  })

  test('statut et entrees : ceux du compte connecte, rien pour un visiteur', async ({
    client,
    assert,
  }) => {
    const { aube } = await seed()
    const reader = await createUser('zq-lectrice')
    const other = await createUser('zq-lecteur')
    await UserWebtoon.create({
      userId: reader.id,
      webtoonId: aube.id,
      status: 'reading',
      chaptersRead: 4,
    })
    const qs = { q: 'zqelia' }

    const mine = await client
      .get('/api/catalogue')
      .qs({ ...qs, status: 'reading' })
      .loginAs(reader)
    assert.deepEqual(titles(mine.body()), ['Zqélia Aube'])
    assert.equal(mine.body().entries[0].chaptersRead, 4)
    assert.notProperty(mine.body().entries[0], 'webtoon')
    assert.lengthOf(mine.body().data[0].links, 1)

    const rest = await client
      .get('/api/catalogue')
      .qs({ ...qs, status: 'none' })
      .loginAs(reader)
    assert.lengthOf(rest.body().data, 2)

    const foreign = await client.get('/api/catalogue').qs(qs).loginAs(other)
    assert.deepEqual(foreign.body().entries, [])

    const visitor = await client.get('/api/catalogue').qs(qs)
    assert.deepEqual(visitor.body().entries, [])
    assert.notInclude(visitor.text(), 'tapas.io')
  })

  test('corbeille exclue, options limitees au catalogue present', async ({ client, assert }) => {
    const { aube, zephyr } = await seed()
    aube.deletedAt = aube.createdAt
    await aube.save()
    const response = await client.get('/api/catalogue').qs({ q: 'zqelia' })
    assert.notInclude(titles(response.body()), 'Zqélia Aube')
    assert.include(titles(response.body()), zephyr.title)
    const slugs = response.body().options.genres.map((genre: { slug: string }) => genre.slug)
    assert.include(slugs, 'romance')
    assert.include(response.body().options.countries, 'JP')
  })
})
