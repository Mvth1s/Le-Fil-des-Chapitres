import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Webtoon from '#models/webtoon'
import WebtoonLink from '#models/webtoon_link'
import { rhythmFrom } from '#services/catalogue_enrich'
import {
  latestFromWebtoonRss,
  syncCatalogue,
  wasRecentlySynced,
  type FetchJson,
} from '#services/catalogue_sync'

const MANGADEX_ID = '11111111-2222-4333-8444-555555555555'
const SOURCE = { mangaupdatesId: 'abc1234' }

const series = {
  description: 'A hunter wakes up.\n\n**Original Webtoon:**  \n[Naver](https://comic.naver.com/1)',
  title: 'Titre source',
  type: 'Manhwa',
  year: '2019',
  latest_chapter: 40,
  authors: [
    { name: 'Auteur', type: 'Author' },
    { name: 'Dessinateur', type: 'Artist' },
  ],
  genres: [{ genre: 'Action' }, { genre: 'Shounen' }],
  categories: [
    { category: 'Murim', votes: 5 },
    { category: 'Harem', votes: 1 },
    { category: 'Inconnue', votes: 9 },
  ],
}

const manga = {
  id: MANGADEX_ID,
  attributes: {
    links: { mu: 'abc1234' },
    description: { fr: 'Un chasseur se réveille.', en: 'Autre.' },
    originalLanguage: 'ko',
    year: 2018,
    tags: [{ attributes: { name: { en: 'Demons' } } }],
  },
  relationships: [],
}

const rss = (...titles: string[]) =>
  `<rss><channel><title><![CDATA[Ep. 999]]></title>${titles
    .map((title) => `<item><title><![CDATA[${title}]]></title></item>`)
    .join('')}</channel></rss>`

/** Fausses API : aucune requete reseau dans les tests. */
const fakeGet =
  (
    chapters: { fr: unknown; en: unknown },
    extra: { results?: unknown[]; series?: object; releases?: unknown[]; status?: string } = {}
  ): FetchJson =>
  async (url) => {
    if (url.endsWith('/v1/series/search')) return { results: extra.results ?? [] }
    if (url.endsWith('/v1/releases/search')) return { results: extra.releases ?? [] }
    if (url.includes('webtoons.com')) {
      if (!url.endsWith('/fr/action/titre/rss?title_no=12')) throw new Error('HTTP 500')
      return rss('Ep. 96', 'Ep. 95')
    }
    if (url.startsWith('https://api.mangaupdates.com/v1/series/')) {
      if (url !== `https://api.mangaupdates.com/v1/series/${Number.parseInt('abc1234', 36)}`) {
        throw new Error('HTTP 404')
      }
      return { ...series, ...extra.series }
    }
    if (url.includes('/aggregate')) {
      return { volumes: url.endsWith('=fr') ? chapters.fr : chapters.en }
    }
    // Fiche MangaDex directe, ou resultats de recherche.
    const found = { ...manga, attributes: { ...manga.attributes, status: extra.status } }
    if (url.includes(`/manga/${MANGADEX_ID}?`)) return { data: found }
    return { data: [{ id: 'autre-oeuvre', attributes: { links: { mu: 'zzz' } } }, found] }
  }

const volumes = (...chapters: string[]) => ({
  none: { chapters: Object.fromEntries(chapters.map((chapter) => [chapter, { chapter }])) },
})
const run = (fr: unknown, en: unknown, dryRun = false) =>
  syncCatalogue({ noDelay: true, rhythm: false, dryRun, get: fakeGet({ fr, en }) })

