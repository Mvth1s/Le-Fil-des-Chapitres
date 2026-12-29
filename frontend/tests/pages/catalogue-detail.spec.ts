import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import DetailPage from '~/pages/catalogue/[id]/index.vue'
import type { Webtoon } from '~/types/webtoon'
import type { UserWebtoon, UserWebtoonStatus } from '~/types/user-webtoon'
import { TEST_USER } from '../setup'

const WEBTOON: Webtoon = {
  id: 'webtoon-1',
  title: 'Solo Leveling',
  author: 'Chugong',
  coverUrl: null,
  chaptersTotal: 10,
  publicationStatus: 'ongoing',
  releaseDay: null,
  releaseFrequency: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  genres: [],
}

function makeEntry(status: UserWebtoonStatus, chaptersRead: number, rating: number | null = null): UserWebtoon {
  return {
    id: 'entry-1',
    userId: 'user-1',
    webtoonId: WEBTOON.id,
    status,
    chaptersRead,
    rating,
    comment: null,
    personalLink: null,
    startedAt: null,
    finishedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    newChapterLikely: false,
    tags: [],
    webtoon: WEBTOON,
  }
}

// Donnees servies par le faux useFetch et faux $fetch (vi.hoisted : la
// fabrique de mockNuxtImport est remontee en tete de fichier).
const { state, fetchMock, refreshNuxtDataMock } = vi.hoisted(() => ({
  state: {
    webtoon: null as Webtoon | null,
    webtoonError: null as { statusCode: number } | null,
    list: [] as UserWebtoon[],
  },
  fetchMock: vi.fn(),
  refreshNuxtDataMock: vi.fn(),
}))

mockNuxtImport('useFetch', () => (url: string) =>
  Promise.resolve(
    url.endsWith('/user/list')
      ? { data: ref(state.list), pending: ref(false), error: ref(null), refresh: vi.fn() }
      : url.endsWith('/user/tags')
        ? { data: ref([]), pending: ref(false), error: ref(null), refresh: vi.fn() }
        : {
          data: ref(state.webtoonError ? null : state.webtoon),
          pending: ref(false),
          error: ref(state.webtoonError),
          refresh: vi.fn(),
        }
  )
)
mockNuxtImport('$fetch', () => fetchMock)
mockNuxtImport('refreshNuxtData', () => refreshNuxtDataMock)

beforeEach(() => {
  state.webtoon = WEBTOON
  state.webtoonError = null
  state.list = []
  fetchMock.mockReset()
  refreshNuxtDataMock.mockReset()
  useToast().toasts.value = []
})

afterEach(() => {
  document.body.innerHTML = ''
})

// ReadingHistory fait son propre $fetch au montage : il est remplace par un
// stub ici (teste a part dans tests/components/ReadingHistory.spec.ts) pour
// que fetchMock ne voie que les appels de la page.
function mountPage() {
  return mountSuspended(DetailPage, {
    route: '/catalogue/webtoon-1',
    attachTo: document.body,
    global: { stubs: { ReadingHistory: true, SimilarWebtoons: true } },
  })
}

function plusButton(wrapper: VueWrapper) {
  return wrapper.find('button.my-list__plus')
}

describe('page detail : bouton +1 chapitre', () => {
  it('visible si reading et chaptersRead < total', async () => {
    state.list = [makeEntry('reading', 5)]
    const wrapper = await mountPage()
    expect(plusButton(wrapper).text()).toBe('+1 chapitre')
  })

  it.each([
    ['completed', makeEntry('completed', 5)],
    ['on_hold', makeEntry('on_hold', 5)],
    ['plan_to_read', makeEntry('plan_to_read', 0)],
  ])('absent : %s', async (_label, entry) => {
    state.list = [entry]
    const wrapper = await mountPage()
    expect(plusButton(wrapper).exists()).toBe(false)
  })

  it('serie terminee au total : absent', async () => {
    state.webtoon = { ...WEBTOON, publicationStatus: 'finished' }
    state.list = [makeEntry('reading', 10)]
    const wrapper = await mountPage()
    expect(plusButton(wrapper).exists()).toBe(false)
  })

  it('serie en cours au-dela des chapitres parus : +1 et "(10 parus)"', async () => {
    state.list = [makeEntry('reading', 12)]
    const wrapper = await mountPage()
    expect(plusButton(wrapper).exists()).toBe(true)
    expect(wrapper.get('.my-list__chapters').text()).toBe('Ch. 12 (10 parus), lu en FR')
  })

  it('clic : PATCH /api/user/list/:id/progress avec chaptersRead + 1', async () => {
    state.list = [makeEntry('reading', 5)]
    fetchMock.mockResolvedValue(makeEntry('reading', 6))
    const wrapper = await mountPage()
    await plusButton(wrapper).trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/user/list/entry-1/progress', {
      method: 'PATCH',
      body: { increment: true },
    })
    expect(wrapper.get('.my-list__chapters').text()).toBe('Ch. 6 / 10, lu en FR')
  })

  it('passage a completed : le bouton disparait, focus sur le titre du bloc', async () => {
    state.list = [makeEntry('reading', 9)]
    fetchMock.mockResolvedValue(makeEntry('completed', 10))
    const wrapper = await mountPage()
    await plusButton(wrapper).trigger('click')
    await flushPromises()

    expect(plusButton(wrapper).exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('#my-list-title').element)
  })
})

