/**
 * Proxy Nitro : le navigateur (et le rendu SSR) ne parle qu'au frontend sur
 * /api/** ; cette route relaie la requete vers le backend
 * (runtimeConfig.apiUpstream) en ajoutant la cle X-Api-Key, qui ne quitte
 * donc jamais le serveur.
 *
 * Choix volontaires :
 * - en-tetes du client relayes par LISTE BLANCHE : jamais Authorization ni Host ne partent vers le backend. Cookie : seul le
 *   cookie de session (server/utils/session-cookie.ts, roadmap etape 24) est transmis, les
 *   autres cookies de l'origine du frontend restent sur le frontend ;
 * - Set-Cookie du backend relaye au navigateur (connexion, deconnexion,
 *   expiration glissante de la session), chaque cookie separement
 *   (getSetCookie) et sans attribut Domain : le cookie appartient a
 *   l'origine du frontend, jamais au domaine du backend ;
 * - reponse renvoyee telle quelle (code, corps, content-type), y compris les
 *   422 de validation et le binaire des couvertures, mais sans les autres
 *   en-tetes du backend, sauf content-disposition (telechargement de
 *   l'export, roadmap etape 20), cache-control et x-content-type-options
 *   (couvertures, roadmap etape 21) ;
 * - erreur reseau vers le backend : 502 generique, sans detail interne ;
 * - delai depasse : 504 ; corps entrant > 100 ko : 413 sans appeler le backend.
 *   Exceptions, alignees sur le bodyparser du backend
 *   (app/middleware/body_parser_middleware.ts) : l'import de donnees
 *   (POST /api/user/import) accepte 2 Mo et 30 s, l'envoi d'une couverture
 *   (POST /api/webtoons/:id/cover, multipart) 4 Mo plus les en-tetes des
 *   parties, et 30 s (conversion d'image sur un backend a 256 Mo).
 *   4 Mo : reste sous le plafond de 4,5 Mo que Vercel impose au corps des
 *   requetes avant ce code.
 */
const FORWARDED_HEADERS = ['accept', 'content-type', 'accept-language']
const BODY_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE']
// Statuts qui interdisent un corps de reponse (new Response leve sinon).
const NULL_BODY_STATUSES = [101, 204, 205, 304]
// Meme limite que le bodyparser du backend (100kb = 100 * 1024 octets).
const MAX_BODY_BYTES = 100 * 1024
// Au-dela, on renvoie 504 plutot que de bloquer la fonction jusqu'a sa limite.
const UPSTREAM_TIMEOUT_MS = 10_000
// Import de donnees : corps jusqu'a 2 Mo (2mb = 2 * 1024 * 1024 octets) et
// application en une transaction qui peut durer plus de 10 s.
const IMPORT_PATH = 'user/import'
const IMPORT_MAX_BODY_BYTES = 2 * 1024 * 1024
const IMPORT_TIMEOUT_MS = 30_000
// Envoi d'une couverture : meme plafond que le backend (4 Mo + 64 ko).
const COVER_UPLOAD_PATH = /^webtoons\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/cover$/i
const COVER_UPLOAD_MAX_BODY_BYTES = 4 * 1024 * 1024 + 64 * 1024
const COVER_UPLOAD_TIMEOUT_MS = 30_000
// En-tetes de reponse du backend relayes au navigateur.
const RETURNED_HEADERS = [
  'content-type',
  'content-disposition',
  'cache-control',
  'x-content-type-options',
]