test.group('Synchronisation du catalogue', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  // Les autres fiches de la base de test ne sont pas concernees.
  group.each.setup(async () => {
    await Webtoon.query().update({ deleted_at: new Date() })
    await WebtoonLink.query().delete()
  })

  test('complete une fiche, puis ne suit plus que les chapitres', async ({ assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Sync A',
      author: 'Auteur',
      ...SOURCE,
    })

    const first = await run(volumes('12.5', '3', 'none'), volumes('45'))
    assert.containSubset(first, { checked: 1, completed: 1, newChapters: 1, failed: 0 })
    await webtoon.refresh()
    await webtoon.load('genres')
    assert.containSubset(webtoon.serialize(), {
      descriptionFr: 'Un chasseur se réveille.',
      descriptionEn: 'A hunter wakes up.',
      artist: 'Dessinateur',
      originCountry: 'KR',
      releaseStart: '2019',
      latestChapterFr: 12,
      latestChapterEn: 45,
      // Le plus grand du francais et de l'anglais.
      chaptersTotal: 45,
    })
    assert.sameMembers(
      webtoon.genres.map((genre) => genre.slug),
      ['action', 'shonen', 'murim', 'demons']
    )

    // Corrections a la main : gardees. Source en retard : pas de recul.
    await webtoon.related('genres').detach()
    await webtoon.merge({ artist: null }).save()
    await run([], [])
    await webtoon.refresh()
    await webtoon.load('genres')
    assert.isNull(webtoon.artist)
    assert.lengthOf(webtoon.genres, 0)
    assert.equal(webtoon.latestChapterFr, 12)
    assert.equal(webtoon.latestChapterEn, 45)
  })

  test('ajoute les liens WEBTOON officiels, verifies par leur flux', async ({ assert }) => {
    const webtoon = await Webtoon.create({ title: 'Sync liens', author: 'Auteur', ...SOURCE })
    await webtoon
      .related('links')
      .create({ url: 'https://tapas.io/series/titre', language: 'en', position: 0 })
    const description = `A hunter.
      [FR](https://www.webtoons.com/fr/ACTION/titre/list?title_no=12)
      [EN](https://www.webtoons.com/en/action/retiree/list?title_no=99)`
    const sync = (latest: number) =>
      syncCatalogue({
        noDelay: true,
        rhythm: false,
        get: fakeGet({ fr: [], en: [] }, { series: { description, latest_chapter: latest } }),
      })
    const urls = async () => {
      const links = await webtoon.related('links').query().orderBy('position')
      return links.map(({ url }) => url)
    }

    // Le flux s'arrete a 96 : un extrait pour une serie de 900 chapitres.
    await sync(900)
    assert.deepEqual(await urls(), ['https://tapas.io/series/titre'])

    await webtoon.merge({ latestChapterEn: null }).save()
    const report = await sync(100)
    const expected = [
      'https://tapas.io/series/titre',
      'https://www.webtoons.com/fr/action/titre/list?title_no=12',
    ]
    assert.deepEqual(await urls(), expected)
    assert.equal(report.changes[0].links, 1)
    await webtoon.refresh()
    assert.equal(webtoon.latestChapterFr, 96)

    const again = await sync(100)
    assert.deepEqual(await urls(), expected)
    assert.lengthOf(again.changes, 0)
  })

  test('releve deja fait cette nuit', async ({ assert }) => {
    const webtoon = await Webtoon.create({ title: 'Sync garde', author: 'Auteur', ...SOURCE })
    assert.isFalse(await wasRecentlySynced())
    await run([], [])
    assert.isTrue(await wasRecentlySynced())
    await Webtoon.query()
      .where('id', webtoon.id)
      .update({ synced_at: new Date(Date.now() - 20 * 3600 * 1000) })
    assert.isFalse(await wasRecentlySynced())
  })

  test('ne remplace pas les champs deja remplis', async ({ assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Sync B',
      author: 'Auteur',
      ...SOURCE,
      artist: 'Saisi a la main',
      releaseEnd: '2018',
      latestChapterEn: 60,
    })
    await run([], [])
    await webtoon.refresh()
    assert.equal(webtoon.artist, 'Saisi a la main')
    assert.isNull(webtoon.releaseStart)
    assert.equal(webtoon.latestChapterEn, 60)
  })

  test('resume redige pour le site : remplace par celui de MangaDex', async ({ assert }) => {
    const written = { ...SOURCE, author: 'Auteur', descriptionFr: 'Texte du site' }
    const bySite = await Webtoon.create({
      title: 'Sync site',
      ...written,
      descriptionFrBySite: true,
    })
    // Deja completee : le remplacement ne depend pas du premier passage.
    await Webtoon.query().where('id', bySite.id).update({ synced_at: new Date() })
    await run([], [])
    await bySite.refresh()
    assert.equal(bySite.descriptionFr, 'Un chasseur se réveille.')
    assert.isFalse(bySite.descriptionFrBySite)

    // Saisi a la main : garde, et la mention disparait.
    await bySite.merge({ descriptionFrBySite: true }).save()
    await bySite.merge({ descriptionFr: 'Texte saisi' }).save()
    assert.isFalse(bySite.descriptionFrBySite)
    await run([], [])
    await bySite.refresh()
    assert.equal(bySite.descriptionFr, 'Texte saisi')
  })

  test('source MangaDex : MangaUpdates est retrouve par son identifiant', async ({ assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Sync F',
      author: 'Auteur',
      mangadexId: MANGADEX_ID,
    })
    await run(volumes('8'), [])
    await webtoon.refresh()
    assert.equal(webtoon.artist, 'Dessinateur')
    assert.equal(webtoon.latestChapterFr, 8)
    assert.equal(webtoon.latestChapterEn, 40)
  })

  test('lien WEBTOON : dernier episode du flux, un flux en panne est ignore', async ({
    assert,
  }) => {
    const webtoon = await Webtoon.create({ title: 'Sync G', author: 'Auteur' })
    await webtoon.related('links').createMany([
      {
        url: 'https://www.webtoons.com/en/action/titre/list?title_no=13',
        language: 'en',
        position: 0,
      },
      {
        url: 'https://www.webtoons.com/fr/action/titre/list?title_no=12',
        language: 'fr',
        position: 1,
      },
    ])
    const report = await run([], [])
    assert.containSubset(report, { checked: 1, completed: 0, newChapters: 1, failed: 0 })
    assert.deepEqual(report.changes, [
      {
        id: webtoon.id,
        title: 'Sync G',
        completed: false,
        fr: { from: null, to: 96 },
        en: null,
      },
    ])
    assert.deepEqual(report.errors, [
      { title: 'Sync G', message: 'flux WEBTOON illisible (HTTP 500)' },
    ])
    await webtoon.refresh()
    assert.equal(webtoon.latestChapterFr, 96)
    assert.isNull(webtoon.latestChapterEn)
    // Une source ajoutee plus tard doit encore completer la fiche.
    assert.isNull(webtoon.syncedAt)
  })

  test('numeros des episodes WEBTOON', ({ assert }) => {
    assert.equal(latestFromWebtoonRss(rss('EP188', 'EP187')), 188)
    assert.equal(latestFromWebtoonRss(rss('Ep.24 Trouvé !', 'Épilogue')), 24)
    assert.isNull(latestFromWebtoonRss(rss('[Saison 2] Ep. 4', 'Prologue')))
    assert.isNull(latestFromWebtoonRss('<html></html>'))
  })

  test('fiche en echec ou sans source et dry-run', async ({ assert }) => {
    await Webtoon.create({ title: 'Sync C', author: 'Auteur', mangaupdatesId: 'def456' })
    await Webtoon.create({ title: 'Sync D', author: 'Auteur' })
    const kept = await Webtoon.create({
      title: 'Sync E',
      author: 'Auteur',
      ...SOURCE,
    })

    const report = await run([], [], true)
    assert.containSubset(report, { checked: 1, completed: 1, newChapters: 1, failed: 1 })
    assert.deepEqual(report.unlinked, [{ title: 'Sync D', reason: 'aucun titre identique' }])
    await kept.refresh()
    assert.isNull(kept.latestChapterEn)
    assert.isNull(kept.syncedAt)
  })

  const runWith = (extra: Parameters<typeof fakeGet>[1], rhythm = false) =>
    syncCatalogue({ noDelay: true, rhythm, get: fakeGet({ fr: [], en: [] }, extra) })

  test('serie terminee relue chaque nuit, total jamais en baisse', async ({ assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Sync fin',
      author: 'Auteur',
      ...SOURCE,
      publicationStatus: 'finished',
      chaptersTotal: 30,
    })
    await Webtoon.query().where('id', webtoon.id).update({ synced_at: new Date() })
    const report = await run([], [])
    assert.equal(report.checked, 1)
    await webtoon.refresh()
    assert.equal(webtoon.chaptersTotal, 40)

    await webtoon.merge({ chaptersTotal: 50 }).save()
    await run([], [])
    await webtoon.refresh()
    assert.equal(webtoon.chaptersTotal, 50)
  })

  test('titres alternatifs : ajoutes une fois, jamais celui d une autre fiche', async ({
    assert,
  }) => {
    await Webtoon.create({ title: 'Titre pris', author: 'Auteur' })
    const webtoon = await Webtoon.create({ title: 'Sync titres', author: 'Auteur', ...SOURCE })
    const extra = {
      series: {
        associated: [
          { title: '전지적 독자 시점' },
          { title: 'Titre pris' },
          { title: 'L&#039;autre' },
          { title: 'SYNC TITRES' },
          { title: '!!!' },
        ],
      },
    }
    const first = await runWith(extra)
    assert.equal(first.changes[0].titles, 3)
    const second = await runWith(extra)
    assert.lengthOf(second.changes, 0)
    await webtoon.load('alternativeTitles')
    assert.sameDeepMembers(
      webtoon.alternativeTitles.map(({ title, language }) => ({ title, language })),
      [
        { title: 'Titre source', language: 'other' },
        { title: '전지적 독자 시점', language: 'ko' },
        { title: "L'autre", language: 'other' },
      ]
    )
  })

  test('fiche sans source : reliee sur un titre identique et unique', async ({ assert }) => {
    const record = (id: string, title: string, type = 'Manhwa') => ({
      hit_title: title,
      record: { series_id: Number.parseInt(id, 36), title, type },
    })
    const webtoon = await Webtoon.create({ title: 'Sync lien', author: 'Inconnu' })
    const results = [
      record('abc1234', 'Sync Lien !'),
      record('zzz1234', 'Sync lien', 'Novel'),
      record('yyy1234', 'Sync lien 2'),
    ]

    const twice = await runWith({ results: [...results, record('xxx1234', 'Sync lien')] })
    assert.deepEqual(twice.unlinked, [{ title: 'Sync lien', reason: '2 séries du même nom' }])

    const homonym = await runWith({ results: [record('abc1234', 'Sync lien', 'Manga')] })
    assert.deepEqual(homonym.unlinked, [
      { title: 'Sync lien', reason: 'un manga japonais porte ce nom' },
    ])

    const report = await runWith({
      results,
      series: { image: { url: { original: 'https://cdn.example.test/a.jpg' } } },
    })
    assert.isTrue(report.changes[0].linked)
    await webtoon.refresh()
    assert.containSubset(webtoon.serialize(), {
      mangaupdatesId: 'abc1234',
      author: 'Auteur',
      coverUrl: 'https://cdn.example.test/a.jpg',
    })

    const copy = await Webtoon.create({ title: 'Sync-lien (copie)', author: 'A' })
    const same = await runWith({ results: [record('abc1234', 'Sync lien copie')] })
    assert.deepEqual(same.unlinked, [{ title: copy.title, reason: 'même série que Sync lien' }])
  })

  test('"-" saisi faute de mieux : complete comme un champ vide', async ({ assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Sync tirets',
      author: '-',
      artist: ' - ',
      descriptionFr: '-',
      ...SOURCE,
    })
    // Deja passee une fois : les tirets doivent quand meme partir.
    await Webtoon.query().where('id', webtoon.id).update({ synced_at: new Date() })
    await run([], [])
    await webtoon.refresh()
    assert.containSubset(webtoon.serialize(), {
      author: 'Auteur',
      artist: 'Dessinateur',
      descriptionFr: 'Un chasseur se réveille.',
    })
  })

  test('etat de la serie : change si les sources s accordent, jamais rouverte', async ({
    assert,
  }) => {
    const webtoon = await Webtoon.create({ title: 'Sync etat', author: 'Auteur', ...SOURCE })
    const statusAfter = async (mangaUpdates: string, mangaDex: string) => {
      await runWith({ series: { status: mangaUpdates }, status: mangaDex })
      await webtoon.refresh()
      return webtoon.publicationStatus
    }
    assert.equal(await statusAfter('40 Chapters (Complete)', 'ongoing'), 'ongoing')
    assert.equal(await statusAfter('40 Chapters (Hiatus)', 'hiatus'), 'hiatus')
    assert.equal(await statusAfter('40 Chapters (Complete)', 'completed'), 'finished')
    assert.equal(await statusAfter('40 Chapters (Ongoing)', 'ongoing'), 'finished')
  })

  test('rythme de parution : rempli s il manque', async ({ assert }) => {
    const webtoon = await Webtoon.create({ title: 'Sync rythme', author: 'Auteur', ...SOURCE })
    const releases = Array.from({ length: 8 }, (_, index) => ({
      record: {
        chapter: String(40 - index),
        release_date: new Date(Date.now() - (index * 7 + 1) * 24 * 3600 * 1000)
          .toISOString()
          .slice(0, 10),
      },
    }))
    await runWith({ releases }, true)
    await webtoon.refresh()
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000).getUTCDay()
    assert.equal(webtoon.releaseFrequency, 'weekly')
    assert.equal(webtoon.releaseDay, (yesterday + 6) % 7)
  })

  test('rythme de parution : seule la premiere sortie d un chapitre compte', ({ assert }) => {
    const now = new Date('2026-12-27T00:00:00Z')
    const release = (chapter: string, date: string) => ({ chapter, date })
    const weekly = [
      release('10', '2026-11-24'),
      release('11', '2026-12-01'),
      release('9-10', '2026-12-03'),
      release('12', '2026-12-08'),
      release('11', '2026-12-11'),
      release('13 + bonus', '2026-12-15'),
      release('14', '2026-12-22'),
    ]
    assert.deepEqual(rhythmFrom(weekly, now), { day: 1, frequency: 'weekly' })
    // Trop peu de sorties, ou trop anciennes.
    assert.isNull(rhythmFrom(weekly.slice(0, 4), now))
    assert.isNull(rhythmFrom(weekly, new Date('2027-12-27T00:00:00Z')))
    // Un jour different chaque semaine.
    assert.isNull(
      rhythmFrom(
        ['11-23', '12-01', '12-09', '12-17', '12-25'].map((day, index) =>
          release(String(index + 1), `2026-${day}`)
        ),
        now
      )
    )
  })
})
