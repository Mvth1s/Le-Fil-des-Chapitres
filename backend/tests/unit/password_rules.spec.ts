import { readFile } from 'node:fs/promises'
import { test } from '@japa/runner'
import { hasEnoughDistinctCharacters, isBuiltOnKnownWords } from '#services/password_rules'

const COPIES = [
  '../../app/services/password_rules.ts',
  '../../../frontend/app/utils/password_rules.ts',
]

test.group('Regles de mot de passe', () => {
  test('la copie du frontend est identique', async ({ assert }) => {
    const [backend, frontend] = await Promise.all(
      COPIES.map((path) => readFile(new URL(path, import.meta.url), 'utf8'))
    )
    assert.equal(frontend, backend)
  })

  test('5 caracteres differents, sans tenir compte de la casse', ({ assert }) => {
    assert.isFalse(hasEnoughDistinctCharacters('aAbBcCdDaAbB'))
    assert.isTrue(hasEnoughDistinctCharacters('abcdeabcdeab'))
  })

  test('construit sur un mot connu', ({ assert }) => {
    assert.isTrue(isBuiltOnKnownWords('Webtoon-2026!'))
    assert.isTrue(isBuiltOnKnownWords('lectrice12345', 'Lectrice'))
    assert.isTrue(isBuiltOnKnownWords('marie.lou-123', undefined, 'marie.lou@example.com'))
    // Assez de lettres en dehors du mot, ou pseudo trop court pour compter.
    assert.isFalse(isBuiltOnKnownWords('webtoon lanterne violon'))
    assert.isFalse(isBuiltOnKnownWords('max max max 1', 'max'))
  })
})
