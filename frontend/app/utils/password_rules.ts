/*
| Regles d'un nouveau mot de passe, sans dependance.
|
| Copie identique dans backend/app/services/password_rules.ts (controle) et
| frontend/app/utils/password_rules.ts (suivi pendant la saisie). Un test de
| chaque cote echoue si les deux fichiers different. Seule la liste des mots de
| passe courants reste au backend : elle n'est verifiee qu'a l'envoi.
*/
export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MAX_LENGTH = 128
export const PASSWORD_MIN_DISTINCT = 5

/** Mots trop faciles a deviner sur ce site. */
const SITE_WORDS = ['lefildeschapitres', 'filchapitres', 'webtoon', 'motdepasse', 'password']
/** Lettres et chiffres qui doivent rester une fois les mots devinables retires. */
const MIN_REMAINING = 8

const simplify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '')

export function hasEnoughDistinctCharacters(password: string): boolean {
  return new Set(password.toLowerCase()).size >= PASSWORD_MIN_DISTINCT
}

/** Vrai si le mot de passe tient surtout au pseudo, a l'e-mail ou au nom du site. */
export function isBuiltOnKnownWords(password: string, username?: string, email?: string): boolean {
  const simple = simplify(password)
  const personal = [username, email?.split('@')[0]]
    .map((word) => simplify(word ?? ''))
    .filter((word) => word.length >= 4)
  const remaining = [...SITE_WORDS, ...personal].reduce(
    (text, word) => text.replaceAll(word, ''),
    simple
  )
  return remaining !== simple && remaining.length < MIN_REMAINING
}
