import { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'
import env from '#start/env'
import User from '#models/user'

/*
| Demandes d'inscription : sans invitation, un compte est cree "en attente"
| (users.pending_since) et ne peut pas se connecter avant l'accord de
| l'administrateur. Refuser une demande la supprime.
|
| - 20 demandes en attente au plus : au-dela l'inscription est suspendue, un
|   robot ne remplit pas la base.
| - Une demande sans reponse est effacee apres 30 jours (RGPD), par le
|   releve de nuit et a chaque nouvelle demande.
*/
export const MAX_PENDING_SIGNUPS = 20
export const PENDING_SIGNUP_DAYS = 30

export function pendingSignups() {
  return User.query().whereNotNull('pendingSince')
}

export async function countPendingSignups() {
  const [row] = await pendingSignups().count('* as total').pojo<{ total: string }>()
  return Number(row.total)
}

export async function purgeExpiredSignups() {
  const limit = DateTime.now().minus({ days: PENDING_SIGNUP_DAYS }).toJSDate()
  await pendingSignups().where('pendingSince', '<', limit).delete()
}

const WEBHOOK = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/

/**
 * Previent l'administrateur sur Discord (DISCORD_SIGNUP_WEBHOOK, facultatif).
 * Le pseudo seul : ni e-mail ni mot laisse par la personne ne sortent du
 * site. Un envoi rate n'empeche jamais l'inscription ; l'adresse du webhook
 * vaut mot de passe, elle n'est donc jamais journalisee.
 */
export async function notifySignup(username: string) {
  const url = env.get('DISCORD_SIGNUP_WEBHOOK')
  if (!url) return
  if (!WEBHOOK.test(url)) {
    logger.warn('DISCORD_SIGNUP_WEBHOOK: unexpected address, signup alert skipped')
    return
  }
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        allowed_mentions: { parse: [] },
        embeds: [
          {
            title: "Nouvelle demande d'inscription",
            // Entre accents graves : "_" n'est pas lu comme de l'italique.
            description: `\`${username}\` attend ta réponse, page « Demandes d'inscription ».`,
            color: 9416389,
          },
        ],
      }),
    })
    if (!response.ok) logger.warn({ status: response.status }, 'signup alert refused by Discord')
  } catch (error) {
    logger.warn({ reason: (error as Error).name }, 'signup alert not sent')
  }
}
