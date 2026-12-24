import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import type User from '#models/user'

/*
| Vie d'une session (roadmap etape 27). Deux limites :
| - 14 jours sans activite (config/session.ts, expiration glissante) ;
| - 90 jours au plus depuis la connexion, meme utilisee tous les jours : un
|   cookie vole ne sert pas indefiniment.
*/
export const SESSION_MAX_AGE_DAYS = 90
const LOGIN_AT = 'login_at'

/**
 * Ouvre une session : le guard en change l'identifiant (pas de fixation) et
 * la ligne est rattachee au compte pour pouvoir etre fermee a distance.
 */
export async function startSession({ auth, session }: HttpContext, user: User) {
  await auth.use('web').login(user)
  session.put(LOGIN_AT, Date.now())
  await session.tag(user.id)
}

/** Ferme la session : videe entierement, sinon sa ligne resterait en base. */
export async function endSession({ auth, session }: HttpContext) {
  await auth.use('web').logout()
  session.clear()
}

/** Vrai si la requete porte une session valide. Ferme celle qui est trop vieille. */
export async function hasValidSession(ctx: HttpContext) {
  const { auth, session } = ctx
  if (!(await auth.check())) return false
  const loginAt: unknown = session.get(LOGIN_AT)
  if (typeof loginAt !== 'number') {
    // Session ouverte avant cette regle : le compte a rebours part d'ici.
    session.put(LOGIN_AT, Date.now())
    return true
  }
  if (Date.now() - loginAt <= SESSION_MAX_AGE_DAYS * 24 * 3600 * 1000) return true
  await endSession(ctx)
  return false
}

/** Ferme les sessions du compte, sauf keepSessionId. Renvoie leur nombre. */
export async function closeSessions(
  userId: string,
  keepSessionId?: string,
  client: QueryClientContract = db.connection()
) {
  const query = client
    .from('sessions')
    .where('user_id', userId)
    .where('expires_at', '>', new Date())
  if (keepSessionId) query.whereNot('id', keepSessionId)
  return Number(await query.delete())
}
