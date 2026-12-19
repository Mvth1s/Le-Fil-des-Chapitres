import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GENRE_TONE_COLORS, type GenreTone } from '~/utils/genre-colors'
import { TAG_COLORS } from '~/types/tag'
import { tagColorVars } from '~/utils/tags'
import { THEME_COLORS, type ResolvedTheme } from '~/utils/theme'

// Les valeurs sont lues dans main.css pour que le test suive le CSS reel
// (et detecte une derive entre les tokens CSS et les constantes TS).
// import.meta.url n'est pas un chemin file:// dans l'environnement nuxt :
// vitest est lance depuis frontend/, racine du projet.
const css = readFileSync(resolve(process.cwd(), 'app/assets/css/main.css'), 'utf8')

// Declarations "--nom: valeur;" du premier bloc qui suit le selecteur.
function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start === -1) throw new Error(`bloc ${selector} absent de main.css`)
  const body = css.slice(start, css.indexOf('\n}', start))
  const tokens: Record<string, string> = {}
  for (const match of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) tokens[match[1]!] = match[2]!.trim()
  return tokens
}

const light = block(':root')
// Le theme sombre ne redefinit que les couleurs : le reste herite du clair.
const dark = { ...light, ...block(":root[data-theme='dark']") }
const THEMES: Record<ResolvedTheme, Record<string, string>> = { light, dark }

// Valeur d'un token dans un theme, var() resolu.
function token(theme: ResolvedTheme, name: string): string {
  const value = THEMES[theme][name]
  if (value === undefined) throw new Error(`token --${name} absent (${theme})`)
  const ref = value.match(/^var\(--([\w-]+)\)$/)
  return ref ? token(theme, ref[1]!) : value
}

// Luminance relative et ratio de contraste, formules WCAG 2.x.
function luminance(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`couleur non hexadecimale : ${hex}`)
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

// Seuils WCAG 2.x AA : texte courant, grand texte et composants d'interface.
const TEXT = 4.5
const NON_TEXT = 3

// Nom de token tire d'un "var(--x)" (constantes TS des composants).
function varName(value: string): string {
  const match = value.match(/^var\(--([\w-]+)\)$/)
  if (!match) throw new Error(`pas un token CSS : ${value}`)
  return match[1]!
}

interface Pair {
  fg: string
  bg: string
  min: number
  usage: string
}

const SURFACES = ['color-bg', 'color-surface', 'color-bg-sunken']

// Paires texte / fond et composant / fond declarees par l'interface. Les
// tokens hors liste sont decoratifs (lignes, teintes de pastilles).
const PAIRS: Pair[] = [
  ...SURFACES.flatMap((bg) => [
    { fg: 'color-text', bg, min: TEXT, usage: 'texte principal' },
    { fg: 'color-text-soft', bg, min: TEXT, usage: 'texte secondaire' },
    { fg: 'color-focus', bg, min: NON_TEXT, usage: 'contour de focus' },
    { fg: 'color-field-border', bg, min: NON_TEXT, usage: 'bordure des champs' },
    { fg: 'color-text-muted', bg, min: NON_TEXT, usage: 'icone de recherche, pastille "a lire"' },
  ]),
  // Teintes (dont --color-accent-tint) : tags personnels, encarts, puces
  // cochees, texte principal et secondaire, contour de focus.
  ...TAG_COLORS.flatMap((color) => [
    { fg: 'color-text', bg: `color-${color}-tint`, min: TEXT, usage: `tag personnel ${color}, encarts teintes` },
    { fg: 'color-text-soft', bg: `color-${color}-tint`, min: TEXT, usage: `texte secondaire sur teinte ${color}` },
    { fg: 'color-focus', bg: `color-${color}-tint`, min: NON_TEXT, usage: `focus sur teinte ${color}` },
  ]),
  // Pas de paire focus / --color-accent plein : le contour est decale de
  // 2px (outline-offset), il se dessine sur le fond autour, jamais sur l'or.
  // Rang des mieux notes (statistiques), en texte dore sur les cartes.
  { fg: 'color-focus', bg: 'color-surface', min: TEXT, usage: 'rang des mieux notes' },
  { fg: 'color-focus', bg: 'color-bg', min: TEXT, usage: 'texte dore' },
  { fg: 'color-on-accent', bg: 'color-accent', min: TEXT, usage: 'bouton +1, filtre actif, theme coche' },
  // Bouton principal aussi utilise en 14px (page "Mes donnees") : seuil texte.
  { fg: 'color-on-primary', bg: 'color-primary', min: TEXT, usage: 'bouton principal' },
  { fg: 'color-on-beige', bg: 'color-beige', min: TEXT, usage: 'bouton secondaire' },
  // Contour des cases lues du calendrier d'activite, sur la carte.
  { fg: 'color-primary-shade', bg: 'color-surface', min: NON_TEXT, usage: 'calendrier d\'activite' },
  // Les barres des statistiques et la pastille de statut ne sont pas dans
  // la liste : chaque barre est doublee de sa valeur en texte, la pastille
  // de son libelle (WCAG 1.4.11 ne s'applique pas a un element redondant).
]

