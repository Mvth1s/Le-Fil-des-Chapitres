import { test } from '@japa/runner'
import type { Group } from '@japa/runner/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import ace from '@adonisjs/core/services/ace'
import User from '#models/user'
import { DEV_USERNAME } from '#database/seeders/user_seeder'
import { promoteOldestUserToAdmin } from '#services/user_roles'
import { adminUser, createUser } from '#tests/helpers/auth'
import UserRoleCommand from '../../commands/user_role.js'

/**
 * Roles (roadmap etape 25). Transaction globale annulee a chaque test.
 * Avant chaque test, le compte du seeder est le SEUL admin (des comptes E2E
 * promus admin peuvent exister dans une base locale) : les attentes sur le
 * "dernier admin" sont ainsi exactes.
 */
function isolate(group: Group) {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
  group.each.setup(async () => {
    await db.from('users').whereNot('username', DEV_USERNAME).update({ role: 'user' })
  })
}

async function roleOf(username: string) {
  const user = await User.findByOrFail('username', username)
  return user.role
}

test.group('Roles - colonne et migration', (group) => {
  isolate(group)

  test('defaut user en base, valeur hors liste refusee par la contrainte', async ({ assert }) => {
    await db.table('users').insert({
      id: '00000000-0000-4000-8000-0000000000a1',
      username: 'sans.role',
      password: 'x',
      created_at: new Date(),
      updated_at: new Date(),
    })
    assert.equal(await roleOf('sans.role'), 'user')

    await assert.rejects(
      () =>
        db.rawQuery(
          "UPDATE users SET role = 'root' WHERE id = '00000000-0000-4000-8000-0000000000a1'"
        ),
      /users_role_check/
    )
  })

  test('promotion : le compte le plus ancien seulement, si aucun admin', async ({ assert }) => {
    // Etat d'une base d'avant l'etape 25 : personne n'est admin.
    await db.from('users').update({ role: 'user' })
    const oldest = await createUser('plus.ancienne')
    await db
      .from('users')
      .where('id', oldest.id)
      .update({ created_at: DateTime.fromISO('2000-01-01').toJSDate() })
    await createUser('plus.recente')

    assert.equal(await promoteOldestUserToAdmin(db.connection()), 1)

    const admins = await User.query().where('role', 'admin')
    assert.deepEqual(
      admins.map((user) => user.username),
      ['plus.ancienne']
    )
    assert.equal(await roleOf('plus.recente'), 'user')
    assert.equal(await roleOf(DEV_USERNAME), 'user')
  })

  test('promotion idempotente : un admin existe deja, rien ne change', async ({ assert }) => {
    const oldest = await createUser('plus.ancienne')
    await db
      .from('users')
      .where('id', oldest.id)
      .update({ created_at: DateTime.fromISO('2000-01-01').toJSDate() })

    assert.equal(await promoteOldestUserToAdmin(db.connection()), 0)
    assert.equal(await roleOf('plus.ancienne'), 'user')
    assert.equal(await roleOf(DEV_USERNAME), 'admin')
  })

  test('GET /api/auth/me expose le role', async ({ client, assert }) => {
    const reader = await createUser('lectrice.role')
    const admin = await adminUser()
    const asReader = await client.get('/api/auth/me').loginAs(reader)
    const asAdmin = await client.get('/api/auth/me').loginAs(admin)
    assert.equal(asReader.body().role, 'user')
    assert.equal(asAdmin.body().role, 'admin')
  })
})

test.group('Roles - commande user:role', (group) => {
  isolate(group)
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  async function run(...args: string[]) {
    const command = await ace.create(UserRoleCommand, args)
    await command.exec()
    return command
  }

  function assertSucceeded(command: Awaited<ReturnType<typeof run>>) {
    command.assertSucceeded()
  }

  function assertFailed(command: Awaited<ReturnType<typeof run>>) {
    command.assertFailed()
  }

  test('promeut puis retrograde un compte (pseudo sans casse)', async ({ assert }) => {
    await createUser('lectrice.role')

    assertSucceeded(await run('Lectrice.Role', 'admin'))
    assert.equal(await roleOf('lectrice.role'), 'admin')

    assertSucceeded(await run('lectrice.role', 'user'))
    assert.equal(await roleOf('lectrice.role'), 'user')
  })

  test('role deja en place : succes sans changement', async ({ assert }) => {
    await createUser('lectrice.role')
    const command = await run('lectrice.role', 'user')
    command.assertSucceeded()
    command.assertLogMatches(/already has the role user/)
    assert.equal(await roleOf('lectrice.role'), 'user')
  })

  test('refuse de retrograder le dernier admin', async ({ assert }) => {
    const command = await run(DEV_USERNAME, 'user')
    command.assertFailed()
    command.assertLogMatches(/last admin/)
    assert.equal(await roleOf(DEV_USERNAME), 'admin')
  })

  test('retrograde un admin quand il en reste un autre', async ({ assert }) => {
    await createUser('second.admin', 'admin')
    assertSucceeded(await run(DEV_USERNAME, 'user'))
    assert.equal(await roleOf(DEV_USERNAME), 'user')
    // Le second est desormais le dernier : protege a son tour.
    assertFailed(await run('second.admin', 'user'))
    assert.equal(await roleOf('second.admin'), 'admin')
  })

  test('compte inconnu ou role invalide : echec, rien n est ecrit', async ({ assert }) => {
    await createUser('lectrice.role')
    assertFailed(await run('personne', 'admin'))
    assertFailed(await run('lectrice.role', 'root'))
    assert.equal(await roleOf('lectrice.role'), 'user')
  })
})
