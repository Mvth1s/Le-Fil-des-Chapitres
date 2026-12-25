import vine from '@vinejs/vine'
import { accountMessages, EMAIL_MAX_LENGTH } from '#validators/account_rules'
import { PASSWORD_MAX_LENGTH } from '#services/password_rules'

/**
 * POST /api/auth/login : pseudo ou e-mail, et mot de passe. Aucune regle de
 * format au-dela des longueurs : un identifiant mal forme est un echec de
 * connexion ordinaire ("Identifiants invalides"), pas une erreur de champ
 * qui renseignerait sur les comptes existants.
 */
export const loginValidator = vine.compile(
  vine.object({
    identifier: vine.string().trim().minLength(1).maxLength(EMAIL_MAX_LENGTH),
    password: vine.string().maxLength(PASSWORD_MAX_LENGTH),
  })
)
loginValidator.messagesProvider = accountMessages