describe('contrast helper', () => {
  it('matches the reference values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })
})

describe.each(['light', 'dark'] as const)('design tokens contrast, %s theme (WCAG AA)', (theme) => {
  it.each(PAIRS.map((p) => [`--${p.fg} on --${p.bg} (${p.usage})`, p] as const))(
    '%s',
    (_label, pair) => {
      expect(contrast(token(theme, pair.fg), token(theme, pair.bg))).toBeGreaterThanOrEqual(pair.min)
    }
  )

  it.each(Object.keys(GENRE_TONE_COLORS) as GenreTone[])('%s genre tag text reaches 4.5:1', (tone) => {
    const { fg, bg } = GENRE_TONE_COLORS[tone]
    expect(contrast(token(theme, varName(fg)), token(theme, varName(bg)))).toBeGreaterThanOrEqual(TEXT)
  })

  it('theme-color meta equals --color-bg', () => {
    expect(THEME_COLORS[theme]).toBe(token(theme, 'color-bg').toLowerCase())
  })
})

// Valeurs historiques du theme clair, documentees dans la charte.
describe('light theme reference values', () => {
  it('--color-on-accent on --color-accent reaches 5.03:1', () => {
    expect(contrast(token('light', 'color-on-accent'), token('light', 'color-accent'))).toBeCloseTo(5.03, 2)
  })

  it('--color-field-border reaches 3:1 on white', () => {
    expect(contrast(token('light', 'color-field-border'), '#ffffff')).toBeGreaterThanOrEqual(NON_TEXT)
  })
})

describe('dark theme palette', () => {
  // Toute couleur redefinie en sombre doit exister en clair (memes noms).
  it('only redefines existing tokens', () => {
    for (const name of Object.keys(block(":root[data-theme='dark']"))) {
      expect(light[name], `--${name}`).toBeDefined()
    }
  })

  // Fonds chauds : rouge >= vert >= bleu (brun / olive), jamais le noir pur.
  it.each(SURFACES)('--%s is a warm dark color', (name) => {
    const hex = token('dark', name)
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    expect(r!).toBeGreaterThanOrEqual(g!)
    expect(g!).toBeGreaterThanOrEqual(b!)
    expect(hex).not.toBe('#000000')
    expect(luminance(hex)).toBeLessThan(0.05)
  })
})

describe('GENRE_TONE_COLORS', () => {
  const expectedBg: Record<GenreTone, string> = {
    sage: 'color-primary-tint',
    blue: 'color-blue-tint',
    rose: 'color-rose-tint',
    beige: 'color-beige-tint',
    neutral: 'color-bg-sunken',
  }

  it.each(Object.keys(expectedBg) as GenreTone[])('%s background is its tint token', (tone) => {
    expect(varName(GENRE_TONE_COLORS[tone].bg)).toBe(expectedBg[tone])
  })
})

// Pastilles des tags personnels (etape 18) : nom en --color-text sur la
// teinte claire de la couleur choisie (contraste dans PAIRS).
describe('tag pills', () => {
  it.each([...TAG_COLORS])('%s uses palette tokens only', (color) => {
    expect(tagColorVars(color)).toEqual({
      dot: `var(--color-${color})`,
      bg: `var(--color-${color}-tint)`,
    })
    expect(() => token('light', `color-${color}`)).not.toThrow()
    expect(() => token('dark', `color-${color}`)).not.toThrow()
  })
})

describe('minimum font size', () => {
  it.each(['fs-tag', 'fs-small'])('--%s is at least 14px', (name) => {
    const value = token('light', name)
    expect(value).toMatch(/^\d+(\.\d+)?px$/)
    expect(parseFloat(value)).toBeGreaterThanOrEqual(14)
  })
})
