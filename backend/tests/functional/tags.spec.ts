import { test } from '@japa/runner'
import type { Group } from '@japa/runner/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Tag, { TAGS_PER_USER_LIMIT, type TagColor } from '#models/tag'
import User from '#models/user'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { testUser } from '#tests/helpers/auth'

const UNKNOWN_ID = '00000000-0000-0000-0000-000000000000'

/** Meme isolation que user_list.spec.ts : transaction globale annulee. */
function isolateEachTest(group: Group) {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
}

async function createTag(name: string, color: TagColor = 'primary', userId?: string) {
  const currentUser = await testUser()
  const owner = userId ?? currentUser.id
  return Tag.create({ userId: owner, name, color })
}

async function createEntry(title: string, userId?: string) {
  const currentUser = await testUser()
  const owner = userId ?? currentUser.id
  const webtoon = await Webtoon.create({ title, author: 'Test' })
  return UserWebtoon.create({ userId: owner, webtoonId: webtoon.id, status: 'reading' })
}

/**
 * Second utilisateur cree directement en base (pas d'auth en Phase 1),
 * plus recent que l'utilisateur du seeder : testUser() resout
 * toujours ce dernier.
 */
async function createOtherUser() {
  return User.create({
    username: `other-${DateTime.now().toMillis()}`,
    password: 'not-a-real-hash',
    createdAt: DateTime.now().plus({ days: 1 }),
  })
}

async function tagIdsOf(entryId: string) {
  const rows: { tag_id: string }[] = await db
    .from('user_webtoon_tags')
    .where('user_webtoon_id', entryId)
    .select('tag_id')
  return rows.map((row) => row.tag_id).sort()
}

function fieldsOf(body: { errors: Array<{ field?: string }> }) {
  return body.errors.map((error) => error.field)
}

