import { tryUseNuxtApp } from '#app'

/*
| Site en francais et en anglais. Le texte francais, ecrit dans le code, sert
| de cle : t('Ma liste') l'affiche tel quel en francais et cherche sa
| traduction dans locales/en.ts en anglais. Une cle sans traduction
| s'affiche en francais ; tests/utils/i18n.spec.ts l'interdit.
|
| - Appeler t() a l'affichage (setup, computed, modele, gestionnaire), jamais
|   au chargement d'un module : la langue n'est pas encore connue.
| - Langue choisie au rendu serveur (plugins/locale.ts), fixe ensuite :
|   changer de drapeau recharge la page.
*/
export const LOCALES = ['fr', 'en'] as const
export type Locale = (typeof LOCALES)[number]
export const LOCALE_COOKIE = 'lfdc_langue'

type Value = string | number | null | undefined

export interface Dictionary {
  texts: Record<string, string>
  // Messages du backend, avec {0}, {1} pour les parties variables.
  messages: Record<string, string>
}

// Traductions immuables : les partager entre requetes est sans risque. La
// langue, elle, vit dans l'instance Nuxt (une par requete cote serveur).
let dictionary: Dictionary | null = null
let clientLocale: Locale = 'fr'

export function setDictionary(value: Dictionary) {
  dictionary = value
}

export function setClientLocale(locale: Locale) {
  clientLocale = locale
}

export function currentLocale(): Locale {
  if (import.meta.client) return clientLocale
  return (tryUseNuxtApp() as { $locale?: Locale } | null)?.$locale ?? 'fr'
}

/** Langue des dates et des nombres. en-GB : jour avant le mois, comme en francais. */
export function dateLocale(): string {
  return currentLocale() === 'en' ? 'en-GB' : 'fr-FR'
}

/** "0 chapitre" en francais, "0 chapters" en anglais. */
export function isPlural(count: number): boolean {
  return currentLocale() === 'en' ? count !== 1 : count > 1
}

function fill(text: string, values: Value[]): string {
  return values.length === 0
    ? text
    : text.replace(/\{(\d+)\}/g, (_, index: string) => String(values[Number(index)] ?? ''))
}

export function t(text: string, values: Value[] = []): string {
  const translated = currentLocale() === 'en' ? dictionary?.texts[text] : undefined
  return fill(translated ?? text, values)
}

/** Message envoye en francais par le backend, parties variables comprises. */
export function translateMessage(message: string): string {
  if (currentLocale() === 'fr' || !dictionary) return message
  const exact = dictionary.messages[message] ?? dictionary.texts[message]
  if (exact) return exact
  for (const [pattern, translated] of Object.entries(dictionary.messages)) {
    if (!pattern.includes('{0}')) continue
    const source = pattern
      .split(/\{\d+\}/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('(.+?)')
    const match = new RegExp(`^${source}$`).exec(message)
    if (match) return fill(translated, match.slice(1))
  }
  return message
}

/**
 * Langue d'un visiteur : son choix (cookie), sinon celle du navigateur.
 * Francais si c'est sa premiere langue preferee parmi les deux, anglais pour
 * les autres. Sans en-tete (robot, script), francais.
 */
export function resolveLocale(chosen: unknown, acceptLanguage: string | undefined): Locale {
  if ((LOCALES as readonly unknown[]).includes(chosen)) return chosen as Locale
  if (!acceptLanguage || acceptLanguage.trim() === '*') return 'fr'
  const preferred = acceptLanguage
    .split(',')
    .map((item) => {
      const [tag = '', ...params] = item.trim().toLowerCase().split(';')
      const quality = params.find((param) => param.trim().startsWith('q='))
      return { language: tag.split('-')[0], quality: quality ? Number(quality.trim().slice(2)) : 1 }
    })
    .filter(({ language, quality }) => quality > 0 && (language === 'fr' || language === 'en'))
    .sort((a, b) => b.quality - a.quality)
  return preferred[0]?.language === 'fr' ? 'fr' : 'en'
}
