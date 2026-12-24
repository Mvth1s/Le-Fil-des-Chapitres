import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { createPasswordReset, PASSWORD_RESET_TTL } from '#services/auth_tokens'
import { findUserByIdentifier } from '#services/credentials'
import { buildLink } from '#services/auth_links'

/**
 * node ace user:reset-password <e-mail ou pseudo> [--base-url=<url>] [--json]
 *
 * Cree un lien de reinitialisation du mot de passe a usage unique, valable
 * 1 heure, et l'affiche : /reinitialisation?token=... (roadmap etape 24).
 * Reserve a l'administrateur (acces SSH en production) ; pas d'envoi
 * d'e-mail en 1.0.0.
 *
 * Accepte un pseudo : le compte cree avant l'etape 24 n'a pas d'e-mail.
 * C'est aussi le moyen de definir le mot de passe de ce compte. Aucun mot
 * de passe ne passe par la ligne de commande ni par un fichier : il est
 * saisi dans la page du lien. Le jeton n'est affiche qu'ici.
 */
export default class UserResetPassword extends BaseCommand {
  static commandName = 'user:reset-password'
  static description = 'Create a single-use password reset link for an account'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'E-mail address or username of the account' })
  declare identifier: string

  @flags.string({ description: 'Frontend URL to prefix the link with (e.g. https://example.com)' })
  declare baseUrl?: string

  @flags.boolean({ description: 'Print the result as JSON' })
  declare json?: boolean

  async run() {
    const user = await findUserByIdentifier(this.identifier)
    if (!user) {
      this.logger.error('No account matches this e-mail address or username')
      this.exitCode = 1
      return
    }

    const { token, reset } = await createPasswordReset(user)
    const link = buildLink(this.baseUrl, '/reinitialisation', token)
    const expiresAt = reset.expiresAt.toISO()

    if (this.json) {
      this.logger.log(JSON.stringify({ token, ...link, expiresAt }))
      return
    }
    this.logger.success(
      `Reset link created for ${user.username}, valid ${PASSWORD_RESET_TTL.hours} hour`
    )
    this.logger.log(link.url ?? link.path)
    if (!link.url) this.logger.info('Prefix this path with the frontend URL (or use --base-url)')
  }
}
