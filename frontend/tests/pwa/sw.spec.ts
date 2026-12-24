import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * Le vrai public/sw.js (roadmap etape 23), execute dans un faux scope de
 * service worker : self, caches, fetch et Request sont des doublures. On
 * verifie ce qui passe par le cache et ce qui n'y passe jamais.
 */
const ORIGIN = 'https://lfdc.test'
const source = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8')
const VERSION = /const CACHE_VERSION = '([^']+)'/.exec(source)?.[1] ?? 'missing'
const SHELL = `lfdc-shell-${VERSION}`
const ASSETS = `lfdc-assets-${VERSION}`

type Listener = (event: never) => void

function urlOf(input: string | { url: string }) {
  return new URL(typeof input === 'string' ? input : input.url, ORIGIN).href
}

class FakeRequest {
  url: string
  method: string
  mode: string
  constructor(input: string, init: { method?: string; mode?: string } = {}) {
    this.url = new URL(input, ORIGIN).href
    this.method = init.method ?? 'GET'
    this.mode = init.mode ?? 'cors'
  }
}

class FakeCache {
  store = new Map<string, Response>()
  match(request: string | { url: string }) {
    return Promise.resolve(this.store.get(urlOf(request))?.clone())
  }
  put(request: string | { url: string }, response: Response) {
    this.store.set(urlOf(request), response)
    return Promise.resolve()
  }
  keys() {
    return Promise.resolve([...this.store.keys()].map((url) => new FakeRequest(url)))
  }
  delete(request: string | { url: string }) {
    return Promise.resolve(this.store.delete(urlOf(request)))
  }
  async addAll(requests: Array<{ url: string }>) {
    for (const request of requests) await this.put(request, await fetchMock(request))
  }
}

const fetchMock = vi.fn<(request: unknown) => Promise<Response>>()
let cacheStorage: Map<string, FakeCache>
let listeners: Record<string, Listener>
let claimed: boolean
// self.navigator.onLine du faux scope, modifiable par test.
let scopeNavigator: { onLine: boolean }

const caches = {
  open: (name: string) => {
    if (!cacheStorage.has(name)) cacheStorage.set(name, new FakeCache())
    return Promise.resolve(cacheStorage.get(name)!)
  },
  keys: () => Promise.resolve([...cacheStorage.keys()]),
  delete: (name: string) => Promise.resolve(cacheStorage.delete(name)),
  match: async (request: string | { url: string }) => {
    for (const cache of cacheStorage.values()) {
      const hit = await cache.match(request)
      if (hit) return hit
    }
    return undefined
  },
}

function okResponse(body = 'ok', { status = 200, redirected = false } = {}) {
  // type 'basic' : reponse de meme origine (Response construite = 'default').
  const response = new Response(body, { status })
  Object.defineProperty(response, 'type', { value: 'basic' })
  Object.defineProperty(response, 'redirected', { value: redirected })
  return response
}

function boot() {
  cacheStorage = new Map()
  listeners = {}
  claimed = false
  scopeNavigator = { onLine: true }
  const self = {
    location: new URL(ORIGIN),
    navigator: scopeNavigator,
    addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
    clients: { claim: () => Promise.resolve((claimed = true)) },
  }
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const run = new Function('self', 'caches', 'fetch', 'Request', source) as (
    ...scope: unknown[]
  ) => void
  run(self, caches, fetchMock, FakeRequest)
}

async function lifecycle(type: 'install' | 'activate') {
  let pending: Promise<unknown> = Promise.resolve()
  listeners[type]!({ waitUntil: (p: Promise<unknown>) => (pending = p) } as never)
  await pending
}

// Renvoie la reponse du service worker, ou null s'il laisse passer la
// requete au navigateur (pas de respondWith). Attend ensuite les taches de
// fond (waitUntil), comme le navigateur garde le worker en vie pour elles.
async function dispatchFetch(path: string, init: { method?: string; mode?: string } = {}) {
  const responded: { promise: Promise<Response> | null } = { promise: null }
  const background: Array<Promise<unknown>> = []
  listeners.fetch!({
    request: new FakeRequest(path, init),
    respondWith: (p: Promise<Response>) => (responded.promise = p),
    waitUntil: (p: Promise<unknown>) => background.push(p),
  } as never)
  const response = responded.promise ? await responded.promise : null
  await Promise.all(background)
  return response
}

beforeEach(async () => {
  fetchMock.mockReset()
  fetchMock.mockImplementation(() => Promise.resolve(okResponse()))
  boot()
  await lifecycle('install')
})