test.group('Tags API - CRUD', (group) => {
  isolateEachTest(group)

  test('GET /api/user/tags renvoie les tags tries par nom avec leur nombre d entrees', async ({
    client,
    assert,
  }) => {
    const zen = await createTag('zen', 'blue')
    const coup = await createTag('Coup de coeur', 'rose')
    const entry = await createEntry('Tags GET')
    await entry.related('tags').attach([coup.id])

    const response = await client.get('/api/user/tags').loginAs(await testUser())

    response.assertStatus(200)
    const body = response.body() as Array<{ id: string; name: string; entriesCount: number }>
    assert.deepEqual(
      body.map((tag) => tag.id),
      [coup.id, zen.id]
    )
    assert.equal(body[0].entriesCount, 1)
    assert.equal(body[1].entriesCount, 0)
    assert.equal((body[0] as unknown as { color: string }).color, 'rose')
  })

  test('POST /api/user/tags cree un tag (201), nom nettoye', async ({ client, assert }) => {
    const response = await client
      .post('/api/user/tags')
      .loginAs(await testUser())
      .json({ name: '  Relecture ', color: 'accent' })

    response.assertStatus(201)
    assert.equal(response.body().name, 'Relecture')
    assert.equal(response.body().color, 'accent')
    assert.equal(response.body().entriesCount, 0)
    const user = await testUser()
    const tag = await Tag.findOrFail(response.body().id)
    assert.equal(tag.userId, user.id)
  })

  test('POST refuse un nom deja pris, sans tenir compte de la casse (422)', async ({
    client,
    assert,
  }) => {
    await createTag('Relecture')

    const response = await client
      .post('/api/user/tags')
      .loginAs(await testUser())
      .json({ name: 'relecture', color: 'blue' })

    response.assertStatus(422)
    assert.deepEqual(fieldsOf(response.body()), ['name'])
    assert.equal(response.body().errors[0].message, 'Tu as déjà un tag avec ce nom.')
  })

  test('POST refuse un nom vide, trop long ou une couleur hors charte (422)', async ({
    client,
    assert,
  }) => {
    const empty = await client
      .post('/api/user/tags')
      .loginAs(await testUser())
      .json({ name: '   ', color: 'primary' })
    empty.assertStatus(422)
    assert.include(fieldsOf(empty.body()), 'name')

    const tooLong = await client
      .post('/api/user/tags')
      .loginAs(await testUser())
      .json({ name: 'a'.repeat(41), color: 'primary' })
    tooLong.assertStatus(422)
    assert.include(fieldsOf(tooLong.body()), 'name')

    const exactly40 = await client
      .post('/api/user/tags')
      .loginAs(await testUser())
      .json({ name: 'b'.repeat(40), color: 'primary' })
    exactly40.assertStatus(201)

    const hex = await client
      .post('/api/user/tags')
      .loginAs(await testUser())
      .json({ name: 'Hex', color: '#ff0000' })
    hex.assertStatus(422)
    assert.deepEqual(fieldsOf(hex.body()), ['color'])

    const missing = await client
      .post('/api/user/tags')
      .loginAs(await testUser())
      .json({ name: 'Sans couleur' })
    missing.assertStatus(422)
    assert.deepEqual(fieldsOf(missing.body()), ['color'])
  })

  test('POST refuse un tag au-dela de la limite par utilisateur (422)', async ({
    client,
    assert,
  }) => {
    const user = await testUser()
    const existing = await Tag.query().where('userId', user.id).count('* as total')
    const missing = TAGS_PER_USER_LIMIT - Number(existing[0].$extras.total)
    for (let i = 0; i < missing; i++) {
      await createTag(`Limite ${i}`)
    }

    const response = await client
      .post('/api/user/tags')
      .loginAs(await testUser())
      .json({ name: 'Un de trop', color: 'blue' })

    response.assertStatus(422)
    assert.match(response.body().errors[0].message, /limite de 50 tags/)
    assert.isNull(await Tag.findBy('name', 'Un de trop'))
  })

  test('PUT /api/user/tags/:id renomme et change la couleur', async ({ client, assert }) => {
    const tag = await createTag('Relecture', 'primary')
    const entry = await createEntry('Tags PUT')
    await entry.related('tags').attach([tag.id])

    const rename = await client
      .put(`/api/user/tags/${tag.id}`)
      .loginAs(await testUser())
      .json({ name: 'A relire' })
    rename.assertStatus(200)
    assert.equal(rename.body().name, 'A relire')
    assert.equal(rename.body().color, 'primary')
    assert.equal(rename.body().entriesCount, 1)

    const recolor = await client
      .put(`/api/user/tags/${tag.id}`)
      .loginAs(await testUser())
      .json({ color: 'beige' })
    recolor.assertStatus(200)
    assert.equal(recolor.body().name, 'A relire')
    assert.equal(recolor.body().color, 'beige')

    // Changer seulement la casse de son propre nom n'est pas un doublon.
    const sameName = await client
      .put(`/api/user/tags/${tag.id}`)
      .loginAs(await testUser())
      .json({ name: 'A RELIRE' })
    sameName.assertStatus(200)
    assert.equal(sameName.body().name, 'A RELIRE')
  })

  test('PUT refuse le nom d un autre tag, sans casse, et une couleur invalide (422)', async ({
    client,
    assert,
  }) => {
    await createTag('Favori')
    const tag = await createTag('Autre')

    const duplicate = await client
      .put(`/api/user/tags/${tag.id}`)
      .loginAs(await testUser())
      .json({ name: 'FAVORI' })
    duplicate.assertStatus(422)
    assert.deepEqual(fieldsOf(duplicate.body()), ['name'])

    const color = await client
      .put(`/api/user/tags/${tag.id}`)
      .loginAs(await testUser())
      .json({ color: 'red' })
    color.assertStatus(422)
    assert.deepEqual(fieldsOf(color.body()), ['color'])

    await tag.refresh()
    assert.equal(tag.name, 'Autre')
    assert.equal(tag.color, 'primary')
  })

  test('PUT et DELETE sur un tag inconnu renvoient 404', async ({ client }) => {
    const put = await client
      .put(`/api/user/tags/${UNKNOWN_ID}`)
      .loginAs(await testUser())
      .json({ name: 'X' })
    put.assertStatus(404)
    const del = await client.delete(`/api/user/tags/${UNKNOWN_ID}`).loginAs(await testUser())
    del.assertStatus(404)
  })

  test('DELETE retire le tag des entrees sans toucher aux entrees (204)', async ({
    client,
    assert,
  }) => {
    const tag = await createTag('Ephemere')
    const kept = await createTag('Garde')
    const entry = await createEntry('Tags DELETE')
    await entry.related('tags').attach([tag.id, kept.id])

    const response = await client.delete(`/api/user/tags/${tag.id}`).loginAs(await testUser())

    response.assertStatus(204)
    assert.isNull(await Tag.find(tag.id))
    assert.exists(await UserWebtoon.find(entry.id))
    assert.deepEqual(await tagIdsOf(entry.id), [kept.id])
  })

  test('retirer une entree de la liste garde ses tags', async ({ client, assert }) => {
    const tag = await createTag('Survivant')
    const entry = await createEntry('Tags entree supprimee')
    await entry.related('tags').attach([tag.id])

    const response = await client.delete(`/api/user/list/${entry.id}`).loginAs(await testUser())

    response.assertStatus(204)
    assert.exists(await Tag.find(tag.id))
    assert.deepEqual(await tagIdsOf(entry.id), [])
  })
})

