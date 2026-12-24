import vine from '@vinejs/vine'
import {
  accountMessages,
  emailSchema,
  newPasswordSchema,
  tokenSchema,
  usernameSchema,
} from '#validators/account_rules'

/**
 * POST /api/auth/register : pseudo, e-mail et mot de passe, avec un jeton
 * d'invitation (compte actif aussitot) ou sans (demande a valider, avec un
 * mot facultatif a l'administrateur). La validite du jeton (connu, non expire, non utilise) est verifiee
 * par le controller, dans la transaction qui le consomme.
 */
export const registerValidator = vine.compile(
  vine.object({
    token: tokenSchema().optional(),
    username: usernameSchema(),
    email: emailSchema(),
    password: newPasswordSchema(),
    note: vine.string().trim().maxLength(200).optional(),
    // Champ piege, invisible dans la page : seul un robot le remplit.
    website: vine.string().maxLength(500).optional(),
  })
)
registerValidator.messagesProvider = accountMessages
