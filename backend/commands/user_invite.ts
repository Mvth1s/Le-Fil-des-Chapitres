import vine from '@vinejs/vine'
import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { createInvitation, INVITATION_TTL } from '#services/auth_tokens'
import { EMAIL_MAX_LENGTH } from '#validators/account_rules'
import { buildLink } from '#services/auth_links'

/**
 * node ace user:invite [--email=<adresse>] [--base-url=<url du frontend>] [--json]
 *
 * Cree une invitation a usage unique, valable 7 jours, et affiche le lien
 * d'inscription /inscription?token=... (roadmap etape 24). Pas d'envoi
 * d'e-mail en 1.0.0 : l'administrateur transmet le lien lui-meme.
 *
 * Le jeton n'est affiche qu'ici, une seule fois : seul son hash SHA-256 est
 * enregistre. --email restreint l'invitation a cette adresse. --json ecrit
 * { "token", "path", "url", "expiresAt" } sur la sortie standard (tests E2E).
 */
export default class UserInvite extends BaseCommand {
  static commandName = 'user:invite'
  static description = 'Create a single-use sign-up invitation and print its link'
  static options: CommandOptions = { startApp: true }

  @flags.string({ description: 'Restrict the invitation to this e-mail address' })
  declare email?: string

  @flags.string({ description: 'Frontend URL to prefix the link with (e.g. https://example.com)' })
  declare baseUrl?: string

  @flags.boolean({ description: 'Print the result as JSON' })
  declare json?: boolean

  async run() {
    let email: string | null = null
    if (this.email !== undefined) {
      const [error, value] = await vine.tryValidate({
        schema: vine.string().trim().maxLength(EMAIL_MAX_LENGTH).email().toLowerCase(),
        data: this.email,
      })
      if (error) {
        this.logger.error('Invalid --email value')
        this.exitCode = 1
        return
      }
      email = value
    }

    const { token, invitation } = await createInvitation(email)
    const link = buildLink(this.baseUrl, '/inscription', token)
    const expiresAt = invitation.expiresAt.toISO()

    if (this.json) {
      this.logger.log(JSON.stringify({ token, ...link, expiresAt }))
      return
    }
    this.logger.success(
      `Invitation created, valid ${INVITATION_TTL.days} days${email ? ` for ${email}` : ''}`
    )
    this.logger.log(link.url ?? link.path)
    if (!link.url) this.logger.info('Prefix this path with the frontend URL (or use --base-url)')
  }
}
