import { test } from '@japa/runner'
import { randomUUID } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import { testUser } from '#tests/helpers/auth'
import Webtoon from '#models/webtoon'
import WebtoonTitle from '#models/webtoon_title'

// Mots inventes : aucun risque de collision (egalite ou inclusion) avec
// d'autres donnees de la base de test ou de developpement.
const PREFIX = 'Zorvalique'

type AlternativeTitleBody = { title: string; language: string }
type WebtoonBody = { id: string; title: string; alternativeTitles: AlternativeTitleBody[] }

async function cleanup() {
  await Webtoon.query().whereILike('title', `%${PREFIX}%`).delete()
}

test.group('Webtoons API - titres alternatifs', (group) => {
  group.each.setup(cleanup)
  group.each.teardown(cleanup)

  test('POST cree les titres alternatifs et GET les renvoie', async ({ client, assert }) => {
    const created = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({
        title: `${PREFIX} Un`,
        author: 'Test',
        alternativeTitles: [
          { title: 'Zorvalique Coreen', language: 'ko' },
          { title: 'Zorvalique Anglais', language: 'en' },
        ],
      })
    created.assertStatus(201)
    const body = created.body() as WebtoonBody
    assert.deepEqual(
      body.alternativeTitles.map(({ title, language }) => ({ title, language })),
      [
        { title: 'Zorvalique Anglais', language: 'en' },
        { title: 'Zorvalique Coreen', language: 'ko' },
      ]
    )
    assert.notProperty(body, 'normalizedTitle')
    assert.notProperty(body.alternativeTitles[0], 'normalizedTitle')

    const shown = await client.get(`/api/webtoons/${body.id}`).loginAs(await testUser())
    shown.assertStatus(200)
    assert.lengthOf((shown.body() as WebtoonBody).alternativeTitles, 2)

    const list = await client.get('/api/webtoons').loginAs(await testUser())
    const inList = (list.body() as WebtoonBody[]).find((webtoon) => webtoon.id === body.id)
    assert.lengthOf(inList!.alternativeTitles, 2)
  })

  test('POST ignore les doublons au sein du meme webtoon', async ({ client, assert }) => {
    const created = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({
        title: `${PREFIX} Deux`,
        author: 'Test',
        alternativeTitles: [
          { title: 'zorvalique deux', language: 'fr' },
          { title: 'Brumevent', language: 'en' },
          { title: 'BRUMÉVENT', language: 'fr' },
        ],
      })
    created.assertStatus(201)
    const titles = (created.body() as WebtoonBody).alternativeTitles
    assert.deepEqual(
      titles.map(({ title, language }) => ({ title, language })),
      [{ title: 'Brumevent', language: 'en' }]
    )
  })

  test('POST refuse une langue hors liste', async ({ client }) => {
    const response = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({
        title: `${PREFIX} Langue`,
        author: 'Test',
        alternativeTitles: [{ title: 'Zorvalique Klingon', language: 'tlh' }],
      })
    response.assertStatus(422)
  })

  test('PUT remplace la liste complete, absent = inchange', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: `${PREFIX} Trois`, author: 'Test' })
    await webtoon.related('alternativeTitles').create({ title: 'Ancien titre zv', language: 'fr' })

    const unchanged = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({ title: webtoon.title, author: 'Test' })
    unchanged.assertStatus(200)
    assert.lengthOf((unchanged.body() as WebtoonBody).alternativeTitles, 1)

    const replaced = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({
        title: webtoon.title,
        author: 'Test',
        alternativeTitles: [{ title: 'Nouveau titre zv', language: 'ja' }],
      })
    replaced.assertStatus(200)
    assert.deepEqual(
      (replaced.body() as WebtoonBody).alternativeTitles.map(({ title }) => title),
      ['Nouveau titre zv']
    )

    const emptied = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({ title: webtoon.title, author: 'Test', alternativeTitles: [] })
    emptied.assertStatus(200)
    assert.lengthOf((emptied.body() as WebtoonBody).alternativeTitles, 0)
  })

  test('la suppression definitive du webtoon supprime ses titres alternatifs', async ({
    client,
    assert,
  }) => {
    const webtoon = await Webtoon.create({ title: `${PREFIX} Quatre`, author: 'Test' })
    await webtoon.related('alternativeTitles').create({ title: 'Titre cascade zv', language: 'en' })

    // Corbeille (etape 19) : les titres restent tant que le webtoon y est.
    const trashed = await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    trashed.assertStatus(204)
    assert.lengthOf(await WebtoonTitle.query().where('webtoon_id', webtoon.id), 1)

    const response = await client.delete(`/api/trash/${webtoon.id}`).loginAs(await testUser())
    response.assertStatus(204)
    assert.lengthOf(await WebtoonTitle.query().where('webtoon_id', webtoon.id), 0)
  })

  test('les hooks remplissent normalized_title', async ({ assert }) => {
    const webtoon = await Webtoon.create({ title: `${PREFIX}  Élan: Cinq`, author: 'Test' })
    const alternative = await webtoon
      .related('alternativeTitles')
      .create({ title: 'Ça  Va-Bien', language: 'fr' })
    assert.equal(webtoon.normalizedTitle, 'zorvalique elan cinq')
    assert.equal(alternative.normalizedTitle, 'ca va bien')

    webtoon.title = `${PREFIX} Élan Six`
    await webtoon.save()
    assert.equal(webtoon.normalizedTitle, 'zorvalique elan six')
  })
})