test.group('Tags API - assignation aux entrees', (group) => {
  isolateEachTest(group)

  test('PUT /api/user/list/:id avec tagIds remplace les tags de l entree', async ({
    client,
    assert,
  }) => {
    const a = await createTag('Alpha', 'blue')
    const b = await createTag('Beta', 'rose')
    const c = await createTag('Gamma')
    const entry = await createEntry('Tags assignation')

    const first = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ tagIds: [b.id, a.id] })
    first.assertStatus(200)
    // Tries par nom dans la reponse.
    assert.deepEqual(
      first.body().tags.map((tag: { name: string }) => tag.name),
      ['Alpha', 'Beta']
    )
    assert.notProperty(first.body().tags[0], 'meta')

    const replaced = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ tagIds: [c.id] })
    replaced.assertStatus(200)
    assert.deepEqual(await tagIdsOf(entry.id), [c.id])

    // Champ absent = inchange.
    const untouched = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ comment: 'Note' })
    untouched.assertStatus(200)
    assert.deepEqual(await tagIdsOf(entry.id), [c.id])
    assert.lengthOf(untouched.body().tags, 1)

    const cleared = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ tagIds: [] })
    cleared.assertStatus(200)
    assert.deepEqual(cleared.body().tags, [])
    assert.deepEqual(await tagIdsOf(entry.id), [])
  })

  test('PUT refuse un tag inconnu ou en double, sans rien modifier (422)', async ({
    client,
    assert,
  }) => {
    const tag = await createTag('Existant')
    const entry = await createEntry('Tags inconnus')
    await entry.related('tags').attach([tag.id])

    const unknown = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ tagIds: [UNKNOWN_ID], comment: 'ne doit pas passer' })
    unknown.assertStatus(422)
    assert.deepEqual(fieldsOf(unknown.body()), ['tagIds'])
    // Transaction annulee : ni les tags ni le commentaire n'ont change.
    assert.deepEqual(await tagIdsOf(entry.id), [tag.id])
    await entry.refresh()
    assert.isNull(entry.comment)

    const duplicated = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ tagIds: [tag.id, tag.id] })
    duplicated.assertStatus(422)

    const notUuid = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ tagIds: ['abc'] })
    notUuid.assertStatus(422)
  })

  test('POST /api/user/list accepte tagIds et GET /api/user/list renvoie les tags', async ({
    client,
    assert,
  }) => {
    const tag = await createTag('Des la creation', 'accent')
    const webtoon = await Webtoon.create({ title: 'Tags POST liste', author: 'Test' })

    const created = await client
      .post('/api/user/list')
      .loginAs(await testUser())
      .json({ webtoonId: webtoon.id, status: 'plan_to_read', tagIds: [tag.id] })
    created.assertStatus(201)
    assert.deepEqual(
      created.body().tags.map((t: { id: string }) => t.id),
      [tag.id]
    )

    const list = await client.get('/api/user/list').loginAs(await testUser())
    list.assertStatus(200)
    const found = list.body().find((row: { id: string }) => row.id === created.body().id)
    assert.deepEqual(
      found.tags.map((t: { name: string; color: string }) => [t.name, t.color]),
      [['Des la creation', 'accent']]
    )
    // Toute entree porte un tableau tags, meme vide.
    for (const row of list.body()) assert.isArray(row.tags)
  })

  test('POST /api/user/list avec un tag inconnu ne cree pas l entree (422)', async ({
    client,
    assert,
  }) => {
    const webtoon = await Webtoon.create({ title: 'Tags POST invalide', author: 'Test' })

    const response = await client
      .post('/api/user/list')
      .loginAs(await testUser())
      .json({ webtoonId: webtoon.id, status: 'reading', tagIds: [UNKNOWN_ID] })

    response.assertStatus(422)
    assert.deepEqual(fieldsOf(response.body()), ['tagIds'])
    assert.isNull(await UserWebtoon.findBy('webtoonId', webtoon.id))
  })

  test('PATCH progress renvoie toujours les tags de l entree', async ({ client, assert }) => {
    const tag = await createTag('Progression')
    const entry = await createEntry('Tags progress')
    await entry.related('tags').attach([tag.id])

    const response = await client
      .patch(`/api/user/list/${entry.id}/progress`)
      .loginAs(await testUser())
      .json({ chaptersRead: 3 })

    response.assertStatus(200)
    assert.deepEqual(
      response.body().tags.map((t: { id: string }) => t.id),
      [tag.id]
    )
  })
})

