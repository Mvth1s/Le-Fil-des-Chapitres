import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import english from '~/locales/en'
import { FRENCH_MESSAGES } from '../../../backend/app/validators/french_messages'

const french = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/.source
const unquote = (literal: string) =>
  literal.slice(1, -1).replace(/\\(.)/g, '$1')

/** Textes passes en dur a t(), countLabel() et plural() dans toute l'app. */
function usedTexts(): Set<string> {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'app'])
    .toString()
    .split('\n')
    .filter((file) => /\.(vue|ts)$/.test(file) && !/design-system|utils\/i18n/.test(file))
  const texts = new Set<string>()
  for (const file of files) {
    const source = readFileSync(file, 'utf8')
    for (const [, text] of source.matchAll(new RegExp(`(?<![\\w.])t\\(\\s*(${french})`, 'g'))) {
      texts.add(unquote(text!))
    }
    const counted = new RegExp(`(?:countLabel|plural)\\([^'"]+,\\s*(${french}),\\s*(${french})`, 'g')
    for (const [, one, many] of source.matchAll(counted)) {
      texts.add(unquote(one!)).add(unquote(many!))
    }
  }
  return texts
}

afterEach(() => {
  setClientLocale('fr')
})

describe('traductions anglaises', () => {
  it('chaque texte du code est traduit', () => {
    const texts = usedTexts()
    expect(texts.size).toBeGreaterThan(500)
    expect([...texts].filter((text) => !(text in english.texts))).toEqual([])
  })

  it('chaque libelle constant est traduit', () => {
    const labels = [
      STATUS_LABELS,
      THEME_LABELS,
      COUNTRY_LABELS,
      PUBLICATION_STATUS_LABELS,
      RELEASE_FREQUENCY_LABELS,
      RELEASE_DAY_LABELS,
      TITLE_LANGUAGE_LABELS,
      LINK_LANGUAGE_LABELS,
      TAG_COLOR_LABELS,
      [ADMIN_ONLY_MESSAGE, OFFLINE_WRITE_MESSAGE],
    ].flatMap((group) => Object.values(group))
    expect(labels.filter((label) => !(label in english.texts))).toEqual([])
  })

  it('chaque genre du catalogue est traduit', () => {
    const seeder = readFileSync('../backend/database/seeders/genre_seeder.ts', 'utf8')
    const lists = seeder.slice(seeder.indexOf('GENRES'), seeder.indexOf('genreSlug'))
    const genres = [...lists.matchAll(/'([A-ZÀ-Ý][^'\n]*)'|"([^"\n]+)"/g)].map((m) => m[1] ?? m[2]!)
    expect(genres.length).toBeGreaterThan(60)
    expect(genres.filter((genre) => !(genre in english.texts))).toEqual([])
  })

  it('chaque message de validation du backend est traduit', () => {
    setDictionary(english)
    setClientLocale('en')
    const messages = Object.values(FRENCH_MESSAGES).map((message) =>
      message.replace(/\{\{ \w+ \}\}/g, '12')
    )
    expect(messages.filter((message) => translateMessage(message) === message)).toEqual([])
  })

  it('les memes parties variables des deux cotes', () => {
    const holes = (text: string) => [...text.matchAll(/\{\d\}/g)].map(String).sort().join()
    const all = Object.entries({ ...english.texts, ...english.messages })
    expect(all.filter(([fr, en]) => holes(fr) !== holes(en)).map(([fr]) => fr)).toEqual([])
  })
})

describe('t et ses formats', () => {
  it('francais : le texte tel quel ; anglais : traduit et rempli', () => {
    setDictionary(english)
    expect(t('Modifier {0}', ['Solo {1}'])).toBe('Modifier Solo {1}')
    expect(countLabel(0, 'chapitre', 'chapitres')).toBe('0 chapitre')
    setClientLocale('en')
    expect(t('Modifier {0}', ['Solo {1}'])).toBe('Edit Solo {1}')
    expect(countLabel(0, 'chapitre', 'chapitres')).toBe('0 chapters')
    expect(countLabel(1, 'chapitre', 'chapitres')).toBe('1 chapter')
    expect(releaseScheduleLabel({ releaseDay: 0, releaseFrequency: 'weekly' })).toBe(
      'Weekly, on Monday'
    )
    expect(partialDateLabel('2020-05-12')).toBe('12 May 2020')
    expect(translateMessage('Trop de tentatives. Réessaie dans 14 minutes.')).toBe(
      'Too many attempts. Try again in 14 minutes.'
    )
  })
})

describe('resolveLocale', () => {
  it.each([
    ['en', 'fr-FR', 'en'],
    ['de', 'fr-FR', 'fr'],
    [undefined, 'fr-FR,fr;q=0.9,en;q=0.8', 'fr'],
    [undefined, 'en-US,en;q=0.9,fr;q=0.5', 'en'],
    [undefined, 'de-DE,de;q=0.9', 'en'],
    [undefined, 'de, en;q=0.2, fr;q=0.7', 'fr'],
    [undefined, 'fr;q=0', 'en'],
    [undefined, undefined, 'fr'],
  ])('cookie %s, navigateur %s : %s', (cookie, header, expected) => {
    expect(resolveLocale(cookie, header)).toBe(expected)
  })
})
