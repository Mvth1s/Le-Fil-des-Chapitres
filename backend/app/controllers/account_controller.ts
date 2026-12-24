import type { HttpContext } from '@adonisjs/core/http'
import hash from '@adonisjs/core/services/hash'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import { logAuthEvent } from '#services/auth_log'
import { startLoginAttempt } from '#services/auth_throttle'
import { getCurrentUser } from '#services/current_user'
import { closeSessions, endSession, startSession } from '#services/user_session'
import { changePasswordValidator, deleteAccountValidator } from '#validators/account'

/**
 * Compte connecte (roadmap etape 26). Changer le mot de passe et supprimer
 * le compte redemandent le mot de passe actuel, avec la meme limite
 * d'essais que la connexion : une session laissee ouverte ne suffit pas.
 */
export default class AccountController {
  /**
   * PUT /api/user/password : ferme toutes les autres sessions et annule les
   * liens de reinitialisation en attente. La session courante continue,
   * sous un nouvel identifiant.
   */
  async updatePassword(ctx: HttpContext) {
    const user = await getCurrentUser(ctx)
    const { currentPassword, password } = await ctx.request.validateUsing(changePasswordValidator, {
      meta: { username: user.username, email: user.email },
    })
    if (!(await confirmPassword(ctx, user, currentPassword))) return

    const passwordHash = await hash.make(password)
    await db.transaction(async (trx) => {
      await trx
        .from('users')
        .where('id', user.id)
        .update({ password: passwordHash, updated_at: new Date() })
      await trx.from('password_resets').where('user_id', user.id).delete()
      await closeSessions(user.id, undefined, trx)
    })
    await startSession(ctx, user)
    logAuthEvent(ctx, 'password_changed', user.id)
    return ctx.response.noContent()
  }

  /** DELETE /api/user/sessions : ferme les sessions des autres appareils. */
  async closeOtherSessions(ctx: HttpContext) {
    const user = await getCurrentUser(ctx)
    const closed = await closeSessions(user.id, ctx.session.sessionId)
    logAuthEvent(ctx, 'other_sessions_closed', user.id)
    return ctx.response.ok({ closed })
  }

  /**
   * DELETE /api/user/account : droit a l'effacement. Les cles etrangeres
   * suppriment la liste, l'historique, les tags, les sessions et les liens
   * de reinitialisation ; les fiches du catalogue restent, sans auteur
   * (created_by a NULL). L'invitation nominative part aussi (e-mail).
   *
   * Refuse pour un administrateur (409) : l'instance resterait sans
   * personne pour la gerer. Il faut d'abord retirer le role
   * (`node ace user:role`).
   */
  async destroy(ctx: HttpContext) {
    const user = await getCurrentUser(ctx)
    const { currentPassword } = await ctx.request.validateUsing(deleteAccountValidator)
    if (user.isAdmin) {
      return ctx.response.conflict({
        message: "Le compte de l'administrateur ne peut pas être supprimé.",
      })
    }
    if (!(await confirmPassword(ctx, user, currentPassword))) return

    await db.transaction(async (trx) => {
      if (user.email) await trx.from('invitations').where('email', user.email).delete()
      await User.query({ client: trx }).where('id', user.id).delete()
    })
    await endSession(ctx)
    logAuthEvent(ctx, 'account_deleted', user.id)
    return ctx.response.noContent()
  }
}

/** Mot de passe actuel correct ? Sinon la reponse (422 ou 429) est envoyee. */
async function confirmPassword(ctx: HttpContext, user: User, password: string) {
  const succeed = await startLoginAttempt(ctx, user.username)
  if (!succeed) return false
  if (!(await hash.verify(user.password, password))) {
    logAuthEvent(ctx, 'password_check_failed', user.id)
    ctx.response.unprocessableEntity({
      errors: [
        {
          message: "Ce n'est pas ton mot de passe actuel.",
          rule: 'currentPassword',
          field: 'currentPassword',
        },
      ],
    })
    return false
  }
  await succeed()
  return true
}