describe('page detail : modification sur place', () => {
  it('formulaire rempli, sans modale ni bouton Annuler', async () => {
    state.list = [makeEntry('reading', 5, 8)]
    const wrapper = await mountPage()
    const form = wrapper.get('.my-list form')
    expect(form.findAll<HTMLInputElement>('input[type="number"]').map((i) => i.element.value)).toEqual(['5', '8'])
    expect(form.findAll('button').map((b) => b.text())).toEqual(['Retirer de ma liste', 'Enregistrer'])
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('Enregistrer envoie le PUT, le bloc suit la reponse', async () => {
    state.list = [makeEntry('reading', 5)]
    fetchMock.mockResolvedValue({ ...makeEntry('completed', 10), finishedAt: '2026-12-24' })
    const wrapper = await mountPage()
    await wrapper.findAll('.my-list input[type="number"]')[0]!.setValue('10')
    await wrapper.get('.my-list form').trigger('submit')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/user/list/entry-1', {
      method: 'PUT',
      body: expect.objectContaining({ status: 'reading', chaptersRead: 10 }) as object,
    })
    expect(wrapper.get('.my-list__summary').text()).toContain('Ch. 10 / 10')
    // Valeurs ajustees par le serveur, reprises dans le formulaire.
    expect(wrapper.get<HTMLSelectElement>('.my-list select').element.value).toBe('completed')
    expect(wrapper.findAll<HTMLInputElement>('.my-list input[type="date"]')[1]!.element.value).toBe('2026-12-24')
  })

  it('+1 : le nombre suit, une note en cours de saisie est gardee', async () => {
    state.list = [makeEntry('reading', 5)]
    fetchMock.mockResolvedValue(makeEntry('reading', 6))
    const wrapper = await mountPage()
    const numbers = wrapper.findAll<HTMLInputElement>('.my-list input[type="number"]')
    await numbers[1]!.setValue('9')
    await plusButton(wrapper).trigger('click')
    await flushPromises()
    expect(numbers.map((input) => input.element.value)).toEqual(['6', '9'])
  })

  it('Retirer : confirmation, DELETE, puis formulaire d ajout', async () => {
    state.list = [makeEntry('reading', 5)]
    fetchMock.mockResolvedValue(undefined)
    const wrapper = await mountPage()
    await wrapper.findAll('.my-list button').find((b) => b.text() === 'Retirer de ma liste')!.trigger('click')
    await flushPromises()
    expect(fetchMock).not.toHaveBeenCalled()
    Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"] button'))
      .find((b) => b.textContent.trim() === 'Retirer')!
      .click()
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/user/list/entry-1', { method: 'DELETE' })
    expect(wrapper.text()).toContain('Ajouter à ma liste')
  })
})

describe('page detail : etats d erreur', () => {
  // 404 : page d'erreur du site, voir e2e/error-pages.spec.ts.
  it('autre erreur : message generique et bouton Reessayer', async () => {
    state.webtoonError = { statusCode: 500 }
    const wrapper = await mountPage()
    const box = wrapper.get('.error-box')
    expect(box.text()).toContain('Impossible de charger cette fiche pour le moment.')
    expect(box.get('button').text()).toBe('Réessayer')
  })
})

