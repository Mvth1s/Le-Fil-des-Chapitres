/**
 * Lien affiche par user:invite et user:reset-password : toujours le chemin
 * relatif, plus l'URL complete si --base-url est fourni. Le backend ne
 * connait pas l'URL publique du frontend (Vercel), d'ou ce parametre plutot
 * qu'une variable d'environnement de plus.
 */
export function buildLink(baseUrl: string | undefined, page: string, token: string) {
  const path = `${page}?token=${encodeURIComponent(token)}`
  const url = baseUrl ? `${baseUrl.replace(/\/+$/, '')}${path}` : undefined
  return { path, url }
}
