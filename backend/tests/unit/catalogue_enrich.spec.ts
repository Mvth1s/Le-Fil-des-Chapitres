import { test } from '@japa/runner'
import { officialWebtoonLinks, previousSeasons } from '#services/catalogue_enrich'

test.group('Saisons', () => {
  test('numerotation qui repart de 1 : saisons precedentes ajoutees', ({ assert }) => {
    const status =
      '652 Chapters (Ongoing)\n\nS1: 78 Chapters + Prologue  \nS2: 337 Chapters + Prologue  \nS3: 235 Chapters'
    assert.equal(previousSeasons({ latest_chapter: 235, status }), 415)
    // La traduction suit de pres la version originale.
    assert.equal(previousSeasons({ latest_chapter: 233, status }), 415)
  })

  test('0 dans le doute', ({ assert }) => {
    for (const [latest, status] of [
      // Numerotation continue.
      [93, 'S1: 53 Chapters (1~53)\nS2: 40 Chapters (54~93)'],
      [133, 'S1: 51 Chapters\nS2: 82 Chapters'],
      // Traduction loin derriere : saison en cours inconnue.
      [50, 'S1: 100 Chapters\nS2: 220 Chapters'],
      [40, '40 Chapters (Ongoing)'],
      [40, null],
    ] as const) {
      assert.equal(previousSeasons({ latest_chapter: latest, status }), 0, String(status))
    }
    assert.equal(previousSeasons(null), 0)
  })
})

test.group('Liens WEBTOON officiels', () => {
  test('un lien par langue, sous sa forme enregistree', ({ assert }) => {
    const description = `**Links:** [FR](https://www.webtoons.com/fr/ACTION/titre/list?title_no=12),
      [EN](http://www.webtoons.com/en/action/title/list?title_no=3&page=2),
      [ID](https://www.webtoons.com/id/action/judul/list?title_no=9)`
    assert.deepEqual(
      [...officialWebtoonLinks({ description }, null)],
      [
        ['fr', 'https://www.webtoons.com/fr/action/titre/list?title_no=12'],
        ['en', 'https://www.webtoons.com/en/action/title/list?title_no=3'],
      ]
    )
    assert.equal(officialWebtoonLinks(null, null).size, 0)
  })
})
