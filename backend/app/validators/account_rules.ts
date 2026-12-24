import vine, { SimpleMessagesProvider } from '@vinejs/vine'
import { FRENCH_MESSAGES } from '#validators/french_messages'
import { notGuessable } from '#validators/password_strength_rule'
import { TOKEN_MAX_LENGTH } from '#services/auth_tokens'

/*
| Regles communes des comptes (roadmap etape 24) : inscription, connexion,
| reinitialisation du mot de passe.
|
| - Pseudo : 3 a 30 caracteres, lettres sans accent, chiffres, ".", "_" et
|   "-". Jamais de "@" : a la connexion, un "@" designe un e-mail
|   (services/credentials.ts).
| - E-mail : format verifie par VineJS, 254 caracteres au plus, stocke en
|   minuscules.
| - Unicite (pseudo et e-mail, sans casse) : PAS de regle .unique() ici.
|   Le validator s'execute avant la verification de l'invitation : il
|   repondrait "pseudo deja pris" a n'importe qui, sans invitation, et
|   permettrait d'enumerer les comptes. L'unicite est tranchee par les index
|   users_lower_username_unique et users_lower_email_unique, une fois
|   l'invitation validee (AuthController#register, accountTakenErrors).
| - Mot de passe : 12 a 128 caracteres, ni courant ni devinable
|   (password_strength_rule.ts). Pas de regle sur les majuscules, chiffres
|   ou symboles. Pas de trim : un espace compte.
*/
export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 30
export const EMAIL_MAX_LENGTH = 254
export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MAX_LENGTH = 128

export function tokenSchema() {
  return vine.string().trim().minLength(1).maxLength(TOKEN_MAX_LENGTH)
}

export function usernameSchema() {
  return vine
    .string()
    .trim()
    .minLength(USERNAME_MIN_LENGTH)
    .maxLength(USERNAME_MAX_LENGTH)
    .regex(/^[A-Za-z0-9._-]+$/)
}

export function emailSchema() {
  return vine.string().trim().maxLength(EMAIL_MAX_LENGTH).email().toLowerCase()
}

export function newPasswordSchema() {
  return vine
    .string()
    .minLength(PASSWORD_MIN_LENGTH)
    .maxLength(PASSWORD_MAX_LENGTH)
    .use(notGuessable())
}

// Messages en francais, affiches tels quels sous le champ par le frontend.
export const accountMessages = new SimpleMessagesProvider({
  ...FRENCH_MESSAGES,
  'token.required': 'Ce lien est incomplet.',
  'token.minLength': 'Ce lien est incomplet.',
  'token.maxLength': 'Ce lien est invalide.',
  'username.required': 'Indique un pseudo.',
  'username.minLength': `Ton pseudo fait au moins ${USERNAME_MIN_LENGTH} caractères.`,
  'username.maxLength': `Ton pseudo ne dépasse pas ${USERNAME_MAX_LENGTH} caractères.`,
  'username.regex':
    'Ton pseudo ne contient que des lettres sans accent, des chiffres, des points, des tirets ou des tirets bas.',
  'email.required': 'Indique ton adresse e-mail.',
  'email.email': "Cette adresse e-mail n'est pas valide.",
  'email.maxLength': `Une adresse e-mail ne dépasse pas ${EMAIL_MAX_LENGTH} caractères.`,
  'password.required': 'Indique un mot de passe.',
  'password.minLength': `Ton mot de passe fait au moins ${PASSWORD_MIN_LENGTH} caractères.`,
  'password.maxLength': `Ton mot de passe ne dépasse pas ${PASSWORD_MAX_LENGTH} caractères.`,
  'password.notGuessable':
    'Ce mot de passe est trop facile à deviner. Essaie plutôt trois ou quatre mots sans rapport.',
  'currentPassword.required': 'Indique ton mot de passe actuel.',
  'identifier.required': 'Indique ton pseudo ou ton adresse e-mail.',
  'identifier.minLength': 'Indique ton pseudo ou ton adresse e-mail.',
  'identifier.maxLength': 'Identifiants invalides',
})
