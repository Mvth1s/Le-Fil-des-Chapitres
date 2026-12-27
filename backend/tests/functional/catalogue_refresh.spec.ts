import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Webtoon from '#models/webtoon'
import { isTrustedCover, refreshCatalogue } from '#services/catalogue_refresh'
import type { FetchJson } from '#services/catalogue_sync'

const COVER = 'https://cdn.mangaupdates.com/image/i1.jpg'
const FEED = 'https://www.webtoons.com/fr/action/titre/rss?title_no=12'

const get =
  (french: string | null, link = ''): FetchJson =>
  async (url) => {
    if (url === FEED) {
      return '<rss><channel><description><![CDATA[Résumé officiel.]]></description><item><description>Épisode</description></item></channel></rss>'
    }
    if (url.startsWith('https://api.mangaupdates.com/v1/series/')) {
      return {
        title: 'Titre',
        type: 'Manhwa',
        description: `Summary.\n\n**Official Translations:**\n[French](${link})`,
        authors: [
          { name: 'KI Soryeong', type: 'Author' },
          { name: 'Chugong', type: 'Author' },
          { name: 'Studio', type: 'Artist' },
        ],
        genres: [{ genre: 'Action' }],
        image: { url: { original: COVER } },
      }
    }
    if (url.includes('/aggregate')) throw new Error('requete inutile')
    return {
      data: [
        {
          id: 'x',
          attributes: { links: { mu: 'abc1234' }, description: french ? { fr: french } : {} },
        },
      ],
    }
  }

test.group('Actualisation du catalogue', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(async () => {
    await Webtoon.query().update({ deleted_at: new Date() })
  })
  const create = (values: object) =>
    Webtoon.create({
      title: 'Fiche',
      author: 'Chugong, Ki Soryeong',
      mangaupdatesId: 'abc1234',
      coverUrl: 'https://scans.test/a.jpg',
      descriptionFr: 'Texte de scan',
      ...values,
    })

  test('remplace couverture, resume et credits, garde les noms equivalents', async ({ assert }) => {
    const webtoon = await create({ artist: 'Faux' })
    const lines: string[] = []
    const options = { noDelay: true, get: get('Résumé MangaDex.') }
    await refreshCatalogue({ ...options, dryRun: true, log: (line) => lines.push(line) })
    await webtoon.refresh()
    assert.equal(webtoon.descriptionFr, 'Texte de scan')
    assert.include(lines, 'Fiche | description_fr | Texte de scan => Résumé MangaDex.')

    const report = await refreshCatalogue(options)
    assert.deepEqual(report, { checked: 1, changed: 1, failed: 0, toReview: 0 })
    await webtoon.refresh()
    await webtoon.load('genres')
    assert.equal(webtoon.coverUrl, COVER)
    assert.equal(webtoon.descriptionFr, 'Résumé MangaDex.')
    assert.equal(webtoon.author, 'Chugong, Ki Soryeong')
    assert.equal(webtoon.artist, 'Studio')
    assert.equal(webtoon.originCountry, 'KR')
    assert.deepEqual(
      webtoon.genres.map(({ slug }) => slug),
      ['action']
    )
    const again = await refreshCatalogue(options)
    assert.equal(again.changed, 0)
  })

  test('le resume officiel WEBTOON passe avant MangaDex', async ({ assert }) => {
    const webtoon = await create({ coverUrl: '/api/covers/a.webp' })
    const link = FEED.replace('/rss?', '/list?')
    await refreshCatalogue({ noDelay: true, get: get('Résumé MangaDex.', link) })
    await webtoon.refresh()
    assert.equal(webtoon.descriptionFr, 'Résumé officiel.')
    assert.equal(webtoon.coverUrl, '/api/covers/a.webp')
  })

  test('sans resume francais ailleurs : garde le texte et le signale', async ({ assert }) => {
    const webtoon = await create({})
    const report = await refreshCatalogue({ noDelay: true, get: get(null) })
    assert.equal(report.toReview, 1)
    await webtoon.refresh()
    assert.equal(webtoon.descriptionFr, 'Texte de scan')
  })

  test('couvertures de confiance', ({ assert }) => {
    assert.isTrue(isTrustedCover(COVER))
    assert.isFalse(isTrustedCover('https://mangaupdates.com.scans.test/a.jpg'))
    assert.isFalse(isTrustedCover('pas une adresse'))
  })
})
