import { test } from '@japa/runner'
import type { Group } from '@japa/runner/core'
import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { DateTime } from 'luxon'
import sharp from 'sharp'
import env from '#start/env'
import db from '@adonisjs/lucid/services/db'
import Tag from '#models/tag'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { testUser } from '#tests/helpers/auth'
import {
  COVER_MAX_INPUT_BYTES,
  COVER_MAX_INPUT_PIXELS,
  COVER_TARGET_BYTES,
  LOCAL_COVER_URL_PATTERN,
  InvalidCoverImageError,
  STALE_TMP_AGE_MS,
  convertCover,
  coverFileNameOf,
  removeStaleCoverTmpFiles,
} from '#services/cover_storage'
import { purgeExpiredTrash, TRASH_RETENTION_DAYS } from '#services/trash'
import type { ImportReport } from '#services/data_import'

/**
 * Couvertures envoyees (roadmap etape 21). COVERS_DIR pointe sur un dossier
 * temporaire propre a la suite, supprime a la fin : aucun fichier de test
 * ne reste dans storage/covers. Base : transaction globale annulee.
 * Mots inventes (Plumevaux...) : aucune collision avec d'autres donnees.
 */
let dir = ''
let previousCoversDir: string | undefined

function isolate(group: Group) {
  group.setup(async () => {
    previousCoversDir = process.env.COVERS_DIR
    dir = await mkdtemp(join(tmpdir(), 'lfdc-covers-test-'))
    env.set('COVERS_DIR', dir)
    return async () => {
      await rm(dir, { recursive: true, force: true })
      if (previousCoversDir === undefined) {
        // env.set ecrit aussi process.env : on retire la valeur de test.
        delete process.env.COVERS_DIR
        env.set('COVERS_DIR', 'storage/covers')
      } else {
        env.set('COVERS_DIR', previousCoversDir)
      }
    }
  })
  group.each.setup(async () => {
    // La base est annulee a chaque test, le disque non : dossier vide.
    for (const file of await readdir(dir)) await rm(join(dir, file), { force: true })
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
}

/** Image "photo" lisse (degrade + bruit leger), comme une vraie couverture. */
async function photo(
  width: number,
  height: number,
  format: 'jpeg' | 'png' | 'webp' | 'gif' | 'avif' = 'png'
) {
  const raw = Buffer.alloc(width * height * 3)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3
      const noise = (x * 7 + y * 13) % 9
      raw[i] = Math.floor((x / width) * 200) + noise
      raw[i + 1] = Math.floor((y / height) * 180) + noise
      raw[i + 2] = 120 + noise
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } })
    .toFormat(format)
    .toBuffer()
}

/**
 * PNG minimal dont l'en-tete annonce width x height pixels : quelques
 * octets seulement, mais une "bombe" une fois decode.
 */
