import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import type { Group } from '@japa/runner/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Genre from '#models/genre'
import ReadingLog from '#models/reading_log'
import Tag, { TAGS_PER_USER_LIMIT } from '#models/tag'
import User from '#models/user'
import UserWebtoon from '#models/user_webtoon'
import Webtoon from '#models/webtoon'
import { createUser, testUser } from '#tests/helpers/auth'
import { csvEscape, csvTextCell, type ExportDocument } from '#services/data_export'
import type { ImportReport } from '#services/data_import'
import { IMPORT_MAX_ENTRIES } from '#validators/import_data'

const LINK = 'https://www.webtoons.com/fr/action/vorlune/list?title_no=1'

/**
 * Import / export (roadmap etape 20). Meme isolation que trash.spec.ts :
 * transaction globale annulee, liste, tags et corbeille vides au depart.
 * Mots inventes (Vorlune, Brascal...) : aucune collision avec d'autres donnees.
 */
function isolateEachTest(group: Group) {
  group.each.setup(async () => {
    await db.beginGlobalTransaction()
    return () => db.rollbackGlobalTransaction()
  })
  group.each.setup(async () => {
    const user = await testUser()
    await UserWebtoon.query().where('userId', user.id).delete()
    await Tag.query().where('userId', user.id).delete()
    await Webtoon.query().whereNotNull('deleted_at').delete()
  })
}

/**
 * Webtoon (genre romance, un titre alternatif) dans la liste : chapitres
 * lus en deux progressions journalisees, note 8, un tag rose.
 */
async function createListedWebtoon(
  title: string,
  options: { chaptersTotal?: number | null; finished?: boolean; tagName?: string } = {}
) {
  const user = await testUser()
  const romance = await Genre.findByOrFail('slug', 'romance')
  const webtoon = await Webtoon.create({
    title,
    author: 'Auteur test',
    artist: 'Artiste test',
    originCountry: 'KR',
    releaseStart: '2020',
    latestChapterFr: 30,
    chaptersTotal: options.chaptersTotal === undefined ? 40 : options.chaptersTotal,
    publicationStatus: options.finished ? 'finished' : 'ongoing',
    releaseDay: 2,
    releaseFrequency: 'weekly',
  })
  await webtoon.related('genres').attach([romance.id])
  await webtoon.related('links').create({ url: LINK, language: 'fr', position: 0 })
  await webtoon.related('alternativeTitles').create({ title: `${title} Alt`, language: 'en' })
  const entry = await UserWebtoon.create({
    userId: user.id,
    webtoonId: webtoon.id,
    status: 'reading',
    chaptersRead: 0,
    rating: 8,
    comment: 'Très bien',
  })
  for (const chapters of [5, 12]) {
    await ReadingLog.create({
      userWebtoonId: entry.id,
      chaptersBefore: entry.chaptersRead,
      chaptersAfter: chapters,
      // Dates distinctes et passees : deux lignes de la meme milliseconde
      // seraient triees par id aleatoire.
      createdAt: DateTime.now().minus({ minutes: 100 - chapters }),
    })
    entry.chaptersRead = chapters
    await entry.save()
  }
  const tagName = options.tagName ?? `${title} tag`
  const tag =
    (await Tag.query().where('userId', user.id).where('name', tagName).first()) ??
    (await Tag.create({ userId: user.id, name: tagName, color: 'rose' }))
  await entry.related('tags').attach([tag.id])
  return { webtoon, entry, tag }
}

/** Entree minimale au format v1. */
function importEntry(title: string, fields: Record<string, unknown> = {}) {
  const { webtoon, ...rest } = fields as { webtoon?: Record<string, unknown> }
  return {
    webtoon: { title, author: 'Auteur import', ...webtoon },
    status: 'reading',
    chaptersRead: 3,
    ...rest,
  }
}

function payload(entries: unknown[], tags: unknown[] = []) {
  return { version: 1, exportedAt: '2026-12-19T10:00:00.000Z', entries, tags }
}

async function exportJson(client: ApiClient) {
  const response = await client.get('/api/user/export').loginAs(await testUser())
  response.assertStatus(200)
  return JSON.parse(response.text()) as ExportDocument
}

/** Suppression definitive (cascade : entrees, historique, tags d'entree, titres). */
async function purgeWebtoons(...webtoons: Webtoon[]) {
  await Webtoon.query()
    .whereIn(
      'id',
      webtoons.map((webtoon) => webtoon.id)
    )
    .delete()
}

