import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import UserWebtoon, { type UserWebtoonStatus } from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { readingAlert } from '#services/reading_alert'
import { createUser, testUser } from '#tests/helpers/auth'

test.group('Alerte des chapitres a lire', (group) => {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })

  async function read(
    title: string,
    values: { chaptersRead?: number; status?: UserWebtoonStatus; userId: string }
  ) {
    const webtoon = await Webtoon.create({ title, author: 'A' })
    await UserWebtoon.create({
      webtoonId: webtoon.id,
      status: 'reading',
      chaptersRead: 10,
      ...values,
    })
    return { id: webtoon.id, title, completed: false, fr: null, en: null }
  }

  test('seulement les lectures en cours de l administrateur, au-dela du lu', async ({ assert }) => {
    const admin = await testUser()
    await db.from('users').where('id', admin.id).update({ role: 'admin' })
    const other = await createUser('lecteur-alerte')
    const chapter = (to: number) => ({ from: to - 1, to })

    const alert = await readingAlert([
      { ...(await read('Suivi *A*', { userId: admin.id })), fr: chapter(12), en: chapter(20) },
      { ...(await read('Deja lu', { userId: admin.id, chaptersRead: 30 })), en: chapter(30) },
      { ...(await read('En pause', { userId: admin.id, status: 'on_hold' })), fr: chapter(12) },
      { ...(await read('Autre compte', { userId: other.id })), fr: chapter(12) },
      {
        ...(await read('Tout juste completee', { userId: admin.id })),
        completed: true,
        fr: { from: null, to: 90 },
      },
      {
        ...(await read('Suivi B', { userId: admin.id, chaptersRead: 15 })),
        fr: chapter(12),
        en: chapter(16),
      },
    ])
    assert.equal(
      alert,
      '- **Suivi \\*A\\*** : FR 12, EN 20 (lu : 10)\n- **Suivi B** : EN 16 (lu : 15)'
    )
  })

  test('rien a annoncer : aucun message', async ({ assert }) => {
    assert.isNull(await readingAlert([]))
    const user = await createUser('lecteur-alerte')
    const change = await read('Pas admin', { userId: user.id })
    assert.isNull(await readingAlert([{ ...change, fr: { from: 11, to: 12 } }]))
  })
})