describe('page detail : historique de lecture', () => {
  it('affiche l historique de l entree quand le titre est dans la liste', async () => {
    state.list = [makeEntry('reading', 5)]
    const wrapper = await mountPage()
    const history = wrapper.findComponent({ name: 'ReadingHistory' })
    expect(history.exists()).toBe(true)
    expect(history.props()).toEqual({ entryId: 'entry-1', chaptersRead: 5 })
  })

  it('absent quand le titre n est pas dans la liste', async () => {
    const wrapper = await mountPage()
    expect(wrapper.findComponent({ name: 'ReadingHistory' }).exists()).toBe(false)
  })
})

describe('page detail : titres alternatifs', () => {
  it('affiche les titres alternatifs avec leur langue', async () => {
    state.webtoon = {
      ...WEBTOON,
      alternativeTitles: [
        {
          id: 'alt-1',
          webtoonId: WEBTOON.id,
          title: '나 혼자만 레벨업',
          language: 'ko',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'alt-2',
          webtoonId: WEBTOON.id,
          title: 'Only I Level Up',
          language: 'other',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    }
    const wrapper = await mountPage()
    const section = wrapper.get('section[aria-labelledby="alt-titles-title"]')
    expect(section.get('h2').text()).toBe('Autres titres')
    const items = section.findAll('li')
    expect(items.map((item) => item.text())).toEqual([
      '나 혼자만 레벨업 (Coréen)',
      'Only I Level Up',
    ])
    expect(items[0]!.get('span').attributes('lang')).toBe('ko')
    expect(items[1]!.get('span').attributes('lang')).toBeUndefined()
  })

  it('pas de section sans titre alternatif', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('section[aria-labelledby="alt-titles-title"]').exists()).toBe(false)
  })
})

// Roadmap etape 17 : statut de publication et rythme sur la fiche.
describe('page detail : parution', () => {
  it('serie en cours hebdomadaire : statut, rythme et chapitres parus', async () => {
    state.webtoon = { ...WEBTOON, releaseDay: 1, releaseFrequency: 'weekly' }
    const wrapper = await mountPage()
    const meta = wrapper.get('.detail__meta').text()
    expect(meta).toContain('En cours de parution')
    expect(meta).toContain('Hebdomadaire, le mardi')
    expect(meta).toContain('10 chapitres parus')
  })

  it('serie terminee sans rythme : chapitres au total, pas de ligne de rythme', async () => {
    state.webtoon = { ...WEBTOON, publicationStatus: 'finished' }
    const wrapper = await mountPage()
    const meta = wrapper.get('.detail__publication').text()
    expect(meta).toBe('Terminée')
    expect(wrapper.get('.detail__meta').text()).toContain('10 chapitres au total')
  })
})

describe('page detail : suppression (corbeille)', () => {
  function confirmButton() {
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
    const button = Array.from(dialog?.querySelectorAll<HTMLElement>('button') ?? []).find(
      (b) => b.textContent.trim() === 'Supprimer'
    )
    if (!button) throw new Error('bouton de confirmation introuvable')
    return button
  }

  it('la confirmation annonce la corbeille et la duree de conservation', async () => {
    const wrapper = await mountPage()
    await wrapper.findAll('button').find((b) => b.text() === 'Supprimer')!.trigger('click')
    await flushPromises()
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain('déplacé dans la corbeille')
    expect(dialog?.textContent).toContain('date de suppression définitive')
  })

  it('DELETE puis toast "Déplacé dans la corbeille." avec Annuler qui restaure', async () => {
    fetchMock.mockResolvedValue(undefined)
    const wrapper = await mountPage()
    await wrapper.findAll('button').find((b) => b.text() === 'Supprimer')!.trigger('click')
    await flushPromises()
    confirmButton().click()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/webtoons/webtoon-1', { method: 'DELETE' })
    const { toasts, runAction } = useToast()
    const toast = toasts.value.find((t) => t.message === 'Déplacé dans la corbeille.')
    expect(toast?.actionLabel).toBe('Annuler')

    await runAction(toast!.id)
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/webtoons/webtoon-1/restore', { method: 'POST' })
    expect(refreshNuxtDataMock).toHaveBeenCalledWith(['user-list'])
    expect(toasts.value.map((t) => t.message)).toContain('Solo Leveling a été restauré.')
  })

  it('echec du DELETE : toast d erreur, pas de toast de corbeille', async () => {
    fetchMock.mockRejectedValueOnce(new Error('reseau'))
    const wrapper = await mountPage()
    await wrapper.findAll('button').find((b) => b.text() === 'Supprimer')!.trigger('click')
    await flushPromises()
    confirmButton().click()
    await flushPromises()

    const messages = useToast().toasts.value.map((t) => t.message)
    expect(messages).not.toContain('Déplacé dans la corbeille.')
    expect(useToast().toasts.value.some((t) => t.type === 'error')).toBe(true)
  })
})

