import { createHash, randomBytes } from 'node:crypto'
import { DateTime } from 'luxon'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Invitation from '#models/invitation'
import PasswordReset from '#models/password_reset'
import type User from '#models/user'

/*
| Jetons a usage unique de l'authentification (roadmap etape 24) :
| invitations a l'inscription et liens de reinitialisation du mot de passe.
|
| - Jeton : 32 octets aleatoires (crypto.randomBytes) en base64url, soit
|   43 caracteres sans caractere a echapper dans une URL.
| - En base : uniquement son SHA-256 hexadecimal. Un hash rapide suffit ici
|   (pas besoin de scrypt) : le jeton a 256 bits d'entropie, il ne se devine
|   pas par force brute, contrairement a un mot de passe.
| - Utilisable : ni expire, ni deja utilise. Deux lectures :
|   1. sans transaction, avant tout travail couteux (hachage scrypt du mot
|      de passe) : un jeton invalide est refuse sans consommer de CPU ;
|   2. dans la transaction de l'appelant avec un verrou de ligne (FOR
|      UPDATE) : deux requetes simultanees avec le meme jeton ne peuvent pas
|      le consommer toutes les deux.
*/
export const INVITATION_TTL = { days: 7 }
export const PASSWORD_RESET_TTL = { hours: 1 }
export const TOKEN_MAX_LENGTH = 128

export function generateToken() {
  const token = randomBytes(32).toString('base64url')
  return { token, tokenHash: hashToken(token) }
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export async function createInvitation(email: string | null) {
  const { token, tokenHash } = generateToken()
  const invitation = await Invitation.create({
    tokenHash,
    email,
    expiresAt: DateTime.now().plus(INVITATION_TTL),
    usedAt: null,
  })
  return { token, invitation }
}

export async function createPasswordReset(user: User) {
  const { token, tokenHash } = generateToken()
  const reset = await PasswordReset.create({
    tokenHash,
    userId: user.id,
    expiresAt: DateTime.now().plus(PASSWORD_RESET_TTL),
    usedAt: null,
  })
  return { token, reset }
}

/** Sans trx : simple lecture. Avec trx : ligne verrouillee jusqu'a la fin. */
export function findUsableInvitation(token: string, trx?: TransactionClientContract) {
  const query = Invitation.query(trx ? { client: trx } : {})
    .where('tokenHash', hashToken(token))
    .whereNull('usedAt')
    .where('expiresAt', '>', new Date())
  return (trx ? query.forUpdate() : query).first()
}

/** Sans trx : simple lecture. Avec trx : ligne verrouillee jusqu'a la fin. */
export function findUsablePasswordReset(token: string, trx?: TransactionClientContract) {
  const query = PasswordReset.query(trx ? { client: trx } : {})
    .where('tokenHash', hashToken(token))
    .whereNull('usedAt')
    .where('expiresAt', '>', new Date())
  return (trx ? query.forUpdate() : query).first()
}

/** Invitation utilisable par cette adresse (une invitation nominative n'accepte que la sienne). */
export function invitationAccepts(invitation: Invitation | null, email: string) {
  return !!invitation && (!invitation.email || invitation.email.toLowerCase() === email)
}
