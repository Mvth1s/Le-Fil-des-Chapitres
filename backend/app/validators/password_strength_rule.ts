import vine from '@vinejs/vine'
import type { FieldContext } from '@vinejs/vine/types'
import { COMMON_PASSWORDS } from '#services/common_passwords'

/** Mots trop faciles a deviner sur ce site. */
const SITE_WORDS = ['lefildeschapitres', 'filchapitres', 'webtoon', 'motdepasse', 'password']
const MIN_DISTINCT_CHARACTERS = 5
/** Lettres et chiffres qui doivent rester une fois les mots devinables retires. */
const MIN_REMAINING = 8

const simplify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '')

/**
 * Vrai si un mot de passe assez long reste facile a deviner : deja vu dans
 * une fuite, presque toujours le meme caractere, ou construit autour du
 * pseudo, de l'e-mail ou du nom du site.
 */
export function isGuessablePassword(password: string, personalWords: string[] = []) {
  if (COMMON_PASSWORDS.has(password.toLowerCase())) return true
  if (new Set(password.toLowerCase()).size < MIN_DISTINCT_CHARACTERS) return true
  const simple = simplify(password)
  const words = [...SITE_WORDS, ...personalWords.map(simplify).filter((word) => word.length >= 4)]
  const remaining = words.reduce((text, word) => text.replaceAll(word, ''), simple)
  return remaining !== simple && remaining.length < MIN_REMAINING
}

/**
 * Le pseudo et l'e-mail viennent du meme formulaire (inscription) ou du
 * "meta" du validator (changement de mot de passe).
 */
export const notGuessable = vine.createRule((value, _options, field: FieldContext) => {
  if (typeof value !== 'string') return
  const { username, email } = { ...field.parent, ...field.meta } as Record<string, unknown>
  const personal = [username, typeof email === 'string' ? email.split('@')[0] : null].filter(
    (word): word is string => typeof word === 'string'
  )
  if (isGuessablePassword(value, personal)) {
    field.report('The {{ field }} is too easy to guess', 'notGuessable', field)
  }
})
