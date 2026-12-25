/*
| Regles de navigation de l'authentification (roadmap etape 24), sans
| dependance a Nuxt pour etre testees seules (tests/utils/auth.spec.ts).
*/

export const LOGIN_PATH = '/connexion'
export const SIGNUP_PATH = '/inscription'

/*
| Roles (roadmap etape 25). Le frontend ne decide de rien : il masque les
| actions reservees et explique un refus du backend (403).
*/
export const ADMIN_ONLY_MESSAGE = "Action réservée à l'administrateur."

export function isAdminUser(user: { role?: string } | null | undefined): boolean {
  return user?.role === 'admin'
}

/** Refus du backend pour une action reservee a l'administrateur. */
export function isForbiddenError(error: unknown): boolean {
  return httpStatus(error) === 403
}

/** Message d'erreur d'une action reservee : le refus (403), sinon le message donne. */
export function adminActionErrorMessage(error: unknown, fallback: string): string {
  return isForbiddenError(error) ? t(ADMIN_ONLY_MESSAGE) : fallback
}

/**
 * Page de repli quand un compte non admin ouvre une page reservee : la fiche
 * pour /catalogue/:id/edit, le catalogue pour la corbeille.
 */
export function adminFallbackPath(params: Record<string, unknown>): string {
  const id = params.id
  return typeof id === 'string' && id !== '' ? `/catalogue/${id}` : '/catalogue'
}

// Pages accessibles sans session : connexion, inscription,
// reinitialisation du mot de passe par lien.
export const AUTH_PAGES = [LOGIN_PATH, SIGNUP_PATH, '/reinitialisation'] as const

export function isAuthPage(path: string): boolean {
  return (AUTH_PAGES as readonly string[]).includes(path.replace(/\/+$/, '') || '/')
}

/**
 * Pages lisibles sans session : le catalogue et ses fiches (pas l'ajout, la
 * modification ni la corbeille) et la page Confidentialité.
 */
export function isPublicPage(path: string): boolean {
  if (/^\/confidentialite\/?$/.test(path)) return true
  return /^\/catalogue(?:\/(?!new\/?$|corbeille\/?$|sites\/?$)[^/]+)?\/?$/.test(path)
}

// Endpoints dont une 401 ne doit pas renvoyer vers la connexion : /me sert
// justement a savoir si une session existe.
export function isAuthEndpoint(url: string): boolean {
  return /^(?:https?:\/\/[^/]+)?\/api\/auth\//.test(url)
}

/** Code HTTP d'une erreur de $fetch (FetchError), undefined pour une erreur reseau. */
export function httpStatus(error: unknown): number | undefined {
  const { statusCode, status } = (error ?? {}) as { statusCode?: number; status?: number }
  return statusCode ?? status
}

const MAX_REDIRECT_LENGTH = 2048

/**
 * Cible de retour apres connexion (?redirect=), validee : uniquement un
 * chemin interne. Refuse, en renvoyant "/" :
 * - tout ce qui n'est pas une chaine commencant par un seul "/" (URL
 *   absolue, "//hote" et "/\hote" que les navigateurs lisent comme une
 *   URL vers un autre site) ;
 * - toute barre oblique inverse et tout caractere de controle (y compris
 *   sous forme encodee %5C, %00-%1F, %7F) ;
 * - une page d'authentification (boucle) ;
 * - tout resultat qui, une fois normalise par le parseur d'URL, commence par
 *   "//" ou contient "\" : "/.//evil.com", "/a/..//evil.com" ou
 *   "/%2e//evil.com" deviennent "//evil.com", une URL vers un autre site.
 */
export function safeRedirect(value: unknown): string {
  const raw: unknown = Array.isArray(value) ? (value as unknown[])[0] : value
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_REDIRECT_LENGTH) return '/'
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/'
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw) || /%(?:5c|[01][0-9a-f]|7f)/i.test(raw)) return '/'
  // Verification finale par le parseur d'URL : l'origine doit rester la meme.
  const base = 'http://lfdc.invalid'
  let url: URL
  try {
    url = new URL(raw, base)
  } catch {
    return '/'
  }
  if (url.origin !== base) return '/'
  if (isAuthPage(url.pathname)) return '/'
  const result = `${url.pathname}${url.search}${url.hash}`
  if (result.startsWith('//') || result.includes('\\')) return '/'
  return result
}

/** Page de connexion avec le retour vers la page demandee. */
export function loginLocation(fullPath: string) {
  const redirect = safeRedirect(fullPath)
  return { path: LOGIN_PATH, query: redirect === '/' ? {} : { redirect } }
}

// Memes bornes que le backend (app/validators/account_rules.ts). Mot de passe :
// password_rules.ts.
export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 30

/**
 * Controle local d'un nouveau mot de passe avant l'envoi : regles de
 * password_rules.ts et confirmation identique. Le backend revalide tout.
 */
export function newPasswordErrors(
  password: string,
  confirmation: string,
  owner: { username?: string; email?: string | null } = {}
) {
  const errors: Record<string, string> = {}
  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.password = t('Ton mot de passe fait au moins {0} caractères.', [PASSWORD_MIN_LENGTH])
  } else if (password.length > PASSWORD_MAX_LENGTH) {
    errors.password = t('Ton mot de passe ne dépasse pas {0} caractères.', [PASSWORD_MAX_LENGTH])
  } else if (
    !hasEnoughDistinctCharacters(password) ||
    isBuiltOnKnownWords(password, owner.username, owner.email ?? undefined)
  ) {
    errors.password = t(
      'Ce mot de passe est trop facile à deviner. Essaie plutôt trois ou quatre mots sans rapport.'
    )
  }
  if (confirmation !== password) {
    errors.confirmation = t('Les deux mots de passe ne correspondent pas.')
  }
  return errors
}
