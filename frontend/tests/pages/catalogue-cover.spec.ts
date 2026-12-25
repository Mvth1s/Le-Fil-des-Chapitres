import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import NewPage from '~/pages/catalogue/new.vue'
import EditPage from '~/pages/catalogue/[id]/edit.vue'
import WebtoonForm from '~/components/WebtoonForm.vue'
import type { VueWrapper } from '@vue/test-utils'
import type { MockInstance } from 'vitest'
import type { Webtoon, WebtoonCoverChange, WebtoonFormPayload } from '~/types/webtoon'

/*
 * Couverture envoyee (roadmap etape 21) : le fichier part APRES
 * l'enregistrement du webtoon, par POST /api/webtoons/:id/cover.
 * $fetch remplace (appels du formulaire), useFetch servi par registerEndpoint.
 */
const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
mockNuxtImport('$fetch', () => fetchMock)

const WEBTOON: Webtoon = {
  id: '6a1f1c0e-2b7d-4c8e-9f3a-1d2e3f4a5b6c',
  title: 'Titre',
  author: 'Auteur',
  coverUrl: null,
  chaptersTotal: null,
  publicationStatus: 'ongoing',
  releaseDay: null,
  releaseFrequency: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  genres: [],
  alternativeTitles: [],
}

// Reponses par "METHODE url" ; les GET de useFetch (montage) passent aussi
// par $fetch : genres et fiche.
type Handler = () => unknown
let handlers: Record<string, Handler> = {}
function respond(url: string, options?: { method?: string }) {
  const key = `${options?.method ?? 'GET'} ${url}`
  const handler = handlers[key]
  if (!handler) {
    if (url === '/api/genres') return Promise.resolve([])
    if (key === 'POST /api/user/list') return Promise.resolve({})
    if (url === `/api/webtoons/${WEBTOON.id}`) return Promise.resolve(WEBTOON)
    return Promise.reject(new Error(`unexpected ${key}`))
  }
  try {
    return Promise.resolve(handler())
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)))
  }
}

/** Appels de l'action (hors chargement de la page). */
function actionCalls() {
  return fetchMock.mock.calls.filter(
    ([, options]) => (options as { method?: string } | undefined)?.method
  )
}

const PAYLOAD: WebtoonFormPayload = {
  title: 'Titre',
  author: 'Auteur',
  publicationStatus: 'ongoing',
  releaseDay: null,
  releaseFrequency: null,
  genreIds: [],
  alternativeTitles: [],
}

const FILE = new File([new Uint8Array(10)], 'c.png', { type: 'image/png' })

function httpError(statusCode: number) {
  return Object.assign(new Error('HTTP'), { statusCode, data: {} })
}

// Le type du SFC n'est pas resolu par typescript-eslint : on type le wrapper.
async function mountPage(page: Parameters<typeof mountSuspended>[0], route?: string) {
  return (await mountSuspended(page, route ? { route } : {})) as VueWrapper
}

// Formulaire enfant, type minimal commun a ESLint (SFC non resolu) et vue-tsc.
interface FormHandle {
  vm: { $emit: (event: string, ...args: unknown[]) => void }
  props: (name: string) => unknown
}
function formOf(wrapper: VueWrapper) {
  return wrapper.getComponent(WebtoonForm) as unknown as FormHandle
}

async function submit(wrapper: VueWrapper, cover: WebtoonCoverChange) {
  formOf(wrapper).vm.$emit('submit', PAYLOAD, cover)
  await flushPromises()
}

let push: MockInstance

beforeEach(() => {
  fetchMock.mockReset()
  handlers = {}
  fetchMock.mockImplementation(respond)
  useToast().toasts.value = []
  push = vi.spyOn(useRouter(), 'push').mockResolvedValue(undefined)
})

afterEach(() => {
  push.mockRestore()
})

describe('Ajout d un webtoon avec un fichier de couverture', () => {
  it('cree le webtoon puis envoie le fichier en multipart', async () => {
    handlers['POST /api/webtoons'] = () => ({ id: WEBTOON.id })
    handlers[`POST /api/webtoons/${WEBTOON.id}/cover`] = () => WEBTOON
    const wrapper = await mountPage(NewPage, '/catalogue/new?manuel=1')
    await submit(wrapper, { file: FILE, remove: false })

    const calls = actionCalls()
    expect(calls).toHaveLength(3)
    expect(calls[0]![0]).toBe('/api/webtoons')
    expect(calls[2]![0]).toBe('/api/user/list')
    const [url, options] = calls[1]! as [string, { method: string; body: FormData }]
    expect(url).toBe(`/api/webtoons/${WEBTOON.id}/cover`)
    expect(options.method).toBe('POST')
    expect(options.body).toBeInstanceOf(FormData)
    expect(options.body.get('cover')).toBeInstanceOf(File)
    expect(push).toHaveBeenCalledWith(`/catalogue/${WEBTOON.id}`)
  })

  it('envoi refuse : webtoon garde, message clair, direction la fiche', async () => {
    handlers['POST /api/webtoons'] = () => ({ id: WEBTOON.id })
    handlers[`POST /api/webtoons/${WEBTOON.id}/cover`] = () => {
      throw httpError(422)
    }
    const wrapper = await mountPage(NewPage, '/catalogue/new?manuel=1')
    await submit(wrapper, { file: FILE, remove: false })

    const toasts = useToast().toasts.value
    expect(toasts).toHaveLength(1)
    expect(toasts[0]!.type).toBe('error')
    expect(toasts[0]!.message).toContain('Webtoon ajouté')
    expect(toasts[0]!.message).toContain("n'est pas une image valide")
    expect(push).toHaveBeenCalledWith(`/catalogue/${WEBTOON.id}`)
  })

  it('sans fichier : aucun envoi de couverture', async () => {
    handlers['POST /api/webtoons'] = () => ({ id: WEBTOON.id })
    const wrapper = await mountPage(NewPage, '/catalogue/new?manuel=1')
    await submit(wrapper, { file: null, remove: false })
    expect(actionCalls().map(([url]) => url as string)).toEqual(['/api/webtoons', '/api/user/list'])
  })
})