export default defineEventHandler(async (event) => {
  const { apiUpstream, apiKey } = useRuntimeConfig(event)
  if (!apiUpstream) {
    // Seulement possible en dev : en production check-env.ts bloque le demarrage.
    console.error('[api proxy] NUXT_API_UPSTREAM manquant : impossible de joindre le backend')
    setResponseStatus(event, 502)
    return { message: 'Bad gateway' }
  }

  if (isCrossSiteWrite(event.method, getRequestHeader(event, 'sec-fetch-site'))) {
    setResponseStatus(event, 403)
    return { message: 'Forbidden' }
  }

  // event.path = chemin brut + query, ex. "/api/webtoons/42?x=1".
  const [rawPath = '', query] = event.path.replace(/^\/api\/?/, '').split(/\?(.*)/s, 2)

  // Chaque segment est decode puis re-encode : un "%2F" reste un seul segment,
  // et un "." / ".." (meme encode en %2e) ne peut pas remonter hors de /api.
  let segments: string[]
  try {
    segments = rawPath.split('/').map((s) => decodeURIComponent(s))
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Bad request' })
  }
  if (segments.some((s) => s === '.' || s === '..')) {
    throw createError({ statusCode: 400, statusMessage: 'Bad request' })
  }
  const target = `${apiUpstream.replace(/\/+$/, '')}/${segments.map(encodeURIComponent).join('/')}${query ? `?${query}` : ''}`

  const headers: Record<string, string> = {}
  for (const name of FORWARDED_HEADERS) {
    const value = getRequestHeader(event, name)
    if (value) headers[name] = value
  }
  const cookie = sessionCookieHeader(getRequestHeader(event, 'cookie'))
  if (cookie) headers.cookie = cookie
  if (apiKey) headers['x-api-key'] = apiKey
  // Adresse du visiteur, pour la limitation des essais de connexion du
  // backend. X-Forwarded-For n'est lu que sur Vercel, qui l'ecrase lui-meme :
  // ailleurs, le visiteur pourrait y ecrire ce qu'il veut.
  const clientIp = getRequestIP(event, { xForwardedFor: !!process.env.VERCEL })
  if (clientIp) headers['x-client-ip'] = clientIp

  // content-length d'abord (rejet sans lire le corps), puis taille reelle lue
  // (corps chunked ou en-tete mensonger).
  // shortcut: un corps chunked est lu en entier avant le controle ; acceptable
  // car la plateforme plafonne deja la taille des requetes (4,5 Mo sur Vercel).
  const isImport = segments.join('/') === IMPORT_PATH
  const isCoverUpload = event.method === 'POST' && COVER_UPLOAD_PATH.test(segments.join('/'))
  const maxBodyBytes = isImport
    ? IMPORT_MAX_BODY_BYTES
    : isCoverUpload
      ? COVER_UPLOAD_MAX_BODY_BYTES
      : MAX_BODY_BYTES
  const tooLarge = () => {
    setResponseStatus(event, 413)
    return { message: 'Payload too large' }
  }
  if (Number(getRequestHeader(event, 'content-length') ?? 0) > maxBodyBytes) return tooLarge()
  const body = BODY_METHODS.includes(event.method) ? await readRawBody(event, false) : undefined
  if (body && body.length > maxBodyBytes) return tooLarge()

  let upstream: Response
  let upstreamBody: ArrayBuffer | null
  try {
    upstream = await fetch(target, {
      method: event.method,
      headers,
      // Copie en Uint8Array : le type Buffer n'est pas accepte par BodyInit.
      body: body ? new Uint8Array(body) : undefined,
      // Une redirection du backend est renvoyee telle quelle, pas suivie.
      redirect: 'manual',
      // Couvre aussi la lecture du corps de la reponse ci-dessous.
      signal: AbortSignal.timeout(
        isImport ? IMPORT_TIMEOUT_MS : isCoverUpload ? COVER_UPLOAD_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS
      ),
    })
    upstreamBody = NULL_BODY_STATUSES.includes(upstream.status) ? null : await upstream.arrayBuffer()
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      setResponseStatus(event, 504)
      return { message: 'Gateway timeout' }
    }
    setResponseStatus(event, 502)
    return { message: 'Bad gateway' }
  }

  const responseHeaders = new Headers()
  for (const name of RETURNED_HEADERS) {
    const value = upstream.headers.get(name)
    if (value && name !== 'cache-control') responseHeaders.set(name, value)
  }
  // Cache-Control : celui du backend (public reecrit en private), sinon
  // no-store par defaut, sauf pour les couvertures (server/utils/api-cache-control.ts).
  const cacheControl = proxiedCacheControl(segments.join('/'), upstream.headers.get('cache-control'))
  if (cacheControl) responseHeaders.set('cache-control', cacheControl)
  // getSetCookie : un element par cookie. headers.get('set-cookie') les
  // fusionnerait en une seule chaine separee par des virgules, illisible a
  // cause des virgules des dates Expires.
  for (const value of upstream.headers.getSetCookie()) {
    if (!relaysSetCookie(event.method, cookie)) break
    responseHeaders.append('set-cookie', frontendSetCookie(value))
  }
  return new Response(upstreamBody, { status: upstream.status, headers: responseHeaders })
})
