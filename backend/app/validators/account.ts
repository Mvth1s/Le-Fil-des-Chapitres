import vine from '@vinejs/vine'
import { accountMessages, newPasswordSchema } from '#validators/account_rules'
import { PASSWORD_MAX_LENGTH } from '#services/password_rules'

/** Mot de passe actuel, redemande avant une action sensible. */
const currentPasswordSchema = () => vine.string().maxLength(PASSWORD_MAX_LENGTH)

/** PUT /api/user/password. meta : pseudo et e-mail, voir notGuessable. */
export const changePasswordValidator = vine.compile(
  vine.object({
    currentPassword: currentPasswordSchema(),
    password: newPasswordSchema(),
  })
)
changePasswordValidator.messagesProvider = accountMessages

/** DELETE /api/user/account. */
export const deleteAccountValidator = vine.compile(
  vine.object({ currentPassword: currentPasswordSchema() })
)
deleteAccountValidator.messagesProvider = accountMessages
