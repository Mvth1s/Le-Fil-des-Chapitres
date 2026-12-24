import type { HttpContext } from '@adonisjs/core/http'
import { isIPv4 } from 'node:net'
import { clientIp, ipKey } from '#services/auth_throttle'

/*
| Journal des connexions (roadmap etape 27) : une ligne JSON par evenement,
| dans la sortie du serveur (journaux d'alwaysdata). Aucune donnee sensible :
| - jamais l'identifiant saisi (un mot de passe tape dans le mauvais champ
|   finirait dans le journal), ni l'e-mail, ni un jeton ;
| - compte designe par son id ;
| - adresse IP tronquee (/24 en IPv4, /64 en IPv6).
*/
export type AuthEvent =
  | 'login'
  | 'login_failed'
  | 'throttled'
  | 'logout'
  | 'registered'
  | 'signup_requested'
  | 'signup_approved'
  | 'signup_rejected'
  | 'password_reset'
  | 'password_changed'
  | 'password_check_failed'
  | 'other_sessions_closed'
  | 'account_deleted'

export function truncatedIp(ip: string) {
  const key = ipKey(ip)
  return isIPv4(key) ? key.replace(/\.\d+$/, '.0/24') : key
}

export function logAuthEvent(ctx: HttpContext, event: AuthEvent, userId?: string) {
  ctx.logger.info({ authEvent: event, userId, ip: truncatedIp(clientIp(ctx)) }, `auth: ${event}`)
}
