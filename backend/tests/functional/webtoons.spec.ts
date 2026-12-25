import { test } from '@japa/runner'
import { testUser } from '#tests/helpers/auth'
import Webtoon from '#models/webtoon'

const UNSAFE_URLS = [
  'javascript:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  'ftp://example.com/x',
]

test.group('Webtoons API', () => {
  test('GET /api/webtoons renvoie 200 et un tableau', async ({ client, assert }) => {
    const response = await client.get('/api/webtoons').loginAs(await testUser())

    response.assertStatus(200)
    assert.isArray(response.body())
  })

  test('GET /api/webtoons/:id renvoie 404 pour un id inconnu', async ({ client }) => {
    const response = await client
      .get('/api/webtoons/00000000-0000-0000-0000-000000000000')
      .loginAs(await testUser())

    response.assertStatus(404)
  })

  test('GET /api/webtoons/:id renvoie 404 pour un id non UUID', async ({ client }) => {
    const response = await client.get('/api/webtoons/abc').loginAs(await testUser())

    response.assertStatus(404)
  })
})

test.group('Webtoons API - protocoles des URL', () => {
  for (const field of ['links', 'coverUrl']) {
    const value = (url: string) => (field === 'links' ? [{ url, language: 'fr' }] : url)
    for (const url of UNSAFE_URLS) {
      test(`POST /api/webtoons refuse ${field} = ${url}`, async ({ client }) => {
        const response = await client
          .post('/api/webtoons')
          .loginAs(await testUser())
          .json({ title: `Test protocole ${field} ${url}`, author: 'Test', [field]: value(url) })

        response.assertStatus(422)
      })
    }

    test(`PUT /api/webtoons/:id refuse ${field} = javascript:`, async ({ client }) => {
      const webtoon = await Webtoon.create({ title: `Test PUT protocole ${field}`, author: 'Test' })
      try {
        const response = await client
          .put(`/api/webtoons/${webtoon.id}`)
          .loginAs(await testUser())
          .json({ title: webtoon.title, author: 'Test', [field]: value('javascript:alert(1)') })

        response.assertStatus(422)
      } finally {
        await webtoon.delete()
      }
    })
  }

  test('POST /api/webtoons accepte des URL https', async ({ client }) => {
    const response = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({
        title: 'Test protocole https',
        author: 'Test',
        links: [{ url: 'https://www.webtoons.com/fr/webtoon', language: 'fr' }],
        coverUrl: 'https://example.com/cover.jpg',
      })
    try {
      response.assertStatus(201)
    } finally {
      await Webtoon.query().where('title', 'Test protocole https').delete()
    }
  })

  test('POST /api/webtoons refuse un coverUrl en http', async ({ client, assert }) => {
    const response = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({ title: 'Test cover http POST', author: 'Test', coverUrl: 'http://example.com/c.jpg' })

    response.assertStatus(422)
    assert.include(JSON.stringify(response.body()), 'coverUrl')
  })

  test('PUT /api/webtoons/:id refuse un coverUrl en http', async ({ client }) => {
    const webtoon = await Webtoon.create({ title: 'Test cover http PUT', author: 'Test' })
    try {
      const response = await client
        .put(`/api/webtoons/${webtoon.id}`)
        .loginAs(await testUser())
        .json({ title: webtoon.title, author: 'Test', coverUrl: 'http://example.com/c.jpg' })

      response.assertStatus(422)
    } finally {
      await webtoon.delete()
    }
  })

  test('PUT /api/webtoons/:id accepte un coverUrl en https', async ({ client }) => {
    const webtoon = await Webtoon.create({ title: 'Test cover https PUT', author: 'Test' })
    try {
      const response = await client
        .put(`/api/webtoons/${webtoon.id}`)
        .loginAs(await testUser())
        .json({ title: webtoon.title, author: 'Test', coverUrl: 'https://example.com/c.jpg' })

      response.assertStatus(200)
    } finally {
      await webtoon.delete()
    }
  })

  test('PUT /api/webtoons/:id efface les champs envoyes a null', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Test champs effaces PUT',
      author: 'Test',
      descriptionFr: 'Texte',
      coverUrl: 'https://example.com/c.jpg',
      chaptersTotal: 12,
      artist: 'Dessin',
      originCountry: 'KR',
      releaseStart: '2020',
    })
    const cleared = {
      descriptionFr: null,
      coverUrl: null,
      chaptersTotal: null,
      artist: null,
      originCountry: null,
      releaseStart: null,
    }
    try {
      const response = await client
        .put(`/api/webtoons/${webtoon.id}`)
        .loginAs(await testUser())
        .json({ title: webtoon.title, author: 'Test', ...cleared })

      response.assertStatus(200)
      const fresh = await Webtoon.findOrFail(webtoon.id)
      assert.containSubset(fresh.serialize(), cleared)
    } finally {
      await webtoon.delete()
    }
  })

  test('POST /api/webtoons accepte un lien en http', async ({ client }) => {
    const title = 'Test link http POST'
    try {
      const response = await client
        .post('/api/webtoons')
        .loginAs(await testUser())
        .json({
          title,
          author: 'Test',
          links: [{ url: 'http://www.webtoons.com/w', language: 'fr' }],
        })

      response.assertStatus(201)
    } finally {
      await Webtoon.query().where('title', title).delete()
    }
  })

  test('PUT /api/webtoons/:id accepte un lien en http', async ({ client }) => {
    const webtoon = await Webtoon.create({ title: 'Test link http PUT', author: 'Test' })
    try {
      const response = await client
        .put(`/api/webtoons/${webtoon.id}`)
        .loginAs(await testUser())
        .json({
          title: webtoon.title,
          author: 'Test',
          links: [{ url: 'http://www.webtoons.com/w', language: 'fr' }],
        })

      response.assertStatus(200)
    } finally {
      await webtoon.delete()
    }
  })

  test('PUT sans coverUrl laisse intact un cover_url http preexistant', async ({
    client,
    assert,
  }) => {
    const legacy = 'http://example.com/legacy.jpg'
    const webtoon = await Webtoon.create({
      title: 'Test cover legacy',
      author: 'Test',
      coverUrl: legacy,
    })
    try {
      const response = await client
        .put(`/api/webtoons/${webtoon.id}`)
        .loginAs(await testUser())
        .json({ title: webtoon.title, author: 'Autre' })

      response.assertStatus(200)
      const fresh = await Webtoon.findOrFail(webtoon.id)
      assert.equal(fresh.coverUrl, legacy)
    } finally {
      await webtoon.delete()
    }
  })
})

