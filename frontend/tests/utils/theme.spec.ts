import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  THEME_CHOICES,
  THEME_COLORS,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
  applyTheme,
  parseThemeChoice,
  readStoredThemeChoice,
  resolveTheme,
  storeThemeChoice,
  type ThemeChoice,
} from '~/utils/theme'

// matchMedia factice : "prefers-color-scheme: dark" vaut `dark`.
function stubColorScheme(dark: boolean) {
  const matchMedia = vi.fn((query: string) => {
    return { matches: dark && query.includes('dark') }
  })
  vi.stubGlobal('matchMedia', matchMedia)
  Object.defineProperty(window, 'matchMedia', { value: matchMedia, configurable: true, writable: true })
}

// localStorage qui leve une exception a chaque acces (navigation privee,
// stockage desactive). Remplace sur window et sur globalThis : le script
// inline lit la variable globale, le module TS passe par window.
function stubThrowingStorage() {
  const fail = () => {
    throw new Error('SecurityError')
  }
  const storage = { getItem: fail, setItem: fail, removeItem: fail, clear: fail }
  vi.stubGlobal('localStorage', storage)
  Object.defineProperty(window, 'localStorage', { value: storage, configurable: true, writable: true })
}

const realStorage = window.localStorage

function resetDom() {
  document.documentElement.removeAttribute('data-theme')
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.remove()
  })
}

function themeColorMeta() {
  return document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
}

beforeEach(() => {
  resetDom()
  window.localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Object.defineProperty(window, 'localStorage', { value: realStorage, configurable: true, writable: true })
})

describe('parseThemeChoice', () => {
  it.each(THEME_CHOICES)('keeps %s', (choice) => {
    expect(parseThemeChoice(choice)).toBe(choice)
  })

  it.each([null, '', 'auto', 'DARK', 42])('falls back to light for %s', (value) => {
    expect(parseThemeChoice(value)).toBe('light')
  })
})

describe('resolveTheme', () => {
  it('follows an explicit choice whatever the system says', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('follows prefers-color-scheme in system mode', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
})

describe('theme storage', () => {
  it('stores then reads the choice', () => {
    storeThemeChoice('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(readStoredThemeChoice()).toBe('dark')
  })

  it('defaults to light when nothing is stored', () => {
    expect(readStoredThemeChoice()).toBe('light')
  })

  it('survives a storage that throws (private browsing, disabled storage)', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    stubThrowingStorage()
    expect(() => {
      storeThemeChoice('dark')
    }).not.toThrow()
    expect(readStoredThemeChoice()).toBe('light')
  })
})

describe('applyTheme', () => {
  it('sets data-theme and a single theme-color meta', () => {
    applyTheme('dark')
    applyTheme('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(themeColorMeta()).toHaveLength(1)
    expect(themeColorMeta()[0]!.content).toBe(THEME_COLORS.dark)

    applyTheme('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(themeColorMeta()[0]!.content).toBe(THEME_COLORS.light)
  })
})

// Le script inline du head reprend la logique TS en ES5 : on verifie qu'il
// donne le meme resultat que resolveTheme pour chaque cas.
describe('THEME_INIT_SCRIPT', () => {
  function runScript() {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const script = new Function(THEME_INIT_SCRIPT) as () => void
    script()
  }

  const cases: [string | null, boolean][] = []
  for (const stored of [...THEME_CHOICES, null, 'garbage'])
    for (const dark of [false, true]) cases.push([stored, dark])

  it.each(cases)('stored %s, system dark %s', (stored, dark) => {
    stubColorScheme(dark)
    if (stored !== null) window.localStorage.setItem(THEME_STORAGE_KEY, stored)
    runScript()
    const expected = resolveTheme(parseThemeChoice(stored), dark)
    expect(document.documentElement.getAttribute('data-theme')).toBe(expected)
    expect(themeColorMeta()[0]!.content).toBe(THEME_COLORS[expected])
  })

  it('falls back to light when localStorage throws', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    stubColorScheme(true)
    stubThrowingStorage()
    expect(runScript).not.toThrow()
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('is plain ES5 without any line break or HTML-breaking sequence', () => {
    expect(THEME_INIT_SCRIPT).not.toMatch(/=>|\blet\b|\bconst\b|`|\n|<\//)
  })

  it('stores nothing (read only)', () => {
    stubColorScheme(false)
    runScript()
    expect(window.localStorage.length).toBe(0)
  })
})

// Typage : les libelles couvrent tous les choix.
it('exposes the three choices in display order', () => {
  expect(THEME_CHOICES).toEqual<ThemeChoice[]>(['light', 'dark', 'system'])
})