function pngHeaderOnly(width: number, height: number) {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr.writeUInt8(8, 8) // profondeur
  ihdr.writeUInt8(2, 9) // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    // Donnees minuscules : l'en-tete est valide, le decodage serait enorme.
    chunk('IDAT', deflateSync(Buffer.alloc(16))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

async function filesInDir() {
  const files = await readdir(dir)
  return files.sort()
}

async function createWebtoon(title: string) {
  return Webtoon.create({ title, author: 'Test' })
}

test.group('Couvertures - envoi', (group) => {
  isolate(group)

  test('une image est convertie en WebP 600 px, sans EXIF, sous le budget', async ({
    client,
    assert,
  }) => {
    const webtoon = await createWebtoon('Plumevaux envoi')
    const response = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(1200, 1600, 'png'), { filename: 'couverture.png' })

    response.assertStatus(200)
    const coverUrl = response.body().coverUrl as string
    assert.match(coverUrl, LOCAL_COVER_URL_PATTERN)
    // Reponse complete, comme PUT /api/webtoons/:id.
    assert.equal(response.body().id, webtoon.id)
    assert.isArray(response.body().genres)

    const fileName = coverFileNameOf(coverUrl)!
    assert.deepEqual(await filesInDir(), [fileName])
    const metadata = await sharp(join(dir, fileName)).metadata()
    assert.equal(metadata.format, 'webp')
    assert.equal(metadata.width, 600)
    assert.equal(metadata.height, 800)
    assert.isUndefined(metadata.exif)
    const { size } = await stat(join(dir, fileName))
    assert.isAtMost(size, COVER_TARGET_BYTES)

    await webtoon.refresh()
    assert.equal(webtoon.coverUrl, coverUrl)
  })

  test('une petite image n est pas agrandie', async ({ client, assert }) => {
    const webtoon = await createWebtoon('Plumevaux petite')
    const response = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(300, 400, 'jpeg'), { filename: 'petite.jpg' })

    response.assertStatus(200)
    const metadata = await sharp(join(dir, coverFileNameOf(response.body().coverUrl)!)).metadata()
    assert.equal(metadata.width, 300)
    assert.equal(metadata.height, 400)
  })

  test('l orientation EXIF est appliquee puis retiree', async ({ client, assert }) => {
    const webtoon = await createWebtoon('Plumevaux orientation')
    // Paysage 800 x 600 marque "tourner de 90 degres" (orientation 6).
    const rotated = await sharp(await photo(800, 600, 'jpeg'))
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer()
    const response = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', rotated, { filename: 'photo.jpg' })

    response.assertStatus(200)
    const metadata = await sharp(join(dir, coverFileNameOf(response.body().coverUrl)!)).metadata()
    assert.equal(metadata.width, 600)
    assert.equal(metadata.height, 800)
    assert.isUndefined(metadata.orientation)
    assert.isUndefined(metadata.exif)
  })

  for (const format of ['jpeg', 'png', 'webp', 'gif', 'avif'] as const) {
    test(`format accepte : ${format}`, async ({ client }) => {
      const webtoon = await createWebtoon(`Plumevaux format ${format}`)
      const response = await client
        .post(`/api/webtoons/${webtoon.id}/cover`)
        .loginAs(await testUser())
        // Nom sans extension parlante : seul le contenu compte.
        .file('cover', await photo(90, 120, format), { filename: 'image.bin' })
      response.assertStatus(200)
    })
  }

  test('un fichier texte renomme en .jpg est refuse (422)', async ({ client, assert }) => {
    const webtoon = await createWebtoon('Plumevaux faux jpg')
    const response = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', Buffer.from('ceci n est pas une image\n'.repeat(50)), {
        filename: 'faux.jpg',
        contentType: 'image/jpeg',
      })

    response.assertStatus(422)
    assert.equal(response.body().errors[0].field, 'cover')
    assert.deepEqual(await filesInDir(), [])
    await webtoon.refresh()
    assert.isNull(webtoon.coverUrl)
  })

  test('un SVG ou un document balise est refuse (422), BOM et espaces compris', async ({
    client,
    assert,
  }) => {
    const webtoon = await createWebtoon('Plumevaux svg')
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect/></svg>'
    for (const content of [
      Buffer.from(svg),
      Buffer.from(`<?xml version="1.0"?>\n${svg}`),
      Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(` \r\n\t${svg}`)]),
      Buffer.from('<!doctype html><html></html>'),
    ]) {
      const response = await client
        .post(`/api/webtoons/${webtoon.id}/cover`)
        .loginAs(await testUser())
        .file('cover', content, { filename: 'image.png', contentType: 'image/png' })
      response.assertStatus(422)
    }
    assert.deepEqual(await filesInDir(), [])
  })

  test('une image annoncant plus de 16 Mpx est refusee (422)', async ({ client, assert }) => {
    assert.equal(COVER_MAX_INPUT_PIXELS, 16_000_000)
    const webtoon = await createWebtoon('Plumevaux bombe')
    // 4 500 x 4 000 = 18 Mpx : juste au-dessus ; 10 000 x 10 000 : bombe.
    for (const [width, height] of [
      [4500, 4000],
      [10_000, 10_000],
    ]) {
      const response = await client
        .post(`/api/webtoons/${webtoon.id}/cover`)
        .loginAs(await testUser())
        .file('cover', pngHeaderOnly(width, height), { filename: 'bombe.png' })
      response.assertStatus(422)
      assert.match(response.body().errors[0].message, /16 megapixels/)
    }
    assert.deepEqual(await filesInDir(), [])
  })

  test('le champ cover absent est refuse (422)', async ({ client }) => {
    const webtoon = await createWebtoon('Plumevaux sans fichier')
    const response = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('autre', await photo(30, 40), { filename: 'a.png' })
    response.assertStatus(422)
  })

  test('un fichier de plus de 4 Mo est refuse (413)', async ({ client, assert }) => {
    const webtoon = await createWebtoon('Plumevaux trop gros')
    // Juste au-dessus de la limite : controle du controleur.
    const response = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', Buffer.alloc(COVER_MAX_INPUT_BYTES + 1), { filename: 'gros.png' })
    response.assertStatus(413)
    assert.match(response.body().message, /4 MB/)

    // Bien au-dela : coupe par le bodyparser pendant la lecture.
    const huge = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', Buffer.alloc(8 * 1024 * 1024), { filename: 'enorme.png' })
    huge.assertStatus(413)

    assert.deepEqual(await filesInDir(), [])
  })

  test('413 coupe en cours de flux : aucune partie deja ecrite ne reste', async ({
    client,
    assert,
  }) => {
    const webtoon = await createWebtoon('Plumevaux coupe')
    // Une premiere partie fichier complete, puis une seconde trop grosse.
    const response = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('autre', Buffer.alloc(1024 * 1024), { filename: 'a.bin' })
      .file('cover', Buffer.alloc(COVER_MAX_INPUT_BYTES), { filename: 'b.png' })
    response.assertStatus(413)
    assert.deepEqual(await filesInDir(), [])
  })

  test('webtoon inconnu : 404 sans fichier temporaire restant (toutes les parties)', async ({
    client,
    assert,
  }) => {
    const response = await client
      .post('/api/webtoons/00000000-0000-4000-8000-000000000000/cover')
      .loginAs(await testUser())
      .file('cover', await photo(30, 40), { filename: 'a.png' })
      .file('autre', await photo(30, 40), { filename: 'b.png' })
      .file('liste[]', Buffer.from('x'), { filename: 'c.txt' })
      .file('liste[]', Buffer.from('y'), { filename: 'd.txt' })
    response.assertStatus(404)
    assert.deepEqual(await filesInDir(), [])
  })

  test('succes : les parties en plus du champ cover sont aussi supprimees', async ({
    client,
    assert,
  }) => {
    const webtoon = await createWebtoon('Plumevaux parties')
    const response = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(30, 40), { filename: 'a.png' })
      .file('autre', Buffer.from('reste'), { filename: 'b.txt' })
    response.assertStatus(200)
    assert.deepEqual(await filesInDir(), [coverFileNameOf(response.body().coverUrl)])
  })

  test('envois simultanes : tous convertis (une conversion a la fois)', async ({
    client,
    assert,
  }) => {
    const webtoons = await Promise.all(
      [1, 2, 3].map((n) => createWebtoon(`Plumevaux simultane ${n}`))
    )
    const responses = await Promise.all(
      webtoons.map(async (webtoon) =>
        client
          .post(`/api/webtoons/${webtoon.id}/cover`)
          .loginAs(await testUser())
          .file('cover', await photo(400, 600), { filename: 'a.png' })
      )
    )
    for (const response of responses) response.assertStatus(200)
    assert.lengthOf(await filesInDir(), 3)
  })

  test('webtoon inconnu ou en corbeille : 404', async ({ client, assert }) => {
    const unknown = await client
      .post('/api/webtoons/00000000-0000-4000-8000-000000000000/cover')
      .loginAs(await testUser())
      .file('cover', await photo(30, 40), { filename: 'a.png' })
    unknown.assertStatus(404)

    const webtoon = await createWebtoon('Plumevaux corbeille')
    webtoon.deletedAt = DateTime.now()
    await webtoon.save()
    const trashed = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(30, 40), { filename: 'a.png' })
    trashed.assertStatus(404)

    assert.deepEqual(await filesInDir(), [])
  })

  test('un nouvel envoi remplace et supprime l ancien fichier', async ({ client, assert }) => {
    const webtoon = await createWebtoon('Plumevaux remplacement')
    const first = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(60, 80), { filename: 'a.png' })
    const second = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(60, 80, 'jpeg'), { filename: 'b.jpg' })

    second.assertStatus(200)
    assert.notEqual(second.body().coverUrl, first.body().coverUrl)
    assert.deepEqual(await filesInDir(), [coverFileNameOf(second.body().coverUrl)])
  })

  test('aucun fichier temporaire ne reste dans le dossier', async ({ client, assert }) => {
    const webtoon = await createWebtoon('Plumevaux temporaire')
    await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(60, 80), { filename: 'a.png' })
    const files = await filesInDir()
    assert.lengthOf(files, 1)
    assert.isFalse(files[0].startsWith('.'))
  })
})