async function counts() {
  const user = await testUser()
  const count = async (query: ReturnType<typeof db.from>) => {
    const [row] = await query.count('* as total')
    return Number(row.total)
  }
  return {
    webtoons: await count(db.from('webtoons')),
    entries: await count(db.from('user_webtoons').where('user_id', user.id)),
    logs: await count(db.from('reading_logs')),
    tags: await count(db.from('tags').where('user_id', user.id)),
  }
}

/** Export sans la date d'export : comparaison "a l'identique". */
function comparable(document: ExportDocument) {
  return { ...document, exportedAt: null }
}

const EMPTY_FIELDS = { rating: null, comment: null, startedAt: null }

test.group('User data - export', (group) => {
  isolateEachTest(group)

  test('GET /api/user/export renvoie un JSON v1 complet en piece jointe', async ({
    client,
    assert,
  }) => {
    await createListedWebtoon('Vorlune Export')

    const response = await client.get('/api/user/export').loginAs(await testUser())

    response.assertStatus(200)
    assert.match(response.header('content-type') ?? '', /^application\/json/)
    assert.match(
      response.header('content-disposition') ?? '',
      /^attachment; filename="le-fil-des-chapitres-\d{4}-\d{2}-\d{2}\.json"$/
    )
    const document = JSON.parse(response.text()) as ExportDocument
    assert.equal(document.version, 1)
    assert.isString(document.exportedAt)
    assert.deepEqual(document.tags, [{ name: 'Vorlune Export tag', color: 'rose' }])
    assert.lengthOf(document.entries, 1)
    const [entry] = document.entries
    assert.deepInclude(entry.webtoon, {
      title: 'Vorlune Export',
      author: 'Auteur test',
      chaptersTotal: 40,
      links: [{ url: LINK, language: 'fr' }],
      artist: 'Artiste test',
      originCountry: 'KR',
      releaseStart: '2020',
      releaseEnd: null,
      latestChapterFr: 30,
      latestChapterEn: null,
      genres: ['romance'],
      alternativeTitles: [{ title: 'Vorlune Export Alt', language: 'en' }],
      publicationStatus: 'ongoing',
      releaseDay: 2,
      releaseFrequency: 'weekly',
    })
    assert.deepInclude(entry, {
      status: 'reading',
      chaptersRead: 12,
      rating: 8,
      comment: 'Très bien',
      tags: ['Vorlune Export tag'],
    })
    assert.match(entry.startedAt!, /^\d{4}-\d{2}-\d{2}$/)
    assert.deepEqual(
      entry.history.map((line) => [line.before, line.after]),
      [
        [0, 5],
        [5, 12],
      ]
    )
    assert.match(entry.history[0].createdAt, /Z$/)
  })

  test('l export ignore la corbeille et les entrees des autres utilisateurs', async ({
    client,
    assert,
  }) => {
    const { webtoon: trashed } = await createListedWebtoon('Vorlune Corbeille')
    await Webtoon.query().where('id', trashed.id).update({ deleted_at: DateTime.now().toJSDate() })
    const other = await User.create({
      username: `other-${DateTime.now().toMillis()}`,
      password: 'not-a-real-hash',
      createdAt: DateTime.now().plus({ days: 1 }),
    })
    const shared = await Webtoon.create({ title: 'Vorlune Autre', author: 'Test' })
    await UserWebtoon.create({ userId: other.id, webtoonId: shared.id, status: 'reading' })
    await Tag.create({ userId: other.id, name: 'Tag d autrui', color: 'blue' })

    const document = await exportJson(client)

    assert.deepEqual(document.entries, [])
    assert.deepEqual(document.tags, [{ name: 'Vorlune Corbeille tag', color: 'rose' }])
  })

  test('GET /api/user/export?format=csv : BOM, separateur ;, echappement et formules neutralisees', async ({
    client,
    assert,
  }) => {
    const { entry } = await createListedWebtoon('Vorlune; "CSV"')
    entry.rating = 8.5
    entry.comment = '=HYPERLINK("http://exemple.invalid")\nligne 2'
    await entry.save()

    const response = await client
      .get('/api/user/export')
      .loginAs(await testUser())
      .qs({ format: 'csv' })

    response.assertStatus(200)
    assert.match(response.header('content-type') ?? '', /^text\/csv; charset=utf-8/)
    assert.match(response.header('content-disposition') ?? '', /\.csv"$/)
    const text = response.text()
    assert.isTrue(text.startsWith('\uFEFF'))
    const [header, line] = text.slice(1).split('\r\n')
    assert.equal(
      header,
      'Titre;Auteur;Statut;Chapitres lus;Chapitres total;Note;Tags;Genres;Date de début;Date de fin;Commentaire'
    )
    assert.isTrue(line.startsWith('"Vorlune; ""CSV""";Auteur test;En cours;12;40;8,5;'))
    assert.include(line, ';Romance;')
    assert.include(text, `"'=HYPERLINK(""http://exemple.invalid"")\nligne 2"\r\n`)
  })

  test('csvTextCell neutralise = + - @ et csvEscape suit la RFC 4180', ({ assert }) => {
    assert.equal(csvTextCell('=1+1'), "'=1+1")
    assert.equal(csvTextCell('+33'), "'+33")
    assert.equal(csvTextCell('-x'), "'-x")
    assert.equal(csvTextCell('@cmd'), "'@cmd")
    assert.equal(csvTextCell('Solo Leveling'), 'Solo Leveling')
    assert.equal(csvTextCell(null), '')
    assert.equal(csvEscape('a"b'), '"a""b"')
    assert.equal(csvEscape(' x'), '" x"')
    assert.equal(csvEscape('a\r\nb'), '"a\r\nb"')
  })

  test('un format inconnu est refuse (422)', async ({ client }) => {
    const response = await client
      .get('/api/user/export')
      .loginAs(await testUser())
      .qs({ format: 'xml' })
    response.assertStatus(422)
  })
})

test.group('User data - import', (group) => {
  isolateEachTest(group)

  test('export, suppression definitive, import : la liste revient a l identique', async ({
    client,
    assert,
  }) => {
    const first = await createListedWebtoon('Vorlune Aller', { tagName: 'Relecture' })
    const second = await createListedWebtoon('Brascal Retour', { tagName: 'Relecture' })
    const user = await testUser()
    await Tag.create({ userId: user.id, name: 'Sans entree', color: 'beige' })
    const before = await exportJson(client)
    await purgeWebtoons(first.webtoon, second.webtoon)

    const preview = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(before)
    preview.assertStatus(200)
    const previewReport = preview.body() as ImportReport
    assert.equal(previewReport.mode, 'preview')
    assert.isFalse(previewReport.applied)
    assert.deepInclude(previewReport.summary, {
      toCreate: 2,
      toUpdate: 0,
      unchanged: 0,
      errors: 0,
      webtoonsToCreate: 2,
    })
    // L'apercu n'ecrit rien.
    const afterPreview = await exportJson(client)
    assert.lengthOf(afterPreview.entries, 0)

    const applied = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(before)
    applied.assertStatus(200)
    assert.isTrue((applied.body() as ImportReport).applied)

    assert.deepEqual(comparable(await exportJson(client)), comparable(before))
  })

  test('un second import du meme fichier ne change rien (idempotence)', async ({
    client,
    assert,
  }) => {
    await createListedWebtoon('Vorlune Double')
    const document = await exportJson(client)
    const before = await counts()

    const preview = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(document)
    const applied = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(document)

    for (const response of [preview, applied]) {
      response.assertStatus(200)
      assert.deepEqual((response.body() as ImportReport).summary, {
        toCreate: 0,
        toUpdate: 0,
        unchanged: 1,
        conflicts: 0,
        errors: 0,
        webtoonsToCreate: 0,
        webtoonsToRestore: 0,
        tagsToCreate: 0,
      })
    }
    assert.deepEqual(await counts(), before)
  })

  test('conflit : la progression la plus avancee gagne, une ligne d historique est ajoutee', async ({
    client,
    assert,
  }) => {
    const ahead = await createListedWebtoon('Vorlune Avance')
    const behind = await createListedWebtoon('Brascal Retard')

    const response = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(
        payload([
          importEntry('vorlune avance', {
            status: 'on_hold',
            chaptersRead: 20,
            rating: 6,
            comment: 'Relu',
            tags: ['Nouveau tag'],
          }),
          importEntry('Brascal Retard', { status: 'dropped', chaptersRead: 2, rating: 1 }),
        ])
      )

    response.assertStatus(200)
    const report = response.body() as ImportReport
    assert.deepEqual(
      report.conflicts.map((conflict) => [conflict.title, conflict.kept]),
      [
        ['vorlune avance', 'imported'],
        ['Brascal Retard', 'existing'],
      ]
    )
    assert.deepEqual(
      report.toUpdate.map((item) => item.title),
      ['vorlune avance']
    )
    assert.deepEqual(
      report.unchanged.map((item) => item.title),
      ['Brascal Retard']
    )

    const updated = await UserWebtoon.findOrFail(ahead.entry.id)
    assert.equal(updated.chaptersRead, 20)
    assert.equal(updated.status, 'on_hold')
    assert.equal(updated.rating, 6)
    assert.equal(updated.comment, 'Relu')
    await updated.load('tags')
    assert.sameMembers(
      updated.tags.map((tag) => tag.name),
      ['Vorlune Avance tag', 'Nouveau tag']
    )
    const lastLog = await ReadingLog.query()
      .where('userWebtoonId', ahead.entry.id)
      .orderBy('createdAt', 'desc')
      .firstOrFail()
    assert.deepEqual([lastLog.chaptersBefore, lastLog.chaptersAfter], [12, 20])

    const kept = await UserWebtoon.findOrFail(behind.entry.id)
    assert.deepEqual([kept.status, kept.chaptersRead, kept.rating], ['reading', 12, 8])
    assert.lengthOf(await ReadingLog.query().where('userWebtoonId', behind.entry.id), 2)
  })

  test('une valeur vide du fichier n efface ni la note, ni le commentaire', async ({
    client,
    assert,
  }) => {
    const { entry } = await createListedWebtoon('Vorlune Garde')
    await entry.merge({ comment: 'A garder', rating: 8 }).save()
    const response = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(payload([{ ...importEntry('Vorlune Garde', { chaptersRead: 30 }), ...EMPTY_FIELDS }]))
    response.assertStatus(200)
    await entry.refresh()
    assert.equal(entry.chaptersRead, 30)
    assert.equal(entry.comment, 'A garder')
    assert.equal(entry.rating, 8)
  })

  test('passage automatique en completed quand l import atteint le total d une serie terminee', async ({
    client,
    assert,
  }) => {
    const { entry } = await createListedWebtoon('Vorlune Fin', { finished: true })

    const response = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(payload([importEntry('Vorlune Fin', { chaptersRead: 40 })]))

    response.assertStatus(200)
    const updated = await UserWebtoon.findOrFail(entry.id)
    assert.equal(updated.status, 'completed')
    assert.isNotNull(updated.finishedAt)
  })

  test('titre en double : erreur en apercu, apply refuse sans rien ecrire', async ({
    client,
    assert,
  }) => {
    await createListedWebtoon('Vorlune Borne', { finished: true })
    const body = payload([
      importEntry('Brascal Valide', { tags: ['Neuf'] }),
      // Au-dela du total d'une serie terminee : accepte.
      importEntry('Vorlune Borne', { chaptersRead: 41 }),
      importEntry('Vorlune Borne', { chaptersRead: 42 }),
    ])
    const before = await counts()

    const preview = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(body)
    preview.assertStatus(200)
    const report = preview.body() as ImportReport
    assert.deepEqual(
      report.errors.map((error) => error.index),
      [2]
    )
    assert.include(report.errors[0].message, 'apparaît déjà')

    const applied = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(body)
    applied.assertStatus(422)
    assert.isFalse((applied.body() as ImportReport).applied)
    assert.deepEqual(await counts(), before)
  })

  test('une serie en cours peut etre depassee', async ({ client, assert }) => {
    const response = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(
        payload([importEntry('Brascal Libre', { webtoon: { chaptersTotal: 5 }, chaptersRead: 9 })])
      )

    response.assertStatus(200)
    assert.lengthOf((response.body() as ImportReport).errors, 0)
  })

  test('langue de lecture : exportee, puis importee avec la progression', async ({
    client,
    assert,
  }) => {
    const { entry } = await createListedWebtoon('Vorlune Langue')
    const send = async (fields: Record<string, unknown>) => {
      const response = await client
        .post('/api/user/import')
        .loginAs(await testUser())
        .qs({ mode: 'apply' })
        .json(payload([importEntry('Vorlune Langue', fields)]))
      response.assertStatus(200)
      await entry.refresh()
    }
    await send({ chaptersRead: 1, readingLanguage: 'en' })
    assert.equal(entry.readingLanguage, 'fr')
    await send({ chaptersRead: 20, readingLanguage: 'en' })
    assert.equal(entry.readingLanguage, 'en')
    // Ancien export, sans langue : celle en place est gardee.
    await send({ chaptersRead: 21 })
    assert.equal(entry.readingLanguage, 'en')
    const { entries } = await exportJson(client)
    const exported = entries.find(({ webtoon }) => webtoon.title === 'Vorlune Langue')
    assert.equal(exported?.readingLanguage, 'en')
  })

  test('lien personnel : exporte, puis importe sans remplacer un lien deja note', async ({
    client,
    assert,
  }) => {
    const { webtoon, entry } = await createListedWebtoon('Vorlune Perso')
    const user = await testUser()
    const scan = 'https://lecture.test/vorlune'
    const send = async (fields: Record<string, unknown>) => {
      const response = await client
        .post('/api/user/import')
        .loginAs(user)
        .qs({ mode: 'apply' })
        .json(payload([importEntry('Vorlune Perso', { chaptersRead: 0, ...fields })]))
      response.assertStatus(200)
      await entry.refresh()
    }

    // Ancien export : le lien etait dans la fiche. Il ne revient pas au catalogue.
    await send({ webtoon: { links: [{ url: scan, language: 'fr' }] } })
    assert.equal(entry.personalLink, scan)
    const links = await webtoon.related('links').query()
    assert.deepEqual(
      links.map(({ url }) => url),
      [LINK]
    )

    await send({ personalLink: 'https://autre.test/x' })
    assert.equal(entry.personalLink, scan)

    const exported = await client.get('/api/user/export').loginAs(user)
    const document = JSON.parse(exported.text()) as ExportDocument
    assert.equal(document.entries[0].personalLink, scan)
  })

  test('admin : les liens absents sont ajoutes a la fiche, un compte simple n ajoute rien', async ({
    client,
    assert,
  }) => {
    const { webtoon, entry } = await createListedWebtoon('Vorlune Liens')
    const other = { url: 'https://tapas.io/series/vorlune', language: 'en' as const }
    const document = payload([
      importEntry('Vorlune Liens', {
        webtoon: { links: [{ url: LINK, language: 'fr' }, other] },
        chaptersRead: 0,
      }),
    ])
    const send = async (user: User) => {
      const response = await client
        .post('/api/user/import')
        .loginAs(user)
        .qs({ mode: 'apply' })
        .json(document)
      response.assertStatus(200)
      return response.body() as ImportReport
    }
    const urls = async () => {
      const links = await webtoon.related('links').query().orderBy('position', 'asc')
      return links.map((link) => link.url)
    }

    await send(await createUser('vorlune_simple'))
    assert.deepEqual(await urls(), [LINK])

    const report = await send(await testUser())
    assert.deepInclude(report.summary, { toUpdate: 1, unchanged: 0, errors: 0 })
    assert.deepEqual(report.toUpdate[0].warnings, ['Lien de lecture ajouté à la fiche.'])
    assert.deepEqual(await urls(), [LINK, other.url])
    // La date de derniere progression ne bouge pas.
    const before = entry.updatedAt.toMillis()
    await entry.refresh()
    assert.equal(entry.updatedAt.toMillis(), before)

    const again = await send(await testUser())
    assert.deepInclude(again.summary, { toUpdate: 0, unchanged: 1 })
  })

  test('un webtoon en corbeille est signale en apercu et restaure seulement en apply', async ({
    client,
    assert,
  }) => {
    const { webtoon, entry } = await createListedWebtoon('Vorlune Restauree')
    const document = await exportJson(client)
    await Webtoon.query().where('id', webtoon.id).update({ deleted_at: DateTime.now().toJSDate() })

    const preview = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(document)
    const previewReport = preview.body() as ImportReport
    assert.equal(previewReport.summary.webtoonsToRestore, 1)
    // Restauration visible : une mise a jour, jamais un "inchange".
    assert.deepInclude(previewReport.summary, { toUpdate: 1, unchanged: 0 })
    assert.equal(previewReport.toUpdate[0].webtoon, 'restore')
    const stillTrashed = await Webtoon.findOrFail(webtoon.id)
    assert.isNotNull(stillTrashed.deletedAt)

    const applied = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(document)
    applied.assertStatus(200)
    const restored = await Webtoon.findOrFail(webtoon.id)
    assert.isNull(restored.deletedAt)
    // Pas de doublon : l'entree d'origine revient.
    const user = await testUser()
    const entries = await UserWebtoon.query().where('userId', user.id)
    assert.deepEqual(
      entries.map((item) => item.id),
      [entry.id]
    )

    // Second import du meme fichier : tout est inchange.
    const again = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(document)
    assert.deepInclude((again.body() as ImportReport).summary, {
      toUpdate: 0,
      unchanged: 1,
      webtoonsToRestore: 0,
    })
  })

  test('correspondance par titre alternatif et genres inconnus signales', async ({
    client,
    assert,
  }) => {
    const { webtoon } = await createListedWebtoon('Vorlune Principal')

    const response = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(
        payload([
          importEntry('Autre nom', {
            webtoon: { alternativeTitles: [{ title: 'VORLUNE principal alt', language: 'fr' }] },
            chaptersRead: 12,
          }),
          importEntry('Brascal Genres', { webtoon: { genres: ['romance', 'genre-inexistant'] } }),
        ])
      )

    const report = response.body() as ImportReport
    assert.equal(report.unchanged[0].webtoon, 'existing')
    assert.deepEqual(report.toCreate[0].warnings, ['Genre inconnu ignoré : genre-inexistant.'])

    await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(payload([importEntry('Brascal Genres', { webtoon: { genres: ['romance', 'x'] } })]))
    const created = await Webtoon.query()
      .where('title', 'Brascal Genres')
      .preload('genres')
      .firstOrFail()
    assert.deepEqual(
      created.genres.map((genre) => genre.slug),
      ['romance']
    )
    assert.notEqual(created.id, webtoon.id)
  })

  test('deux entrees du fichier pour le meme webtoon : erreur', async ({ client, assert }) => {
    const response = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(payload([importEntry('Brascal Jumeau'), importEntry('brascal-jumeau')]))

    const report = response.body() as ImportReport
    assert.deepEqual(report.errors, [
      {
        index: 1,
        title: 'brascal-jumeau',
        message: 'Ce titre apparaît déjà dans le fichier (entrée 1).',
      },
    ])
  })

  test('tags : recrees par nom sans casse, couleur hors charte remplacee par primary, limite de 50', async ({
    client,
    assert,
  }) => {
    const user = await testUser()
    await Tag.create({ userId: user.id, name: 'Relecture', color: 'blue' })

    const response = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(
        payload(
          [importEntry('Brascal Tags', { tags: ['relecture', 'Coup de coeur'] })],
          [
            { name: 'Coup de coeur', color: '#ff0000' },
            { name: 'Pastel', color: 'rose' },
          ]
        )
      )

    response.assertStatus(200)
    assert.deepEqual((response.body() as ImportReport).tagsToCreate, ['Coup de coeur', 'Pastel'])
    const tags = await Tag.query().where('userId', user.id).orderBy('name')
    assert.deepEqual(
      tags.map((tag) => [tag.name, tag.color]),
      [
        ['Coup de coeur', 'primary'],
        ['Pastel', 'rose'],
        ['Relecture', 'blue'],
      ]
    )

    const tooMany = Array.from({ length: TAGS_PER_USER_LIMIT }, (_, i) => ({
      name: `Tag ${i}`,
      color: 'beige',
    }))
    const refused = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(payload([], tooMany))
    refused.assertStatus(422)
    const report = refused.body() as ImportReport
    assert.equal(report.errors[0].index, null)
    assert.include(report.errors[0].message, 'limite de 50 tags')
    assert.lengthOf(await Tag.query().where('userId', user.id), 3)
  })

  test('les entrees d un autre utilisateur ne sont ni lues ni modifiees', async ({
    client,
    assert,
  }) => {
    const other = await User.create({
      username: `other-${DateTime.now().toMillis()}`,
      password: 'not-a-real-hash',
      createdAt: DateTime.now().plus({ days: 1 }),
    })
    const webtoon = await Webtoon.create({ title: 'Brascal Partage', author: 'Test' })
    const otherEntry = await UserWebtoon.create({
      userId: other.id,
      webtoonId: webtoon.id,
      status: 'reading',
      chaptersRead: 50,
    })

    const response = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'apply' })
      .json(payload([importEntry('Brascal Partage', { chaptersRead: 2 })]))

    response.assertStatus(200)
    assert.equal((response.body() as ImportReport).toCreate[0].webtoon, 'existing')
    const user = await testUser()
    const mine = await UserWebtoon.query()
      .where('userId', user.id)
      .where('webtoonId', webtoon.id)
      .firstOrFail()
    assert.equal(mine.chaptersRead, 2)
    const untouched = await UserWebtoon.findOrFail(otherEntry.id)
    assert.equal(untouched.chaptersRead, 50)
  })

  test('validation stricte : version, statut, dates et nombre d entrees (422)', async ({
    client,
  }) => {
    const cases = [
      { ...payload([]), version: 2 },
      { entries: [] },
      payload([importEntry('Brascal Statut', { status: 'unknown' })]),
      payload([importEntry('Brascal Date', { startedAt: '2026-02-30' })]),
      payload([importEntry('Brascal Note', { rating: 8.3 })]),
      payload([
        importEntry('Brascal Historique', {
          history: [{ before: 0, after: 1, createdAt: '2026-01-01' }],
        }),
      ]),
      payload([importEntry('Brascal Lien', { webtoon: { coverUrl: 'javascript:alert(1)' } })]),
      payload(Array.from({ length: IMPORT_MAX_ENTRIES + 1 }, (_, i) => importEntry(`T${i}`))),
    ]
    for (const body of cases) {
      const response = await client
        .post('/api/user/import')
        .loginAs(await testUser())
        .json(body)
      response.assertStatus(422)
    }
    const badMode = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .qs({ mode: 'force' })
      .json(payload([]))
    badMode.assertStatus(422)
  })

  test('dates dans le futur refusees (422), tolerance de quelques minutes', async ({
    client,
    assert,
  }) => {
    const tomorrow = DateTime.now().setZone('Europe/Paris').plus({ days: 1 }).toISODate()!
    const inOneHour = DateTime.now().plus({ hours: 1 }).toUTC().toISO()!
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ startedAt: tomorrow }, 'entries.0.startedAt'],
      [{ finishedAt: tomorrow }, 'entries.0.finishedAt'],
      [
        { history: [{ before: 0, after: 1, createdAt: inOneHour }] },
        'entries.0.history.0.createdAt',
      ],
    ]
    for (const [fields, field] of cases) {
      const response = await client
        .post('/api/user/import')
        .loginAs(await testUser())
        .json(payload([importEntry('Brascal Futur', fields)]))
      response.assertStatus(422)
      const errors = response.body().errors as Array<{ field: string; rule: string }>
      assert.isTrue(
        errors.some((error) => error.field === field && error.rule === 'notFuture'),
        field
      )
    }

    const today = DateTime.now().setZone('Europe/Paris').toISODate()!
    const inTwoMinutes = DateTime.now().plus({ minutes: 2 }).toUTC().toISO()!
    const accepted = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(
        payload([
          importEntry('Brascal Present', {
            startedAt: today,
            history: [{ before: 0, after: 3, createdAt: inTwoMinutes }],
          }),
        ])
      )
    accepted.assertStatus(200)
  })

  test('limite du corps : 2 Mo pour l import, 100 ko ailleurs (413)', async ({
    client,
    assert,
  }) => {
    // ~300 ko : refuse par les autres routes, accepte par l'import.
    const medium = payload([importEntry('Brascal Gros', { comment: 'x'.repeat(9_000) })])
    medium.entries.push(
      ...Array.from({ length: 32 }, (_, i) =>
        importEntry(`Brascal Gros ${i}`, { comment: 'x'.repeat(9_000) })
      )
    )
    const accepted = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(medium)
    accepted.assertStatus(200)
    const refusedElsewhere = await client
      .post('/api/webtoons')
      .loginAs(await testUser())
      .json({ title: 'Brascal', author: 'x', description: 'x'.repeat(200_000) })
    refusedElsewhere.assertStatus(413)

    const huge = payload([importEntry('Brascal Enorme', { comment: 'x'.repeat(2_200_000) })])
    const tooLarge = await client
      .post('/api/user/import')
      .loginAs(await testUser())
      .json(huge)
    tooLarge.assertStatus(413)
    const document = await exportJson(client)
    assert.lengthOf(document.entries, 0)
  })
})