test.group('Webtoons API - anti-doublon (422)', (group) => {
  group.each.setup(cleanup)
  group.each.teardown(cleanup)

  test('POST et PUT refusent un titre de plus de 255 caracteres', async ({ client }) => {
    const tooLong = `${PREFIX} ${'x'.repeat(256 - PREFIX.length - 1)}`
    const created = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({ title: tooLong, author: 'Test' })
    created.assertStatus(422)

    const webtoon = await Webtoon.create({ title: `${PREFIX} Long`, author: 'Test' })
    const updated = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({ title: tooLong, author: 'Test' })
    updated.assertStatus(422)
  })

  test('POST concurrents du meme titre : un 201, un 422, jamais de 500', async ({
    client,
    assert,
  }) => {
    // Les deux requetes peuvent passer le validator avant l'INSERT de
    // l'autre : la contrainte UNIQUE tranche (23505 traduit en 422).
    const user = await testUser()
    const send = () =>
      client
        .post('/api/webtoons')
        .loginAs(user)
        .json({ title: `${PREFIX} Course`, author: 'Test' })
    const responses = await Promise.all([send(), send()])
    const statuses = responses.map((r) => r.status()).sort()
    assert.deepEqual(statuses, [201, 422])
  })

  test('POST refuse un titre egal, aux accents/casse/ponctuation pres', async ({ client }) => {
    await Webtoon.create({ title: `${PREFIX} Héroïne`, author: 'Test' })

    const response = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({ title: `${PREFIX.toUpperCase()} - heroine!`, author: 'Test' })
    response.assertStatus(422)
  })

  test("POST refuse un titre egal au titre alternatif d'un autre", async ({ client }) => {
    const webtoon = await Webtoon.create({ title: `${PREFIX} Original`, author: 'Test' })
    await webtoon
      .related('alternativeTitles')
      .create({ title: 'Zorvalique Traduit', language: 'fr' })

    const response = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({ title: 'zorvalique  traduit', author: 'Test' })
    response.assertStatus(422)
  })

  test("POST refuse un titre alternatif egal au titre d'un autre", async ({ client, assert }) => {
    await Webtoon.create({ title: `${PREFIX} Existant`, author: 'Test' })

    const response = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({
        title: `${PREFIX} Nouveau`,
        author: 'Test',
        alternativeTitles: [{ title: 'ZORVALIQUE EXISTANT', language: 'en' }],
      })
    response.assertStatus(422)
    assert.equal(
      (response.body() as { errors: { field: string }[] }).errors[0].field,
      'alternativeTitles.0.title'
    )
  })

  test("PUT refuse un titre alternatif egal a l'alternatif d'un autre", async ({ client }) => {
    const other = await Webtoon.create({ title: `${PREFIX} Autre`, author: 'Test' })
    await other.related('alternativeTitles').create({ title: 'Zorvalique Pris', language: 'fr' })
    const webtoon = await Webtoon.create({ title: `${PREFIX} Edite`, author: 'Test' })

    const response = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({
        title: webtoon.title,
        author: 'Test',
        alternativeTitles: [{ title: 'zorvalique pris', language: 'en' }],
      })
    response.assertStatus(422)
  })

  test('PUT accepte ses propres titres et refuse un titre normalise pris', async ({ client }) => {
    const webtoon = await Webtoon.create({ title: `${PREFIX} Soi`, author: 'Test' })
    await webtoon.related('alternativeTitles').create({ title: 'Zorvalique Moi', language: 'fr' })
    await Webtoon.create({ title: `${PREFIX} Voisin`, author: 'Test' })

    const kept = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({
        title: 'Zorvalique MOI',
        author: 'Test',
        alternativeTitles: [{ title: `${PREFIX} Soi`, language: 'fr' }],
      })
    kept.assertStatus(200)

    const taken = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({ title: `${PREFIX} voisin!`, author: 'Test' })
    taken.assertStatus(422)
  })

  test('PUT laisse modifier une fiche dont le titre normalise est deja en conflit', async ({
    client,
  }) => {
    // Situation possible pour des donnees anterieures a l'etape 16.
    await Webtoon.create({ title: `${PREFIX} Ancien`, author: 'Test' })
    const webtoon = await Webtoon.create({ title: `${PREFIX} ANCIEN`, author: 'Test' })

    const response = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({ title: webtoon.title, author: 'Nouvel auteur' })
    response.assertStatus(200)
  })
})

