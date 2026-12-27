import { test } from '@japa/runner'
import { cleanSummary } from '#services/webtoon_description'

test.group('Resume nettoye', () => {
  test('retire origine, liens, gras et blocs de liens', ({ assert }) => {
    assert.equal(cleanSummary('From Tapas:\nA mage.'), 'A mage.')
    assert.equal(cleanSummary('From [Tappytoon](/group/9a2d3sg/tappytoon):  \nA hero.'), 'A hero.')
    assert.equal(
      cleanSummary('**His brother** is gone.\n\n**Original Webtoon:**\n[Naver](https://a.test)'),
      'His brother is gone.'
    )
    assert.equal(cleanSummary('A tale.\n\n**Official Translations**\nEnglish'), 'A tale.')
  })

  test('refuse un texte qui ne contient que des liens', ({ assert }) => {
    for (const text of [
      'Link: - Official French - Piccoma',
      '**Link:**\n- Official French - [Piccoma](https://piccoma.com/fr/1)',
      'Link: Official English - Tapas, Tappytoon, Lezhin, Pocket Comics',
      'https://www.webtoons.com/fr/action/titre/list?title_no=12',
    ]) {
      assert.isNull(cleanSummary(text), text)
    }
    const real = 'Link, un jeune archiviste, découvre une bibliothèque sans fin.'
    assert.equal(cleanSummary(real), real)
  })

  test('garde un texte ordinaire', ({ assert }) => {
    const text = 'From the day he was born: a curse.'
    assert.equal(cleanSummary(text), text)
  })
})