test.group('Tags API - updated_at de l entree', (group) => {
  isolateEachTest(group)

  test('changer seulement les tags met a jour updated_at, pas un envoi identique', async ({
    client,
    assert,
  }) => {
    const tag = await createTag('Tri')
    const entry = await createEntry('Tags updated_at')
    const old = DateTime.fromISO('2020-01-01T00:00:00Z')
    await db.from('user_webtoons').where('id', entry.id).update({ updated_at: old.toJSDate() })

    const changed = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ tagIds: [tag.id] })
    changed.assertStatus(200)
    await entry.refresh()
    assert.isTrue(entry.updatedAt > old.plus({ days: 1 }))

    await db.from('user_webtoons').where('id', entry.id).update({ updated_at: old.toJSDate() })
    const same = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ tagIds: [tag.id] })
    same.assertStatus(200)
    await entry.refresh()
    assert.equal(entry.updatedAt.toMillis(), old.toMillis())
    // Aucun reading_logs : seul chaptersRead en ecrit.
    const logs = await db.from('reading_logs').where('user_webtoon_id', entry.id)
    assert.lengthOf(logs, 0)
  })
})

test.group('Tags API - isolation entre utilisateurs', (group) => {
  isolateEachTest(group)

  test('les tags d un autre utilisateur sont invisibles et intouchables', async ({
    client,
    assert,
  }) => {
    const other = await createOtherUser()
    const foreign = await createTag('Secret', 'rose', other.id)

    const list = await client.get('/api/user/tags').loginAs(await testUser())
    list.assertStatus(200)
    assert.notInclude(
      list.body().map((tag: { id: string }) => tag.id),
      foreign.id
    )

    const put = await client
      .put(`/api/user/tags/${foreign.id}`)
      .loginAs(await testUser())
      .json({ name: 'Vole' })
    put.assertStatus(404)
    const del = await client.delete(`/api/user/tags/${foreign.id}`).loginAs(await testUser())
    del.assertStatus(404)

    await foreign.refresh()
    assert.equal(foreign.name, 'Secret')
  })

  test('un tag d un autre utilisateur ne peut pas etre assigne (422)', async ({
    client,
    assert,
  }) => {
    const other = await createOtherUser()
    const foreign = await createTag('Etranger', 'blue', other.id)
    const mine = await createTag('Le mien')
    const entry = await createEntry('Tags isolation')

    const response = await client
      .put(`/api/user/list/${entry.id}`)
      .loginAs(await testUser())
      .json({ tagIds: [mine.id, foreign.id] })

    response.assertStatus(422)
    assert.deepEqual(fieldsOf(response.body()), ['tagIds'])
    assert.deepEqual(await tagIdsOf(entry.id), [])
  })

  test('deux utilisateurs peuvent avoir un tag du meme nom', async ({ client }) => {
    const other = await createOtherUser()
    await createTag('Relecture', 'blue', other.id)

    const response = await client
      .post('/api/user/tags')
      .loginAs(await testUser())
      .json({ name: 'RELECTURE', color: 'blue' })

    response.assertStatus(201)
  })
})

