import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Webtoon from '#models/webtoon'
import WebtoonLink from '#models/webtoon_link'
import { latestFromWebtoonRss, syncCatalogue, type FetchJson } from '#services/catalogue_sync'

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
  (chapters: { fr: unknown; en: unknown }): FetchJson =>
  async (url) => {
    if (url.includes('webtoons.com')) {
      if (!url.endsWith('/fr/action/titre/rss?title_no=12')) throw new Error('HTTP 500')
      return rss('Ep. 96', 'Ep. 95')
    }
    if (url.startsWith('https://api.mangaupdates.com/v1/series/')) {
      if (url !== `https://api.mangaupdates.com/v1/series/${Number.parseInt('abc1234', 36)}`) {
        throw new Error('HTTP 404')
      }
      return series
    }
    if (url.includes('/aggregate')) {
      return { volumes: url.endsWith('=fr') ? chapters.fr : chapters.en }
    }
    // Fiche MangaDex directe, ou resultats de recherche.
    if (url.includes(`/manga/${MANGADEX_ID}?`)) return { data: manga }
    return { data: [{ id: 'autre-oeuvre', attributes: { links: { mu: 'zzz' } } }, manga] }
  }

const volumes = (...chapters: string[]) => ({
  none: { chapters: Object.fromEntries(chapters.map((chapter) => [chapter, { chapter }])) },
})
const run = (fr: unknown, en: unknown, dryRun = false) =>
  syncCatalogue({ noDelay: true, dryRun, get: fakeGet({ fr, en }) })

test.group('Synchronisation du catalogue', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  // Les autres fiches de la base de test ne sont pas concernees.
  group.each.setup(async () => {
    await Webtoon.query().update({ mangaupdates_id: null, mangadex_id: null })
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
    await kept.refresh()
    assert.isNull(kept.latestChapterEn)
    assert.isNull(kept.syncedAt)
  })
})
