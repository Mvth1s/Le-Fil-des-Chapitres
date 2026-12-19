/*
 * Service worker de Le Fil des Chapitres (roadmap etape 23).
 *
 * Exception a la regle "TypeScript partout" (CLAUDE.md section 4) : un
 * service worker est un script que le navigateur telecharge et execute tel
 * quel, a une URL fixe (/sw.js), hors du bundle Vite. Le produire depuis du
 * TypeScript demanderait une etape de build dediee et un tsconfig "webworker"
 * separe (les types DOM et WebWorker se contredisent) : plus de mecanique que
 * le fichier lui-meme. JavaScript simple, sans dependance ni import.
 *
 * Ce qui est mis en cache : l'interface seulement.
 * - /_nuxt/ (assets nommes avec un hash) : cache-first, un fichier ne change
 *   jamais sous le meme nom ;
 * - /fonts/ et /icons/ : cache-first (fichiers stables ; changer
 *   CACHE_VERSION s'ils sont remplaces) ;
 * - /offline.html : precachee a l'installation, servie aux navigations
 *   faites hors ligne (voir "Navigations" plus bas).
 *
 * Ce qui ne l'est JAMAIS :
 * - /api/** (donnees de l'utilisateur, couvertures /api/covers/ comprises :
 *   simplicite et confidentialite) ;
 * - toute requete autre que GET (aucune ecriture rejouee ou mise en attente) ;
 * - les pages HTML : le rendu serveur y embarque les donnees de la liste,
 *   une copie en cache serait perimee et privee.
 *
 * Navigations : le service worker ne repond QUE si self.navigator.onLine
 * vaut false, avec la page hors ligne. Sinon il ne repond pas du tout et le
 * navigateur traite la navigation lui-meme : l'invite native de la Basic Auth
 * (401) fonctionne donc exactement comme sans service worker. Cas perdu :
 * onLine vaut true alors que le reseau est coupe (Wi-Fi sans Internet,
 * coupure non detectee) ; le navigateur affiche alors sa propre page
 * d'erreur au lieu de offline.html.
 *
 * Mise a jour : pas de skipWaiting(). Une nouvelle version attend que tous
 * les onglets et fenetres de l'app soient fermes avant de s'activer, pour ne
 * jamais changer de cache sous une page ouverte (qui pourrait alors demander
 * un chunk /_nuxt/ d'une autre version). Changer CACHE_VERSION a chaque
 * modification de ce fichier ou des fichiers precaches.
 */

const CACHE_VERSION = 'v2'
const CACHE_PREFIX = 'lfdc-'
const SHELL_CACHE = `${CACHE_PREFIX}shell-${CACHE_VERSION}`
const ASSETS_CACHE = `${CACHE_PREFIX}assets-${CACHE_VERSION}`
const OFFLINE_URL = '/offline.html'

// Page hors ligne et tout ce qu'elle affiche.
const PRECACHE_URLS = [
  OFFLINE_URL,
  '/icons/icon-192.png',
  '/fonts/dancing-script/DancingScript-Variable.woff2',
  '/fonts/playfair-display/PlayfairDisplay-Variable.woff2',
]

const CACHE_FIRST_PREFIXES = ['/_nuxt/', '/fonts/', '/icons/']

// Les anciens chunks /_nuxt/ s'accumulent d'un deploiement a l'autre : au
// dela de ce nombre, les plus anciennes entrees sont supprimees.
const MAX_ASSET_ENTRIES = 120

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      // cache: 'reload' : contourne le cache HTTP, pour precacher la version
      // en ligne et non une copie locale eventuellement perimee.
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))))
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== SHELL_CACHE && key !== ASSETS_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      // Premiere installation : prend le controle des pages deja ouvertes
      // (le hors ligne marche sans rechargement). Sans effet sur une mise a
      // jour, qui n'arrive ici qu'une fois les anciennes pages fermees.
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  // Sans respondWith, le navigateur traite la requete normalement (reseau).
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    // Strictement false : une valeur absente ne declenche pas le repli.
    if (self.navigator.onLine === false) event.respondWith(offlinePage())
    return
  }
  if (CACHE_FIRST_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(cacheFirst(event, request))
  }
})

async function offlinePage() {
  const offline = await caches.match(OFFLINE_URL)
  return (
    offline ??
    new Response('Pas de connexion.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  )
}

async function cacheFirst(event, request) {
  const cached = await caches.match(request)
  if (cached) return cached
  const response = await fetch(request)
  // Seules les reponses 200 completes, de meme origine et non redirigees
  // sont gardees (jamais une 401, une 206 partielle ou une redirection).
  if (response.status === 200 && response.type === 'basic' && !response.redirected) {
    const copy = response.clone()
    // Mise en cache en tache de fond : la reponse part sans l'attendre, et
    // un echec (quota, stockage indisponible) ne la casse pas.
    event.waitUntil(store(request, copy).catch(() => {}))
  }
  return response
}

async function store(request, response) {
  const cache = await caches.open(ASSETS_CACHE)
  await cache.put(request, response)
  await trimCache(cache)
}

async function trimCache(cache) {
  const keys = await cache.keys()
  const excess = keys.length - MAX_ASSET_ENTRIES
  // keys() rend les entrees dans l'ordre d'insertion : les plus anciennes d'abord.
  for (let i = 0; i < excess; i += 1) await cache.delete(keys[i])
}