test.group('Webtoons API - informations et liens', (group) => {
  group.each.teardown(async () => {
    await Webtoon.query().where('title', 'Test informations').delete()
  })

  const details = {
    artist: 'Dessinatrice',
    originCountry: 'KR',
    releaseStart: '2020-05',
    releaseEnd: '2020',
    latestChapterFr: 12,
    latestChapterEn: 20,
    links: [
      { url: 'https://www.webtoons.com/fr/titre', language: 'fr' },
      { url: 'https://tapas.io/titre', language: 'en' },
    ],
  }

  test('creation puis modification : ordre des liens et champs absents conserves', async ({
    client,
    assert,
  }) => {
    const user = await testUser()
    const created = await client
      .post('/api/webtoons')
      .loginAs(user)
      .json({ title: 'Test informations', author: 'Test', ...details })
    created.assertStatus(201)
    assert.containSubset(created.body(), details)

    const base = { title: 'Test informations', author: 'Test' }
    const url = `/api/webtoons/${created.body().id}`
    const untouched = await client.put(url).loginAs(user).json(base)
    untouched.assertStatus(200)
    assert.deepEqual(untouched.body().links, details.links)

    const reversed = [...details.links].reverse()
    const updated = await client
      .put(url)
      .loginAs(user)
      .json({ ...base, links: reversed })
    assert.deepEqual(updated.body().links, reversed)
  })

  for (const [name, fields] of Object.entries({
    'date impossible': { releaseStart: '2021-02-30' },
    'fin avant le debut': { releaseStart: '2021-06', releaseEnd: '2021-05' },
    'pays inconnu': { originCountry: 'XX' },
    'chapitre nul': { latestChapterFr: 0 },
    'lien en double': { links: [details.links[0], details.links[0]] },
    'langue de lien inconnue': { links: [{ url: 'https://tapas.io', language: 'xx' }] },
    'site non officiel': { links: [{ url: 'https://example.com/lire', language: 'fr' }] },
    'faux site officiel': { links: [{ url: 'https://tapas.io.example.com', language: 'fr' }] },
  })) {
    test(`refuse : ${name}`, async ({ client }) => {
      const response = await client
        .post('/api/webtoons')
        .loginAs(await testUser())
        .json({ title: 'Test informations', author: 'Test', ...fields })
      response.assertStatus(422)
    })
  }
})
