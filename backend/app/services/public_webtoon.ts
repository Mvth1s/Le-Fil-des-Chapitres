import type { HttpContext } from '@adonisjs/core/http'
import type Webtoon from '#models/webtoon'

/**
 * Fiche telle que l'API la renvoie en lecture publique. Sans session, le lien
 * de lecture est retire (choix de Mvth1s, 24/12/2026) : il mene vers des
 * sites tiers et n'est montre qu'aux comptes connectes.
 */
export async function webtoonSerializer({ auth }: HttpContext) {
  const signedIn = await auth.check()
  return (webtoon: Webtoon) =>
    signedIn ? webtoon.serialize() : webtoon.serialize({ fields: { omit: ['link'] } })
}
