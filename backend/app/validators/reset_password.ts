import vine from '@vinejs/vine'
import { accountMessages, newPasswordSchema, tokenSchema } from '#validators/account_rules'

/**
 * POST /api/auth/reset-password : jeton du lien de reinitialisation et
 * nouveau mot de passe. La validite du jeton est verifiee par le
 * controller, dans la transaction qui le consomme.
 */
export const resetPasswordValidator = vine.compile(
  vine.object({
    token: tokenSchema(),
    password: newPasswordSchema(),
  })
)
resetPasswordValidator.messagesProvider = accountMessages