test.group('Couvertures - lecture', (group) => {
  isolate(group)

  test('GET /api/covers/:file sert l image avec ses en-tetes', async ({ client, assert }) => {
    const webtoon = await createWebtoon('Plumevaux lecture')
    const upload = await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(60, 80), { filename: 'a.png' })

    const response = await client.get(upload.body().coverUrl).loginAs(await testUser())
    response.assertStatus(200)
    response.assertHeader('content-type', 'image/webp')
    response.assertHeader('cache-control', 'public, max-age=31536000, immutable')
    response.assertHeader('x-content-type-options', 'nosniff')
    // Le corps est le fichier stocke, octet pour octet (superagent garde
    // les reponses image/* en Buffer).
    const stored = await readFile(join(dir, coverFileNameOf(upload.body().coverUrl)!))
    assert.isTrue(Buffer.isBuffer(response.body()))
    assert.isTrue(stored.equals(response.body()))
  })

  test('nom invalide ou inconnu : 404', async ({ client }) => {
    for (const name of [
      'abc.webp',
      '00000000-0000-4000-8000-000000000000.png',
      '00000000-0000-4000-8000-000000000000.webp',
      '..%2F..%2Fpackage.json',
      '%2e%2e%2Fstart%2Fenv.ts',
      '00000000-0000-4000-8000-00000000000.webp',
    ]) {
      const response = await client.get(`/api/covers/${name}`).loginAs(await testUser())
      response.assertStatus(404)
    }
  })
})

