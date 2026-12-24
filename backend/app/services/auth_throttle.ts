import { isIP } from 'node:net'
import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'
import { errors } from '@adonisjs/limiter'
import { logAuthEvent } from '#services/auth_log'

/*
| Limitation des essais sur les routes d'authentification (roadmap etape 27),
| par adresse IP du visiteur :
| - connexion : 5 echecs pour un meme identifiant, 20 au total ;
| - inscription et reinitialisation : 30 requetes chacune ;
| - demande d'inscription (sans invitation) : 10 requetes.
| Au-dela, 429 pendant 15 minutes. L'essai est compte AVANT la verification
| du mot de passe : une rafale de requetes simultanees ne passe pas entre
| les mailles, et ne coute pas de scrypt.
|
| Pas de blocage par compte seul : n'importe qui pourrait alors empecher le
| proprietaire de se connecter. Une attaque repartie sur beaucoup d'adresses
| reste freinee par la longueur minimale des mots de passe (12 caracteres).
*/
const WINDOW = '15 mins'
const LOGIN_PER_IDENTIFIER = 5
const LOGIN_PER_IP = 20
const TOKEN_ROUTES_PER_IP = 30
const SIGNUPS_PER_IP = 10

const throttle = (requests: number) =>
  limiter.use({ requests, duration: WINDOW, blockDuration: WINDOW })

/**
 * Cle d'une adresse. IPv6 : reduite au prefixe /64, attribue en entier a un
 * meme abonne, qui changerait sinon d'adresse a chaque essai.
 */
export function ipKey(ip: string): string {
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (v4) return v4[1]
  if (isIP(ip) !== 6) return ip
  const [head, tail] = ip.split('::').map((part) => (part ? part.split(':') : []))
  const groups = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head
  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':')}::/64`
}

/**
 * Le backend ne voit que l'adresse du proxy Nitro : celui-ci transmet celle
 * du visiteur dans X-Client-IP. L'en-tete est fiable parce que X-Api-Key est
 * exige avant (seul le proxy connait la cle).
 */
export function clientIp({ request }: HttpContext): string {
  const forwarded = request.header('x-client-ip') ?? ''
  return isIP(forwarded) ? forwarded : request.ip()
}

const clientKey = (ctx: HttpContext) => ipKey(clientIp(ctx))

/** Consomme un essai. Limite depassee : reponse 429 envoyee et false. */
async function consume(ctx: HttpContext, key: string, requests: number): Promise<boolean> {
  try {
    await throttle(requests).consume(key)
    return true
  } catch (error) {
    if (!(error instanceof errors.E_TOO_MANY_REQUESTS)) throw error
    logAuthEvent(ctx, 'throttled')
    const seconds = error.response.availableIn
    const minutes = Math.max(1, Math.ceil(seconds / 60))
    ctx.response.header('Retry-After', String(seconds))
    ctx.response.tooManyRequests({
      message: `Trop de tentatives. Réessaie dans ${minutes} minute${minutes > 1 ? 's' : ''}.`,
    })
    return false
  }
}

/** Inscription et reinitialisation : toutes les requetes comptent. */
export function allowTokenRequest(ctx: HttpContext, route: 'register' | 'reset') {
  return consume(ctx, `${route}_${clientKey(ctx)}`, TOKEN_ROUTES_PER_IP)
}

/** Demande d'inscription, ouverte a tous : chaque requete peut couter un scrypt. */
export function allowSignupRequest(ctx: HttpContext) {
  return consume(ctx, `signup_${clientKey(ctx)}`, SIGNUPS_PER_IP)
}

/**
 * Connexion : null si la limite est depassee (429 deja envoyee), sinon la
 * fonction a appeler apres une connexion reussie, qui rend l'essai compte.
 */
export async function startLoginAttempt(ctx: HttpContext, identifier: string) {
  const ip = `login_${clientKey(ctx)}`
  const account = `${ip}_${identifier.trim().toLowerCase()}`
  if (!(await consume(ctx, account, LOGIN_PER_IDENTIFIER))) return null
  if (!(await consume(ctx, ip, LOGIN_PER_IP))) return null
  return async () => {
    await throttle(LOGIN_PER_IDENTIFIER).delete(account)
    await throttle(LOGIN_PER_IP).decrement(ip)
  }
}