describe('sw.js : installation et activation', () => {
  it('precache la page hors ligne, son icone et les deux polices', () => {
    const urls = [...cacheStorage.values()].flatMap((cache) => [...cache.store.keys()])
    expect(urls).toEqual([
      `${ORIGIN}/offline.html`,
      `${ORIGIN}/icons/icon-192.png`,
      `${ORIGIN}/fonts/dancing-script/DancingScript-Variable.woff2`,
      `${ORIGIN}/fonts/playfair-display/PlayfairDisplay-Variable.woff2`,
    ])
  })

  it('supprime les caches lfdc- d une autre version, garde les autres, puis prend le controle', async () => {
    await caches.open('lfdc-shell-v0-old')
    await caches.open('lfdc-assets-v0-old')
    await caches.open('other-app')
    await lifecycle('activate')
    expect([...cacheStorage.keys()].sort()).toEqual([SHELL, 'other-app'])
    expect(claimed).toBe(true)
  })

  it('aucun skipWaiting force', () => {
    expect(source).not.toMatch(/self\.skipWaiting/)
  })
})

describe('sw.js : ce qui ne passe jamais par le cache', () => {
  it.each([
    ['/api/user/list', 'GET'],
    ['/api/covers/0b1c.webp', 'GET'],
    ['/api', 'GET'],
    ['/api/user/list/1/progress', 'PATCH'],
    ['/_nuxt/entry.abc.js', 'POST'],
  ])('%s (%s) : laisse au reseau, rien en cache', async (path, method) => {
    fetchMock.mockClear()
    expect(await dispatchFetch(path, { method })).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(cacheStorage.has(ASSETS)).toBe(false)
  })

  it('une navigation vers /api reste hors du service worker', async () => {
    expect(await dispatchFetch('/api/user/export', { mode: 'navigate' })).toBeNull()
  })

  it('autre origine : laissee au reseau', async () => {
    expect(await dispatchFetch('https://cdn.example.com/cover.jpg')).toBeNull()
  })

  it('une page HTML n est jamais mise en cache', async () => {
    fetchMock.mockClear()
    expect(await dispatchFetch('/liste', { mode: 'navigate' })).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(cacheStorage.has(ASSETS)).toBe(false)
  })
})

describe('sw.js : navigations', () => {
  it('en ligne : aucune reponse, le navigateur gere la requete (invite Basic Auth native)', async () => {
    fetchMock.mockClear()
    expect(await dispatchFetch('/liste', { mode: 'navigate' })).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('hors ligne (navigator.onLine faux) : page hors ligne depuis le cache, sans reseau', async () => {
    fetchMock.mockResolvedValue(okResponse('<p>Pas de connexion</p>'))
    boot()
    await lifecycle('install')
    fetchMock.mockClear()
    scopeNavigator.onLine = false
    const response = await dispatchFetch('/liste?statut=reading', { mode: 'navigate' })
    expect(await response?.text()).toBe('<p>Pas de connexion</p>')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('hors ligne sans page en cache : 503 texte', async () => {
    cacheStorage.clear()
    scopeNavigator.onLine = false
    const response = await dispatchFetch('/liste', { mode: 'navigate' })
    expect(response?.status).toBe(503)
  })
})

describe('sw.js : assets en cache-first', () => {
  it('/_nuxt/ : premier appel au reseau, puis servi depuis le cache', async () => {
    fetchMock.mockClear()
    fetchMock.mockResolvedValueOnce(okResponse('chunk'))
    expect(await (await dispatchFetch('/_nuxt/entry.abc.js'))?.text()).toBe('chunk')
    expect(await (await dispatchFetch('/_nuxt/entry.abc.js'))?.text()).toBe('chunk')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('ne garde pas une reponse en erreur', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }))
    expect((await dispatchFetch('/_nuxt/missing.js'))?.status).toBe(404)
    expect(cacheStorage.get(ASSETS)?.store.size ?? 0).toBe(0)
  })

  it('ne garde ni une reponse partielle (206) ni une redirection', async () => {
    fetchMock.mockResolvedValueOnce(okResponse('part', { status: 206 }))
    expect((await dispatchFetch('/fonts/partial.woff2'))?.status).toBe(206)
    fetchMock.mockResolvedValueOnce(okResponse('moved', { redirected: true }))
    expect(await (await dispatchFetch('/icons/moved.png'))?.text()).toBe('moved')
    expect(cacheStorage.get(ASSETS)?.store.size ?? 0).toBe(0)
  })

  it('un echec de mise en cache ne casse pas la reponse', async () => {
    const assets = await caches.open(ASSETS)
    assets.put = () => Promise.reject(new DOMException('Quota exceeded', 'QuotaExceededError'))
    fetchMock.mockResolvedValueOnce(okResponse('chunk'))
    const response = await dispatchFetch('/_nuxt/entry.def.js')
    expect(response?.status).toBe(200)
    expect(await response?.text()).toBe('chunk')
  })

  it('borne le cache des assets en supprimant les plus anciens', async () => {
    for (let i = 0; i < 125; i += 1) await dispatchFetch(`/_nuxt/chunk-${String(i)}.js`)
    const keys = [...cacheStorage.get(ASSETS)!.store.keys()]
    expect(keys).toHaveLength(120)
    expect(keys[0]).toBe(`${ORIGIN}/_nuxt/chunk-5.js`)
  })
})
