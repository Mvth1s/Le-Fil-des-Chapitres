/*
 * Theme clair / sombre (roadmap etape 22).
 *
 * Le choix de l'utilisateur ("Clair", "Sombre" ou "Systeme") est memorise
 * dans localStorage. Le theme applique ("light" ou "dark") est pose sur
 * <html data-theme="..."> : main.css redefinit les tokens sous
 * :root[data-theme='dark'].
 *
 * Ce fichier est aussi importe par nuxt.config.ts (script inline du head) :
 * aucun auto-import Nuxt, aucun acces au DOM au chargement du module.
 */
export const THEME_CHOICES = ['light', 'dark', 'system'] as const
export type ThemeChoice = (typeof THEME_CHOICES)[number]
export type ResolvedTheme = 'light' | 'dark'

// Decision validee : le theme clair reste celui par defaut (charte).
export const DEFAULT_THEME_CHOICE: ThemeChoice = 'light'
export const THEME_STORAGE_KEY = 'lfdc-theme'
export const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)'

// Couleur de la meta theme-color (barre d'adresse mobile) : --color-bg de
// chaque theme (egalite verifiee dans tests/utils/design-tokens.spec.ts).
export const THEME_COLORS: Record<ResolvedTheme, string> = {
  light: '#faf8f4',
  dark: '#1e1b15',
}

export const THEME_LABELS: Record<ThemeChoice, string> = {
  light: 'Clair',
  dark: 'Sombre',
  system: 'Système',
}

export function parseThemeChoice(value: unknown): ThemeChoice {
  return (THEME_CHOICES as readonly unknown[]).includes(value)
    ? (value as ThemeChoice)
    : DEFAULT_THEME_CHOICE
}

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): ResolvedTheme {
  if (choice === 'system') return prefersDark ? 'dark' : 'light'
  return choice
}

// localStorage peut lever une exception (navigation privee de certains
// navigateurs, stockage desactive, quota) : on retombe alors sur le defaut,
// et un choix non memorise reste applique pour la session en cours.
export function readStoredThemeChoice(): ThemeChoice {
  try {
    return parseThemeChoice(window.localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return DEFAULT_THEME_CHOICE
  }
}

export function storeThemeChoice(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, choice)
  } catch {
    // Choix non memorise : sans consequence pour la page courante.
  }
}

export function prefersDarkScheme(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_MEDIA_QUERY).matches
}

// Pose l'attribut et la meta theme-color (creee par le script inline, ou
// ici si elle manque). color-scheme suit l'attribut, en CSS.
export function applyTheme(theme: ResolvedTheme): void {
  const root = document.documentElement
  root.setAttribute('data-theme', theme)
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  meta.content = THEME_COLORS[theme]
}

/*
 * Script inline execute dans le <head>, avant le premier rendu du <body> :
 * il pose data-theme et la meta theme-color des le HTML initial, donc pas de
 * flash de theme clair au rechargement en mode sombre. ES5, sans dependance,
 * meme logique que parseThemeChoice / resolveTheme / applyTheme (parite
 * verifiee dans tests/utils/theme.spec.ts).
 * CSP : couvert par 'unsafe-inline' deja present dans script-src (voir
 * nuxt.config.ts, pas de hash : un hash desactiverait 'unsafe-inline').
 */
export const THEME_INIT_SCRIPT = [
  '(function(){',
  `var c='${DEFAULT_THEME_CHOICE}';`,
  `try{c=localStorage.getItem('${THEME_STORAGE_KEY}')||c}catch(e){}`,
  `if(c!=='light'&&c!=='dark'&&c!=='system')c='${DEFAULT_THEME_CHOICE}';`,
  `var d=c==='dark'||(c==='system'&&!!window.matchMedia&&matchMedia('${DARK_MEDIA_QUERY}').matches);`,
  "var t=d?'dark':'light';",
  "document.documentElement.setAttribute('data-theme',t);",
  "var m=document.createElement('meta');m.name='theme-color';",
  `m.content=d?'${THEME_COLORS.dark}':'${THEME_COLORS.light}';`,
  'document.head.appendChild(m)',
  '})()',
].join('')
