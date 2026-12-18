import { test } from '@japa/runner'
import { normalizeTitle } from '#services/title_normalizer'

test.group('normalizeTitle', () => {
  test('retire les accents', ({ assert }) => {
    assert.equal(normalizeTitle('Héroïne à Noël'), 'heroine a noel')
  })

  test('ignore la casse', ({ assert }) => {
    assert.equal(normalizeTitle('TOWER of God'), 'tower of god')
  })

  test('reduit les espaces multiples et retire ceux des bords', ({ assert }) => {
    assert.equal(normalizeTitle('  Tower \t of\n  God  '), 'tower of god')
  })

  test('remplace la ponctuation par un espace', ({ assert }) => {
    assert.equal(normalizeTitle('Solo Leveling: Ragnarok!'), 'solo leveling ragnarok')
    assert.equal(normalizeTitle('Tower-of-God'), 'tower of god')
    assert.equal(normalizeTitle('100% _vrai_'), '100 vrai')
  })

  test('retire les apostrophes sans espace', ({ assert }) => {
    assert.equal(normalizeTitle("Hero's Tale"), 'heros tale')
    assert.equal(normalizeTitle('Hero\u2019s Tale'), 'heros tale')
  })

  test('conserve les ecritures non latines', ({ assert }) => {
    assert.equal(normalizeTitle('나 혼자만 레벨업'), '나 혼자만 레벨업')
    assert.equal(normalizeTitle('俺だけレベルアップな件'), '俺だけレベルアップな件')
    // Marques de voisement japonaises conservees : "バ" n'est pas "ハ".
    assert.notEqual(normalizeTitle('バ'), normalizeTitle('ハ'))
  })

  test('renvoie une chaine vide pour de la ponctuation seule', ({ assert }) => {
    assert.equal(normalizeTitle(' !?. '), '')
  })
})