describe('page detail : actions reservees a l administrateur (roadmap etape 25)', () => {
  function actionLabels(wrapper: VueWrapper) {
    return wrapper
      .findAll('a, button')
      .map((element) => element.text())
      .filter((label) => label === 'Modifier' || label === 'Supprimer')
  }

  it('admin : Modifier et Supprimer visibles', async () => {
    const wrapper = await mountPage()
    expect(actionLabels(wrapper)).toEqual(['Modifier', 'Supprimer'])
  })

  it('compte non admin : ni Modifier ni Supprimer, la liste reste utilisable', async () => {
    useState('auth-user').value = { ...TEST_USER, role: 'user' }
    const wrapper = await mountPage()
    expect(actionLabels(wrapper)).toEqual([])
    expect(wrapper.find('a[href="/catalogue/webtoon-1/edit"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Ajouter à ma liste')
  })

  it('suppression refusee par le backend (403) : toast dedie', async () => {
    fetchMock.mockRejectedValueOnce({ statusCode: 403 })
    const wrapper = await mountPage()
    await wrapper.findAll('button').find((b) => b.text() === 'Supprimer')!.trigger('click')
    await flushPromises()
    const confirm = Array.from(
      document.querySelectorAll<HTMLElement>('[role="dialog"] button')
    ).find((b) => b.textContent.trim() === 'Supprimer')!
    confirm.click()
    await flushPromises()

    expect(useToast().toasts.value).toEqual([
      expect.objectContaining({ type: 'error', message: "Action réservée à l'administrateur." }),
    ])
  })
})

describe('fiche : visiteur sans session', () => {
  it('invite a se connecter, sans formulaire ni action', async () => {
    useState('auth-user').value = null
    state.webtoon = WEBTOON
    state.webtoonError = null
    state.list = []
    const wrapper = await mountSuspended(DetailPage, {
      route: '/catalogue/webtoon-1',
      global: { stubs: { SimilarWebtoons: true } },
    })

    expect(wrapper.text()).toContain('Solo Leveling')
    expect(wrapper.text()).toContain('Connecte-toi pour ouvrir les liens de lecture')
    expect(wrapper.text()).not.toContain('Ajouter à ma liste')
    expect(wrapper.text()).not.toContain('Modifier')
    const login = wrapper.findAll('a').find((link) => link.text() === 'Se connecter')
    expect(decodeURIComponent(login!.attributes('href')!)).toBe(
      '/connexion?redirect=/catalogue/webtoon-1'
    )
  })
})

describe('page detail : informations et liens', () => {
  it('affiche les informations connues et les liens dans l ordre', async () => {
    state.webtoon = {
      ...WEBTOON,
      artist: 'Dessinateur',
      originCountry: 'KR',
      releaseStart: '2019',
      latestChapterFr: 30,
      latestChapterEn: null,
      links: [
        { url: 'https://www.a.test/vf', language: 'fr' },
        { url: 'https://b.test/en', language: 'en' },
      ],
    }
    const wrapper = await mountPage()
    expect(wrapper.findAll('.detail__facts > div').map((item) => item.text())).toEqual([
      'ArtisteDessinateur',
      'PaysCorée du Sud',
      'PublicationDepuis 2019',
      'Dernier chapitre en français30',
    ])
    expect(wrapper.findAll('.detail__links a').map((item) => item.text())).toEqual([
      'a.test (Français)',
      'b.test (Anglais)',
    ])
  })
})

describe('page detail : ordre des blocs', () => {
  it('titres, informations, genres, resume, lire, puis ma liste', async () => {
    state.webtoon = {
      ...WEBTOON,
      artist: 'Dessinateur',
      genres: [{ id: 'g1', name: 'Action', slug: 'action', kind: 'genre' }],
      links: [{ url: 'https://www.webtoons.com/fr/a/b/list?title_no=1', language: 'fr' }],
      alternativeTitles: [
        {
          id: 'alt-1',
          webtoonId: WEBTOON.id,
          title: 'Only I Level Up',
          language: 'en',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    }
    const html = (await mountPage()).html()
    const positions = [
      'alt-titles-title',
      'detail__meta',
      'detail__facts',
      'detail__genres',
      'links-title',
      'my-list-title',
    ].map((marker) => html.indexOf(marker))
    expect(positions).not.toContain(-1)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })
})
