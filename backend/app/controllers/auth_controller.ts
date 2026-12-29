import type { HttpContext } from '@adonisjs/core/http'
import hash from '@adonisjs/core/services/hash'
import db from '@adonisjs/lucid/services/db'
import { countPendingChapterReports } from '#services/chapter_reports'
import { DateTime } from 'luxon'
import User from '#models/user'
import PasswordReset from '#models/password_reset'
import {
  findUsableInvitation,
  findUsablePasswordReset,
  invitationAccepts,
} from '#services/auth_tokens'
import { verifyCredentials } from '#services/credentials'
import { allowSignupRequest, allowTokenRequest, startLoginAttempt } from '#services/auth_throttle'
import {
  countPendingSignups,
  MAX_PENDING_SIGNUPS,
  notifySignup,
  purgeExpiredSignups,
} from '#services/signup_requests'
import { accountTakenErrors } from '#services/unique_violation'
import { logAuthEvent } from '#services/auth_log'
import { closeSessions, endSession, startSession } from '#services/user_session'
import { getCurrentUser } from '#services/current_user'
import { registerValidator } from '#validators/register'
import { loginValidator } from '#validators/login'
import { resetPasswordValidator } from '#validators/reset_password'

/*
| Authentification par session (roadmap etape 24).
|
| - register, login et reset-password sont publiques (protegees seulement
|   par X-Api-Key en production) ; logout et me exigent une session.
| - Echec de connexion : 400 et un message unique, "Identifiants invalides",
|   que le compte existe ou non (services/credentials.ts : temps constant).
|   400 et non 401 : une 401 signifie "session absente" pour le frontend,
|   qui renvoie alors vers la page de connexion.
| - Jeton d'invitation ou de reinitialisation inconnu, expire ou deja
|   utilise : la meme 422 sur le champ "token", sans dire lequel des trois.
| - A la connexion et a l'inscription, le guard regenere l'identifiant de
|   session (pas de fixation de session) ; la session est rattachee a
|   l'utilisateur (session.tag) pour l'invalidation de l'etape 27.
| - Trop d'essais depuis une meme adresse : 429 (services/auth_throttle.ts).
*/
const INVALID_CREDENTIALS = { message: 'Identifiants invalides' }

const invalidTokenErrors = (message: string) => ({
  errors: [{ message, rule: 'token', field: 'token' }],
})

/**
 * Seuls champs du compte renvoyes au navigateur (jamais le hash). role
 * (roadmap etape 25) sert au frontend a masquer les actions reservees a
 * l'admin ; la securite reste au backend. pendingSignups et
 * pendingChapterReports, pour l'admin seulement : ce qu'il a a traiter.
 */
async function serializeUser(user: User) {
  return {
    ...(user.isAdmin && {
      pendingSignups: await countPendingSignups(),
      pendingChapterReports: await countPendingChapterReports(),
    }),
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  }
}

export default class AuthController {
  /**
   * POST /api/auth/register, dans cet ordre :
   * 1. invitation verifiee sans verrou, AVANT tout hachage : un jeton
   *    invalide coute une requete SQL, pas un scrypt ;
   * 2. mot de passe hache, hors transaction (verrou court) ;
   * 3. transaction : invitation relue sous verrou (FOR UPDATE), consommee,
   *    compte cree. Pseudo ou e-mail deja pris : l'index unique leve une
   *    erreur, traduite en 422 sur le champ, et la transaction annulee
   *    laisse l'invitation intacte.
   * Une invitation invalide a toujours la meme reponse, que le pseudo
   * existe ou non. Sans jeton : demande a valider (#requestAccount).
   */
  async register(ctx: HttpContext) {
    const { request, response } = ctx
    if (!(await allowTokenRequest(ctx, 'register'))) return
    const { token, ...payload } = await request.validateUsing(registerValidator)
    if (token === undefined) return this.#requestAccount(ctx, payload)
    const invalidInvitation = () =>
      response.unprocessableEntity(
        invalidTokenErrors("Cette invitation n'est pas valide ou a expiré.")
      )

    if (!invitationAccepts(await findUsableInvitation(token), payload.email)) {
      return invalidInvitation()
    }
    const passwordHash = await hash.make(payload.password)

    let user: User | null
    try {
      user = await db.transaction(async (trx) => {
        const invitation = await findUsableInvitation(token, trx)
        if (!invitation || !invitationAccepts(invitation, payload.email)) return null
        invitation.usedAt = DateTime.now()
        await invitation.useTransaction(trx).save()
        return User.create(
          { username: payload.username, email: payload.email, password: passwordHash },
          { client: trx }
        )
      })
    } catch (error) {
      const errors = accountTakenErrors(error)
      if (errors) return response.unprocessableEntity(errors)
      throw error
    }
    if (!user) return invalidInvitation()

    await startSession(ctx, user)
    logAuthEvent(ctx, 'registered', user.id)
    return response.created(await serializeUser(user))
  }

