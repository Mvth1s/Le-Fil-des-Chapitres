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

  test('garde un texte ordinaire', ({ assert }) => {
    const text = 'From the day he was born: a curse.'
    assert.equal(cleanSummary(text), text)
  })
})
