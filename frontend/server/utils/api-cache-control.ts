/*
| Cache-Control des reponses /api relayees par le proxy
| (server/api/[...path].ts). Fonction pure, auto-importee par Nitro et testee
| dans tests/server/api-cache-control.spec.ts.
|
| - En-tete fourni par le backend : garde tel quel, "public" reecrit en
|   "private". Le backend marque les couvertures "public" (cache d'un an,
|   immutable) ; derriere la Basic Auth et la session, "public" autoriserait
|   un cache partage (le CDN de Vercel suit Cache-Control faute de
|   CDN-Cache-Control) a stocker l'image et a la resservir sans
|   identifiants. "private" garde le cache du navigateur seul. L'export
|   (no-store) passe inchange.
| - Pas d'en-tete : "no-store" par defaut (roadmap etape 24, revue). Les
|   reponses /api portent des donnees de compte : ni le navigateur, ni un
|   proxy intermediaire ne doivent les garder. Exception : les couvertures
|   (covers/...), dont l'en-tete vient toujours du backend.
*/
export function proxiedCacheControl(path: string, upstream: string | null): string | null {
  if (upstream) return upstream.replace(/\bpublic\b/i, 'private')
  if (path.startsWith('covers/')) return null
  return 'no-store'
}