  /**
   * Inscription sans invitation : le compte attend l'accord de
   * l'administrateur, aucune session n'est ouverte. 202 et non 201 : rien
   * n'est encore utilisable. Un pseudo ou un e-mail deja pris est annonce
   * (422) : sans envoi d'e-mail, c'est la seule facon de ne pas laisser la
   * personne attendre pour rien ; la limite d'essais freine l'enumeration.
   */
  async #requestAccount(
    ctx: HttpContext,
    payload: { username: string; email: string; password: string; note?: string; website?: string }
  ) {
    const { response } = ctx
    if (!(await allowSignupRequest(ctx))) return
    const pending = { status: 'pending' }
    // Robot : meme reponse, rien n'est enregistre.
    if (payload.website) return response.accepted(pending)

    await purgeExpiredSignups()
    if ((await countPendingSignups()) >= MAX_PENDING_SIGNUPS) {
      return response.serviceUnavailable({
        message: 'Trop de demandes sont en attente. Réessaie dans quelques jours.',
      })
    }
    const { username, email, note } = payload
    const password = await hash.make(payload.password)
    let user: User
    try {
      user = await db.transaction((trx) =>
        User.create(
          {
            username,
            email,
            password,
            pendingSince: DateTime.now(),
            signupNote: note || null,
          },
          { client: trx }
        )
      )
    } catch (error) {
      const errors = accountTakenErrors(error)
      if (errors) return response.unprocessableEntity(errors)
      throw error
    }
    logAuthEvent(ctx, 'signup_requested', user.id)
    // Sans attendre : Discord ne ralentit pas la reponse.
    void notifySignup(username)
    return response.accepted(pending)
  }

  /** POST /api/auth/login : pseudo ou e-mail, et mot de passe. */
  async login(ctx: HttpContext) {
    const { request, response } = ctx
    const { identifier, password } = await request.validateUsing(loginValidator)
    const succeed = await startLoginAttempt(ctx, identifier)
    if (!succeed) return
    const user = await verifyCredentials(identifier, password)
    if (!user) {
      logAuthEvent(ctx, 'login_failed')
      return response.badRequest(INVALID_CREDENTIALS)
    }
    await succeed()
    // Dit seulement apres le bon mot de passe : n'apprend rien a un tiers.
    if (user.pendingSince) {
      return response.forbidden({
        message: "Ton compte attend encore la validation de l'administrateur.",
      })
    }

    await startSession(ctx, user)
    logAuthEvent(ctx, 'login', user.id)
    return response.ok(await serializeUser(user))
  }

  /**
   * POST /api/auth/logout : vide la session, ce qui supprime sa ligne dans
   * la table sessions (store database) ; le cookie restant ne designe plus
   * rien.
   */
  async logout(ctx: HttpContext) {
    const user = await getCurrentUser(ctx)
    await endSession(ctx)
    logAuthEvent(ctx, 'logout', user.id)
    return ctx.response.noContent()
  }

  /** GET /api/auth/me : le compte de la session. */
  async me(ctx: HttpContext) {
    return ctx.response.ok(await serializeUser(await getCurrentUser(ctx)))
  }

  /**
   * POST /api/auth/reset-password : jeton du lien cree par
   * `node ace user:reset-password` et nouveau mot de passe. Dans une seule
   * transaction : le lien utilise et tous les autres liens encore valides
   * du compte sont consommes, le mot de passe change, et TOUTES les sessions
   * du compte sont supprimees (un acces vole avec l'ancien mot de passe ne
   * survit pas). Le jeton est verifie avant le hachage, comme a
   * l'inscription. Pas de connexion automatique.
   */
  async resetPassword(ctx: HttpContext) {
    const { request, response } = ctx
    if (!(await allowTokenRequest(ctx, 'reset'))) return
    const { token, password } = await request.validateUsing(resetPasswordValidator)
    const invalidLink = () =>
      response.unprocessableEntity(
        invalidTokenErrors("Ce lien de réinitialisation n'est pas valide ou a expiré.")
      )
    if (!(await findUsablePasswordReset(token))) return invalidLink()
    const passwordHash = await hash.make(password)

    const done = await db.transaction(async (trx) => {
      const reset = await findUsablePasswordReset(token, trx)
      if (!reset) return false
      // update() du query builder prend des noms de colonnes, pas les
      // proprietes du modele.
      await PasswordReset.query({ client: trx })
        .where('userId', reset.userId)
        .whereNull('usedAt')
        .update({ used_at: new Date() })
      const user = await User.findOrFail(reset.userId, { client: trx })
      user.password = passwordHash
      await user.useTransaction(trx).save()
      // Sessions rattachees au compte par session.tag() a la connexion.
      await closeSessions(user.id, undefined, trx)
      return user.id
    })
    if (!done) return invalidLink()
    logAuthEvent(ctx, 'password_reset', done)
    return response.noContent()
  }
}