test.group('Couvertures - retrait et mises a jour', (group) => {
  isolate(group)

  test('DELETE /api/webtoons/:id/cover retire le fichier et cover_url', async ({
    client,
    assert,
  }) => {
    const webtoon = await createWebtoon('Plumevaux retrait')
    await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(60, 80), { filename: 'a.png' })

    const response = await client
      .delete(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
    response.assertStatus(204)
    await webtoon.refresh()
    assert.isNull(webtoon.coverUrl)
    assert.deepEqual(await filesInDir(), [])

    // Idempotent, et 404 pour un webtoon inconnu.
    const again = await client.delete(`/api/webtoons/${webtoon.id}/cover`).loginAs(await testUser())
    again.assertStatus(204)
    const unknown = await client
      .delete('/api/webtoons/00000000-0000-4000-8000-000000000000/cover')
      .loginAs(await testUser())
    unknown.assertStatus(404)
  })

  test('PUT garde le chemin local actuel, refuse celui d un autre webtoon', async ({
    client,
    assert,
  }) => {
    const mine = await createWebtoon('Plumevaux mien')
    const other = await createWebtoon('Plumevaux autre')
    const upload = await client
      .post(`/api/webtoons/${mine.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(60, 80), { filename: 'a.png' })
    const coverUrl = upload.body().coverUrl as string

    // Formulaire renvoye tel quel : accepte, fichier garde.
    const same = await client
      .put(`/api/webtoons/${mine.id}`)
      .loginAs(await testUser())
      .json({ title: mine.title, author: 'Test', coverUrl })
    same.assertStatus(200)
    assert.equal(same.body().coverUrl, coverUrl)
    assert.lengthOf(await filesInDir(), 1)

    // Chemin local d'un autre webtoon ou forge : refuse.
    for (const value of [coverUrl, '/api/covers/00000000-0000-4000-8000-000000000000.webp']) {
      const response = await client
        .put(`/api/webtoons/${other.id}`)
        .loginAs(await testUser())
        .json({ title: other.title, author: 'Test', coverUrl: value })
      response.assertStatus(422)
      assert.equal(response.body().errors[0].field, 'coverUrl')
    }

    // Autres chemins : refuses par le validator.
    for (const value of [
      '/api/covers/../../etc/passwd',
      '/etc/passwd',
      'http://exemple.fr/a.png',
    ]) {
      const response = await client
        .put(`/api/webtoons/${mine.id}`)
        .loginAs(await testUser())
        .json({ title: mine.title, author: 'Test', coverUrl: value })
      response.assertStatus(422)
    }
  })

  test('PUT avec une URL externe supprime le fichier local', async ({ client, assert }) => {
    const webtoon = await createWebtoon('Plumevaux externe')
    await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(60, 80), { filename: 'a.png' })

    const response = await client
      .put(`/api/webtoons/${webtoon.id}`)
      .loginAs(await testUser())
      .json({
        title: webtoon.title,
        author: 'Test',
        coverUrl: 'https://exemple.fr/couverture.webp',
      })
    response.assertStatus(200)
    assert.equal(response.body().coverUrl, 'https://exemple.fr/couverture.webp')
    assert.deepEqual(await filesInDir(), [])
  })

  test('POST /api/webtoons refuse un chemin local (creation)', async ({ client }) => {
    const response = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({
        title: 'Plumevaux creation locale',
        author: 'Test',
        coverUrl: '/api/covers/00000000-0000-4000-8000-000000000000.webp',
      })
    response.assertStatus(422)
  })

  test('mise en corbeille : le fichier est garde pour la restauration', async ({
    client,
    assert,
  }) => {
    const webtoon = await createWebtoon('Plumevaux garde')
    await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(60, 80), { filename: 'a.png' })
    const trashed = await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())
    trashed.assertStatus(204)
    assert.lengthOf(await filesInDir(), 1)
  })
})

test.group('Couvertures - suppression definitive', (group) => {
  isolate(group)

  test('DELETE /api/trash/:id supprime le fichier', async ({ client, assert }) => {
    const webtoon = await createWebtoon('Plumevaux definitif')
    await client
      .post(`/api/webtoons/${webtoon.id}/cover`)
      .loginAs(await testUser())
      .file('cover', await photo(60, 80), { filename: 'a.png' })
    await client.delete(`/api/webtoons/${webtoon.id}`).loginAs(await testUser())

    const response = await client.delete(`/api/trash/${webtoon.id}`).loginAs(await testUser())
    response.assertStatus(204)
    assert.deepEqual(await filesInDir(), [])
  })

  test('la purge des elements expires supprime leurs fichiers', async ({ client, assert }) => {
    const expired = await createWebtoon('Plumevaux expire')
    const recent = await createWebtoon('Plumevaux recent')
    for (const webtoon of [expired, recent]) {
      await client
        .post(`/api/webtoons/${webtoon.id}/cover`)
        .loginAs(await testUser())
        .file('cover', await photo(60, 80), { filename: 'a.png' })
      await webtoon.refresh()
    }
    expired.deletedAt = DateTime.now().minus({ days: TRASH_RETENTION_DAYS + 1 })
    await expired.save()
    recent.deletedAt = DateTime.now().minus({ days: 1 })
    await recent.save()

    assert.isAtLeast(await purgeExpiredTrash(), 1)
    assert.deepEqual(await filesInDir(), [coverFileNameOf(recent.coverUrl)])
  })
})

test.group('Couvertures - import', (group) => {
  isolate(group)
  group.each.setup(async () => {
    const user = await testUser()
    await UserWebtoon.query().where('userId', user.id).delete()
    await Tag.query().where('userId', user.id).delete()
  })

  test('un chemin local exporte est accepte puis ignore a l import', async ({ client, assert }) => {
    const document = {
      version: 1,
      entries: [
        {
          webtoon: {
            title: 'Plumevaux importe',
            author: 'Test',
            coverUrl: '/api/covers/00000000-0000-4000-8000-000000000000.webp',
          },
          status: 'reading',
          chaptersRead: 3,
        },
        {
          webtoon: {
            title: 'Plumevaux importe externe',
            author: 'Test',
            coverUrl: 'https://exemple.fr/c.webp',
          },
          status: 'reading',
          chaptersRead: 1,
        },
      ],
    }
    const preview = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(document)
    preview.assertStatus(200)
    const report = preview.body() as ImportReport
    assert.lengthOf(report.toCreate[0].warnings, 1)
    assert.match(report.toCreate[0].warnings[0], /Couverture envoy/)
    assert.lengthOf(report.toCreate[1].warnings, 0)

    const applied = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(document)
    applied.assertStatus(200)
    const local = await Webtoon.findByOrFail('title', 'Plumevaux importe')
    const external = await Webtoon.findByOrFail('title', 'Plumevaux importe externe')
    assert.isNull(local.coverUrl)
    assert.equal(external.coverUrl, 'https://exemple.fr/c.webp')
  })
})

test.group('Couvertures - file de conversion et fichiers temporaires', (group) => {
  isolate(group)

  test('une conversion en echec ne bloque pas les suivantes', async ({ assert }) => {
    const bad = join(dir, 'pas-une-image.bin')
    const good = join(dir, 'image.png')
    await writeFile(bad, 'texte')
    await writeFile(good, await photo(60, 80))
    const results = await Promise.allSettled([convertCover(bad), convertCover(good)])
    assert.equal(results[0].status, 'rejected')
    assert.instanceOf((results[0] as PromiseRejectedResult).reason, InvalidCoverImageError)
    assert.equal(results[1].status, 'fulfilled')
  })

  test('au demarrage : seuls les .*.tmp de plus d une heure sont supprimes', async ({ assert }) => {
    const old = new Date(Date.now() - STALE_TMP_AGE_MS - 60_000)
    for (const name of ['.upload-ancien.tmp', '.ancien.webp.tmp', 'ancienne.webp']) {
      await writeFile(join(dir, name), 'x')
      await utimes(join(dir, name), old, old)
    }
    await writeFile(join(dir, '.upload-recent.tmp'), 'x')

    assert.equal(await removeStaleCoverTmpFiles(), 2)
    assert.deepEqual(await filesInDir(), ['.upload-recent.tmp', 'ancienne.webp'])
  })

  test('au demarrage : dossier absent, rien a faire', async ({ assert }) => {
    env.set('COVERS_DIR', join(dir, 'absent'))
    try {
      assert.equal(await removeStaleCoverTmpFiles(), 0)
    } finally {
      env.set('COVERS_DIR', dir)
    }
  })
})