/*
 * Concurrence : PAS de transaction globale (voir reading_history.spec.ts).
 * Chaque requete prend sa propre connexion, les verrous sont reellement
 * exerces ; les tags crees sont supprimes a la main.
 */
test.group('Tags API - requetes simultanees', (group) => {
  const PREFIX = `Concurrence ${DateTime.now().toMillis()}`
  group.each.teardown(async () => {
    await Tag.query().where('name', 'like', `${PREFIX}%`).delete()
  })

  test('deux POST paralleles du meme nom (casse differente) : 201 et 422', async ({
    client,
    assert,
  }) => {
    const responses = await Promise.all([
      client
        .post('/api/user/tags')
        .loginAs(await testUser())
        .json({ name: `${PREFIX} relecture`, color: 'blue' }),
      client
        .post('/api/user/tags')
        .loginAs(await testUser())
        .json({ name: `${PREFIX} RELECTURE`, color: 'rose' }),
    ])

    assert.deepEqual(responses.map((response) => response.status()).sort(), [201, 422])
    const failed = responses.find((response) => response.status() === 422)!
    assert.deepEqual(fieldsOf(failed.body()), ['name'])
    const stored = await Tag.query().where('name', 'like', `${PREFIX}%`)
    assert.lengthOf(stored, 1)
  })

  test('creations paralleles a la limite : une seule passe', async ({ client, assert }) => {
    const user = await testUser()
    const existing = await Tag.query().where('userId', user.id).count('* as total')
    const missing = TAGS_PER_USER_LIMIT - 1 - Number(existing[0].$extras.total)
    for (let i = 0; i < missing; i++) {
      await Tag.create({ userId: user.id, name: `${PREFIX} remplissage ${i}`, color: 'primary' })
    }

    const responses = await Promise.all([
      client
        .post('/api/user/tags')
        .loginAs(await testUser())
        .json({ name: `${PREFIX} A`, color: 'blue' }),
      client
        .post('/api/user/tags')
        .loginAs(await testUser())
        .json({ name: `${PREFIX} B`, color: 'blue' }),
      client
        .post('/api/user/tags')
        .loginAs(await testUser())
        .json({ name: `${PREFIX} C`, color: 'blue' }),
    ])

    assert.deepEqual(responses.map((response) => response.status()).sort(), [201, 422, 422])
    const total = await Tag.query().where('userId', user.id).count('* as total')
    assert.equal(Number(total[0].$extras.total), TAGS_PER_USER_LIMIT)
  })
})
