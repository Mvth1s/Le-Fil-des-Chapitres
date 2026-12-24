import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Webtoon from '#models/webtoon'
import { syncCatalogue, type FetchJson } from '#services/catalogue_sync'

const MANGADEX_ID = '11111111-2222-4333-8444-555555555555'
const DESCRIPTION = 'Resume.\n\nSource : https://www.mangaupdates.com/series/abc1234/titre'

const series = {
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
    originalLanguage: 'ko',
    year: 2018,
    tags: [{ attributes: { name: { en: 'Demons' } } }],
  },
  relationships: [],
}

/** Fausses API : aucune requete reseau dans les tests. */
const fakeGet =
  (chapters: { fr: unknown; en: unknown }): FetchJson =>
  async (url) => {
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
    await Webtoon.query().update({ description: null })
  })

  test('complete une fiche, puis ne suit plus que les chapitres', async ({ assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Sync A',
      author: 'Auteur',
      description: DESCRIPTION,
    })

    const first = await run(volumes('12.5', '3', 'none'), volumes('45'))
    assert.deepEqual(first, { checked: 1, completed: 1, newChapters: 1, failed: 0 })
    await webtoon.refresh()
    await webtoon.load('genres')
    assert.containSubset(webtoon.serialize(), {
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
      description: DESCRIPTION,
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

  test('source MangaDex : MangaUpdates est retrouve par son identifiant', async ({ assert }) => {
    const webtoon = await Webtoon.create({
      title: 'Sync F',
      author: 'Auteur',
      description: `Source : https://mangadex.org/title/${MANGADEX_ID}`,
    })
    await run(volumes('8'), [])
    await webtoon.refresh()
    assert.equal(webtoon.artist, 'Dessinateur')
    assert.equal(webtoon.latestChapterFr, 8)
    assert.equal(webtoon.latestChapterEn, 40)
  })

  test('fiche en echec ou sans source et dry-run', async ({ assert }) => {
    const broken = DESCRIPTION.replace('abc1234', 'def456')
    await Webtoon.create({ title: 'Sync C', author: 'Auteur', description: broken })
    await Webtoon.create({ title: 'Sync D', author: 'Auteur', description: 'Sans source' })
    const kept = await Webtoon.create({
      title: 'Sync E',
      author: 'Auteur',
      description: DESCRIPTION,
    })

    const report = await run([], [], true)
    assert.deepEqual(report, { checked: 1, completed: 1, newChapters: 1, failed: 1 })
    await kept.refresh()
    assert.isNull(kept.latestChapterEn)
    assert.isNull(kept.syncedAt)
  })
})