test.group('Webtoons API - check-duplicate', (group) => {
  group.each.setup(cleanup)
  group.each.teardown(cleanup)

  type Duplicate = { id: string; title: string; matchedTitle: string }

  test('trouve un titre egal sans casse ni accents', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: `${PREFIX} Écume`, author: 'Test' })

    const response = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: 'zorvalique ECUME' })
    response.assertStatus(200)
    assert.deepEqual(response.body(), [
      { id: webtoon.id, title: webtoon.title, matchedTitle: webtoon.title },
    ])
  })

  test('trouve par titre alternatif et renvoie le titre trouve', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: `${PREFIX} Principal`, author: 'Test' })
    await webtoon
      .related('alternativeTitles')
      .create({ title: 'Grivolune Étoilée', language: 'fr' })

    const response = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: 'grivolune etoilee' })
    assert.deepEqual(response.body(), [
      { id: webtoon.id, title: webtoon.title, matchedTitle: 'Grivolune Étoilée' },
    ])
  })

  test("trouve un titre proche (l'un contient l'autre)", async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: `${PREFIX} Saison`, author: 'Test' })

    // Le titre saisi contient un titre existant.
    const longer = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: 'Zorvalique Saison 2' })
    assert.deepEqual(
      (longer.body() as Duplicate[]).map(({ id }) => id),
      [webtoon.id]
    )

    // Le titre saisi est contenu dans un titre existant.
    const shorter = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: 'valique sai' })
    assert.deepEqual(
      (shorter.body() as Duplicate[]).map(({ id }) => id),
      [webtoon.id]
    )
  })

  test('ignore les inclusions de moins de 4 caracteres', async ({ client, assert }) => {
    await Webtoon.create({ title: `${PREFIX} Court`, author: 'Test' })

    const response = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: 'zor' })
    assert.deepEqual(response.body(), [])
  })

  test('excludeId ignore le webtoon en cours de modification', async ({ client, assert }) => {
    const webtoon = await Webtoon.create({ title: `${PREFIX} Exclu`, author: 'Test' })

    const response = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: webtoon.title, excludeId: webtoon.id })
    assert.deepEqual(response.body(), [])
  })

  test('renvoie au plus 5 webtoons, egalites en premier', async ({ client, assert }) => {
    for (const suffix of ['A', 'B', 'C', 'D', 'E', 'F']) {
      await Webtoon.create({ title: `${PREFIX} Serie ${suffix}`, author: 'Test' })
    }
    const exact = await Webtoon.create({ title: `${PREFIX} Serie`, author: 'Test' })

    const response = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: `${PREFIX} serie` })
    const body = response.body() as Duplicate[]
    assert.lengthOf(body, 5)
    assert.equal(body[0].id, exact.id)
  })

  test("l'egal ressort meme avec plus de 50 titres qui le contiennent", async ({
    client,
    assert,
  }) => {
    // Les 55 titres "Aa ..." se trient avant l'egal : sans tri des egalites
    // avant la limite SQL, l'egal serait coupe.
    await Webtoon.createMany(
      Array.from({ length: 55 }, (_, index) => ({
        title: `Aa ${String(index).padStart(2, '0')} ${PREFIX} Masse`,
        author: 'Test',
      }))
    )
    const exact = await Webtoon.create({ title: `${PREFIX} Masse`, author: 'Test' })

    const response = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: `${PREFIX} masse` })
    const body = response.body() as Duplicate[]
    assert.lengthOf(body, 5)
    assert.equal(body[0].id, exact.id)
  })

  test('valide les parametres', async ({ client }) => {
    const missing = await client.get('/api/webtoons/check-duplicate').loginAs(await testUser())
    missing.assertStatus(422)

    const badId = await client
      .get('/api/webtoons/check-duplicate')
      .loginAs(await testUser())
      .qs({ title: 'x', excludeId: 'abc' })
    badId.assertStatus(422)
  })
})

test.group('Webtoons - retour arriere avant l etape 16 (#120)', (group) => {
  group.each.setup(cleanup)
  group.each.teardown(cleanup)

  test('un ajout sans normalized_title passe, et l enregistrement suivant repare la fiche', async ({
    assert,
  }) => {
    const id = randomUUID()
    const now = new Date()
    // INSERT de l'ancien code : il ne connait pas normalized_title.
    await db
      .table('webtoons')
      .insert({ id, title: `${PREFIX} Écho`, author: 'Test', created_at: now, updated_at: now })

    const webtoon = await Webtoon.findOrFail(id)
    assert.equal(webtoon.normalizedTitle, '')

    await webtoon.merge({ author: 'Autre' }).save()
    await webtoon.refresh()
    assert.equal(webtoon.normalizedTitle, `${PREFIX.toLowerCase()} echo`)
  })
})
