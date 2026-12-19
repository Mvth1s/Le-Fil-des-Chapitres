import vine from '@vinejs/vine'
import {
  accountMessages,
  emailSchema,
  newPasswordSchema,
  tokenSchema,
  usernameSchema,
} from '#validators/account_rules'

/**
 * POST /api/auth/register : jeton d'invitation, pseudo, e-mail et mot de
 * passe. La validite du jeton (connu, non expire, non utilise) est verifiee
 * par le controller, dans la transaction qui le consomme.
 */
export const registerValidator = vine.compile(
  vine.object({
    token: tokenSchema(),
    username: usernameSchema(),
    email: emailSchema(),
    password: newPasswordSchema(),
  })
)
registerValidator.messagesProvider = accountMessages
