/*
| Cookie de session relaye par le proxy /api (server/api/[...path].ts,
| roadmap etape 24). Fonctions pures, auto-importees par Nitro et testees
| dans tests/server/session-cookie.spec.ts.
*/

// Nom du cookie de session pose par le backend (backend/config/session.ts).
export const SESSION_COOKIE = 'lfdc_session'

/** Ne garde, dans l'en-tete Cookie du navigateur, que le cookie de session. */
export function sessionCookieHeader(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined
  const kept = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${SESSION_COOKIE}=`))
  return kept.length > 0 ? kept.join('; ') : undefined
}

/**
 * Set-Cookie du backend tel que le navigateur doit le recevoir : sans
 * attribut Domain (le cookie reste "host-only" sur l'origine du frontend).
 */
export function frontendSetCookie(value: string): string {
  return value
    .split(';')
    .filter((part) => !/^\s*domain\s*=/i.test(part))
    .join(';')
}

/**
 * Le backend pose un cookie de session a chaque reponse, meme a un simple
 * visiteur. Il n'est transmis qu'a un navigateur qui en a deja un, ou apres
 * un envoi (connexion, inscription) : lire le catalogue ne depose rien, comme
 * l'annonce la page Confidentialite.
 */
export function relaysSetCookie(method: string, sessionCookie: string | undefined): boolean {
  return sessionCookie !== undefined || !['GET', 'HEAD'].includes(method)
}
