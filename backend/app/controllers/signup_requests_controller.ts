import type { HttpContext } from '@adonisjs/core/http'
import { logAuthEvent } from '#services/auth_log'
import { pendingSignups } from '#services/signup_requests'

/** Demandes d'inscription (administrateur) : voir, accepter, refuser. */
export default class SignupRequestsController {
  /** GET /api/signup-requests : les plus anciennes d'abord. */
  async index({ response }: HttpContext) {
    const users = await pendingSignups().orderBy('pendingSince', 'asc')
    return response.ok(
      users.map((user) => ({
        id: user.id,
        username: user.username,
        email: user.email,
        note: user.signupNote,
        requestedAt: user.pendingSince,
      }))
    )
  }

  /** POST /api/signup-requests/:id/approve : la personne peut se connecter. */
  async approve(ctx: HttpContext) {
    const updated = await pendingSignups()
      .where('id', ctx.params.id)
      .update({ pending_since: null, signup_note: null, updated_at: new Date() })
    return this.#finish(ctx, Number([updated].flat()[0]) > 0, 'signup_approved')
  }

  /**
   * DELETE /api/signup-requests/:id : la demande est effacee. Ne touche
   * jamais un compte actif (pendingSignups).
   */
  async destroy(ctx: HttpContext) {
    const deleted = await pendingSignups().where('id', ctx.params.id).delete()
    return this.#finish(ctx, Number([deleted].flat()[0]) > 0, 'signup_rejected')
  }

  /** 404 : demande deja traitee ailleurs, ou expiree. */
  #finish(ctx: HttpContext, found: boolean, event: 'signup_approved' | 'signup_rejected') {
    if (!found) return ctx.response.notFound({ message: "Cette demande n'existe plus." })
    logAuthEvent(ctx, event, ctx.params.id)
    return ctx.response.noContent()
  }
}
