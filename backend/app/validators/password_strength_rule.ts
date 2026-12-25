import vine from '@vinejs/vine'
import type { FieldContext } from '@vinejs/vine/types'
import { COMMON_PASSWORDS } from '#services/common_passwords'
import { hasEnoughDistinctCharacters, isBuiltOnKnownWords } from '#services/password_rules'

/**
 * Vrai si un mot de passe assez long reste facile a deviner : deja vu dans
 * une fuite, presque toujours le meme caractere, ou construit autour du
 * pseudo, de l'e-mail ou du nom du site.
 */
export function isGuessablePassword(password: string, username?: string, email?: string) {
  return (
    COMMON_PASSWORDS.has(password.toLowerCase()) ||
    !hasEnoughDistinctCharacters(password) ||
    isBuiltOnKnownWords(password, username, email)
  )
}

/**
 * Le pseudo et l'e-mail viennent du meme formulaire (inscription) ou du
 * "meta" du validator (changement de mot de passe).
 */
export const notGuessable = vine.createRule((value, _options, field: FieldContext) => {
  if (typeof value !== 'string') return
  const { username, email } = { ...field.parent, ...field.meta } as Record<string, unknown>
  const text = (word: unknown) => (typeof word === 'string' ? word : undefined)
  if (isGuessablePassword(value, text(username), text(email))) {
    field.report('The {{ field }} is too easy to guess', 'notGuessable', field)
  }
})