describe('Modification d un webtoon : couverture', () => {
  it('envoi refuse (413) : reste sur la page, erreur sous le selecteur', async () => {
    handlers[`PUT /api/webtoons/${WEBTOON.id}`] = () => WEBTOON
    handlers[`POST /api/webtoons/${WEBTOON.id}/cover`] = () => {
      throw httpError(413)
    }
    const wrapper = await mountPage(EditPage, `/catalogue/${WEBTOON.id}/edit`)
    await submit(wrapper, { file: FILE, remove: false })

    expect(actionCalls().map(([, options]) => (options as { method: string }).method)).toEqual([
      'PUT',
      'POST',
    ])
    expect(push).not.toHaveBeenCalled()
    expect(formOf(wrapper).props('errors')).toEqual({
      cover: 'Ce fichier dépasse la taille maximale (4 Mo).',
    })
  })

  it('retrait demande : DELETE de la couverture apres la fiche', async () => {
    handlers[`PUT /api/webtoons/${WEBTOON.id}`] = () => WEBTOON
    handlers[`DELETE /api/webtoons/${WEBTOON.id}/cover`] = () => undefined
    const wrapper = await mountPage(EditPage, `/catalogue/${WEBTOON.id}/edit`)
    await submit(wrapper, { file: null, remove: true })

    expect(actionCalls()[1]).toEqual([
      `/api/webtoons/${WEBTOON.id}/cover`,
      { method: 'DELETE' },
    ])
    expect(push).toHaveBeenCalledWith(`/catalogue/${WEBTOON.id}`)
  })
})

describe('Ajout depuis une fiche trouvee', () => {
  const LOOKUP = {
    title: 'Trouvé',
    author: 'Autrice',
    coverUrl: null,
    publicationStatus: 'ongoing',
    mangaupdatesId: 'abc1234',
    genres: [],
    duplicates: [],
  }
  const clickAdd = async (wrapper: VueWrapper) => {
    const button = wrapper.findAll('button').find((b) => b.text() === 'Ajouter au catalogue')
    await button!.trigger('click')
    await flushPromises()
  }

  it('ajoute la fiche telle quelle, puis a la liste avec le lien personnel', async () => {
    handlers['GET /api/catalogue-lookup/abc1234'] = () => LOOKUP
    handlers['POST /api/webtoons'] = () => ({ id: WEBTOON.id })
    const wrapper = await mountPage(NewPage, '/catalogue/new?source=abc1234')
    await flushPromises()
    expect(wrapper.get('#preview-title').text()).toBe('Trouvé')

    // Lien incomplet : rien n'est envoye.
    await wrapper.get('input[type="url"]').setValue('exemple.fr')
    await clickAdd(wrapper)
    expect(actionCalls()).toHaveLength(0)
    expect(wrapper.text()).toContain('commence par https://')

    await wrapper.get('input[type="url"]').setValue('https://exemple.fr/1')
    await clickAdd(wrapper)
    expect(actionCalls()).toMatchObject([
      ['/api/webtoons', { body: { title: 'Trouvé', mangaupdatesId: 'abc1234', genreIds: [] } }],
      [
        '/api/user/list',
        {
          body: {
            webtoonId: WEBTOON.id,
            status: 'plan_to_read',
            personalLink: 'https://exemple.fr/1',
          },
        },
      ],
    ])
    expect(push).toHaveBeenCalledWith(`/catalogue/${WEBTOON.id}`)
  })

  it('refus du serveur : le formulaire s ouvre sur le champ en cause', async () => {
    handlers['GET /api/catalogue-lookup/abc1234'] = () => LOOKUP
    handlers['POST /api/webtoons'] = () => {
      throw Object.assign(new Error('422'), {
        statusCode: 422,
        data: { errors: [{ field: 'title', message: 'Déjà pris.' }] },
      })
    }
    const wrapper = await mountPage(NewPage, '/catalogue/new?source=abc1234')
    await flushPromises()
    await clickAdd(wrapper)
    expect(formOf(wrapper).props('initialValue')).toMatchObject({ title: 'Trouvé' })
    expect(formOf(wrapper).props('errors')).toHaveProperty('title')
  })
})

describe('Enregistrement refuse sans champ en cause (502, 504, 500)', () => {
  it.each([
    ['creation', NewPage, '/catalogue/new?manuel=1', 'POST /api/webtoons'],
    ['modification', EditPage, `/catalogue/${WEBTOON.id}/edit`, `PUT /api/webtoons/${WEBTOON.id}`],
  ])('%s : un message le dit', async (_name, page, route, call) => {
    handlers[call] = () => {
      throw httpError(502)
    }
    const wrapper = await mountPage(page, route)
    await submit(wrapper, { file: null, remove: false })

    expect(useToast().toasts.value.map((toast) => toast.message)).toEqual([
      "L'enregistrement a échoué. Réessaie dans un instant.",
    ])
  })
})
