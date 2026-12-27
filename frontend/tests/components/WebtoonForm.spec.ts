import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import WebtoonForm from '~/components/WebtoonForm.vue'
import AppCover from '~/components/AppCover.vue'
import type { Genre, Webtoon } from '~/types/webtoon'

// $fetch (verification de doublon) : auto-import remplace, aucune requete.
const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
mockNuxtImport('$fetch', () => fetchMock)

const GENRES: Genre[] = [
  { id: 'genre-action', name: 'Action', slug: 'action', kind: 'genre' },
  { id: 'genre-romance', name: 'Romance', slug: 'romance', kind: 'genre' },
]

// Le type du SFC n'est pas resolu par typescript-eslint : on type le wrapper.
// attachTo : necessaire pour verifier le focus (document.activeElement).
function mountForm(
  props: Record<string, unknown> = {},
  options: { attachTo?: HTMLElement } = {}
): VueWrapper {
  return mount(WebtoonForm, {
    props: { genres: GENRES, submitLabel: 'Enregistrer', ...props },
    ...options,
  }) as VueWrapper
}

/** Champ de saisie par son libelle : l'ordre du formulaire peut changer. */
function field(wrapper: VueWrapper, label: string) {
  const input = wrapper
    .findAll('.app-input')
    .find((item) => item.get('label').text() === label)
  if (!input) throw new Error(`champ introuvable : ${label}`)
  return input.get('input')
}

function coverInput(wrapper: VueWrapper) {
  return field(wrapper, 'URL de la couverture')
}

function previewSrc(wrapper: VueWrapper) {
  const image = wrapper.find('.app-cover__img')
  return image.exists() ? image.attributes('src') : null
}

// Saisie puis attente du debounce (300 ms).
async function typeCover(wrapper: VueWrapper, value: string) {
  await coverInput(wrapper).setValue(value)
  vi.advanceTimersByTime(300)
  await nextTick()
}

function warning(wrapper: VueWrapper) {
  return wrapper.find('[role="status"] .webtoon-form__warning')
}

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue([])
})

// Chaque formulaire est demonte apres son test : sans cela, une saisie
// faite en temps reel laisse une minuterie de verification de doublon
// (300 ms) qui appelait $fetch pendant un test suivant (test instable).
enableAutoUnmount(afterEach)

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('WebtoonForm : apercu de la couverture', () => {
  it('src = null quand l URL est vide', () => {
    expect(previewSrc(mountForm())).toBeNull()
  })

  it.each(['pas une url', 'http://exemple.test/c.jpg'])('src = null pour %s', async (value) => {
    vi.useFakeTimers()
    const wrapper = mountForm()
    await typeCover(wrapper, value)
    expect(previewSrc(wrapper)).toBeNull()
  })

  it('transmet l URL https apres 300 ms, pas avant', async () => {
    vi.useFakeTimers()
    const wrapper = mountForm()
    await coverInput(wrapper).setValue('https://exemple.test/c.jpg')
    vi.advanceTimersByTime(299)
    await nextTick()
    expect(previewSrc(wrapper)).toBeNull()

    vi.advanceTimersByTime(1)
    await nextTick()
    expect(previewSrc(wrapper)).toBe('https://exemple.test/c.jpg')
  })

  it.each(['http://exemple.test/c.jpg', 'HTTP://exemple.test/c.jpg'])(
    'avertissement pour %s',
    async (value) => {
      vi.useFakeTimers()
      const wrapper = mountForm()
      await typeCover(wrapper, value)
      expect(warning(wrapper).exists()).toBe(true)
    }
  )

  it('pas d avertissement pour https, region live toujours presente', async () => {
    vi.useFakeTimers()
    const wrapper = mountForm()
    await typeCover(wrapper, 'https://exemple.test/c.jpg')
    expect(wrapper.find('[role="status"]').exists()).toBe(true)
    expect(warning(wrapper).exists()).toBe(false)
  })
})

describe('WebtoonForm : soumission', () => {
  it('champs optionnels vides en null (valeur effacee), genres coches', async () => {
    const wrapper = mountForm()
    await field(wrapper, 'Titre').setValue('Solo Leveling')
    await field(wrapper, 'Auteur').setValue('Chugong')
    await wrapper.findAll('input[type="checkbox"]')[1]!.setValue(true)
    const source = wrapper.get('input[placeholder*="mangaupdates"]')
    // Adresse d'un autre site : rien n'est envoye.
    await source.setValue('https://exemple.test/series/abc1234')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain("n'est pas celle d'une fiche")
    await source.setValue('https://www.mangaupdates.com/series/abc1234/titre')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toEqual([
      [
        {
          title: 'Solo Leveling',
          author: 'Chugong',
          descriptionFr: null,
          descriptionEn: null,
          mangaupdatesId: 'abc1234',
          mangadexId: null,
          coverUrl: null,
          chaptersTotal: null,
          artist: null,
          originCountry: null,
          releaseStart: null,
          releaseEnd: null,
          latestChapterFr: null,
          latestChapterEn: null,
          links: [],
          publicationStatus: 'ongoing',
          releaseDay: null,
          releaseFrequency: null,
          genreIds: ['genre-romance'],
          alternativeTitles: [],
        },
        // Couverture (roadmap etape 21) : rien a envoyer ni a retirer.
        { file: null, remove: false },
      ],
    ])
  })

  it('valeurs renseignees : trim et nombre de chapitres en Number', async () => {
    const wrapper = mountForm()
    await field(wrapper, 'Titre').setValue('Titre')
    await field(wrapper, 'Auteur').setValue('Auteur')
    await wrapper.get('textarea').setValue('  Une histoire  ')
    await coverInput(wrapper).setValue(' https://exemple.test/c.jpg ')
    await field(wrapper, 'Nombre de chapitres').setValue('120')
    await field(wrapper, 'Artiste').setValue(' Dessin ')
    await field(wrapper, 'Date du premier chapitre').setValue('2020-05')
    await field(wrapper, 'Dernier chapitre en français').setValue('80')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      title: 'Titre',
      author: 'Auteur',
      descriptionFr: 'Une histoire',
      descriptionEn: null,
      mangaupdatesId: null,
      mangadexId: null,
      coverUrl: 'https://exemple.test/c.jpg',
      chaptersTotal: 120,
      artist: 'Dessin',
      originCountry: null,
      releaseStart: '2020-05',
      releaseEnd: null,
      latestChapterFr: 80,
      latestChapterEn: null,
      links: [],
      publicationStatus: 'ongoing',
      releaseDay: null,
      releaseFrequency: null,
      genreIds: [],
      alternativeTitles: [],
    })
  })
})

// Rythme de parution (roadmap etape 17).
describe('WebtoonForm : parution', () => {
  function select(wrapper: VueWrapper, label: string) {
    const field = wrapper
      .findAll('.app-select')
      .find((item) => item.get('label').text() === label)
    if (!field) throw new Error(`select ${label} introuvable`)
    return field.get('select')
  }

  it('propose les statuts, frequences et jours en francais', () => {
    const wrapper = mountForm()
    const texts = (label: string) =>
      select(wrapper, label)
        .findAll('option')
        .map((option) => option.text())
    expect(texts('Statut de publication')).toEqual([
      'En cours de parution',
      'En pause',
      'Terminée',
      'Annulée',
    ])
    expect(texts('Fréquence de parution')[0]).toBe('Non renseignée')
    expect(texts('Jour de parution')).toEqual([
      'Non renseigné',
      'Lundi',
      'Mardi',
      'Mercredi',
      'Jeudi',
      'Vendredi',
      'Samedi',
      'Dimanche',
    ])
  })

  it('envoie le statut, la frequence et le jour (0 = lundi)', async () => {
    const wrapper = mountForm()
    await field(wrapper, 'Titre').setValue('Titre')
    await field(wrapper, 'Auteur').setValue('Auteur')
    await select(wrapper, 'Statut de publication').setValue('finished')
    await select(wrapper, 'Fréquence de parution').setValue('weekly')
    await select(wrapper, 'Jour de parution').setValue('1')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      publicationStatus: 'finished',
      releaseDay: 1,
      releaseFrequency: 'weekly',
    })
  })

  it('pre-remplit depuis le webtoon et renvoie null quand le champ est vide', async () => {
    const wrapper = mountForm({
      initialValue: {
        ...EXISTING,
        publicationStatus: 'hiatus',
        releaseDay: 6,
        releaseFrequency: 'monthly',
      },
    })
    expect((select(wrapper, 'Statut de publication').element as HTMLSelectElement).value).toBe(
      'hiatus'
    )
    expect((select(wrapper, 'Jour de parution').element as HTMLSelectElement).value).toBe('6')

    await select(wrapper, 'Jour de parution').setValue('')
    await select(wrapper, 'Fréquence de parution').setValue('')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      publicationStatus: 'hiatus',
      releaseDay: null,
      releaseFrequency: null,
    })
  })
})

describe('WebtoonForm : erreurs', () => {
  it('affiche les erreurs description et genreIds, aria-invalid sur la textarea', () => {
    const wrapper = mountForm({
      errors: { descriptionFr: 'Trop longue', genreIds: 'Genre inconnu' },
    })
    const textarea = wrapper.get('textarea')
    expect(textarea.attributes('aria-invalid')).toBe('true')
    expect(textarea.attributes('aria-describedby')).toBe('webtoon-descriptionFr-error')
    expect(wrapper.get('#webtoon-descriptionFr-error').text()).toBe('Trop longue')
    expect(wrapper.get('fieldset .webtoon-form__error').text()).toBe('Genre inconnu')
  })

  it('sans erreur : textarea non invalide', () => {
    const textarea = mountForm().get('textarea')
    expect(textarea.attributes('aria-invalid')).toBe('false')
    expect(textarea.attributes('aria-describedby')).toBeUndefined()
  })
})

const EXISTING: Webtoon = {
  id: 'webtoon-1',
  title: 'Solo Leveling',
  author: 'Chugong',
  coverUrl: null,
  chaptersTotal: null,
  publicationStatus: 'ongoing',
  releaseDay: null,
  releaseFrequency: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  genres: [],
  alternativeTitles: [
    {
      id: 'alt-1',
      webtoonId: 'webtoon-1',
      title: '나 혼자만 레벨업',
      language: 'ko',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ],
}

function altRows(wrapper: VueWrapper) {
  return wrapper.findAll('.webtoon-form__alt-row')
}

function addAltButton(wrapper: VueWrapper) {
  const button = wrapper.findAll('button').find((b) => b.text() === 'Ajouter un titre alternatif')
  if (!button) throw new Error('bouton d ajout introuvable')
  return button
}

describe('WebtoonForm : titres alternatifs', () => {
  it('pre-remplit les lignes depuis initialValue', () => {
    const wrapper = mountForm({ initialValue: EXISTING })
    const rows = altRows(wrapper)
    expect(rows).toHaveLength(1)
    expect((rows[0]!.get('input').element as HTMLInputElement).value).toBe('나 혼자만 레벨업')
    expect((rows[0]!.get('select').element as HTMLSelectElement).value).toBe('ko')
  })

  it('ajout : nouvelle ligne libellee, focus sur son champ', async () => {
    const wrapper = mountForm({}, { attachTo: document.body })
    await addAltButton(wrapper).trigger('click')
    await nextTick()
    const row = altRows(wrapper)[0]!
    expect(row.get('label').text()).toBe('Titre alternatif 1')
    expect(document.activeElement).toBe(row.get('input').element)
  })

  it('retrait : ligne supprimee, focus sur le bouton d ajout', async () => {
    const wrapper = mountForm({ initialValue: EXISTING }, { attachTo: document.body })
    const remove = altRows(wrapper)[0]!.get('button')
    expect(remove.attributes('aria-label')).toBe('Retirer le titre alternatif 1')
    await remove.trigger('click')
    await nextTick()
    expect(altRows(wrapper)).toHaveLength(0)
    expect(document.activeElement).toBe(addAltButton(wrapper).element)
  })

  it('soumission : lignes vides ignorees, titres trimes', async () => {
    const wrapper = mountForm({ initialValue: EXISTING })
    await addAltButton(wrapper).trigger('click')
    await addAltButton(wrapper).trigger('click')
    const rows = altRows(wrapper)
    await rows[1]!.get('input').setValue('   ')
    await rows[2]!.get('input').setValue('  Le Héros  ')
    await rows[2]!.get('select').setValue('fr')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      alternativeTitles: [
        { title: '나 혼자만 레벨업', language: 'ko' },
        { title: 'Le Héros', language: 'fr' },
      ],
    })
  })

  it('erreur serveur affichee sur la ligne envoyee a cet index', async () => {
    const wrapper = mountForm()
    await addAltButton(wrapper).trigger('click')
    await addAltButton(wrapper).trigger('click')
    // Ligne 1 vide (non envoyee) : la ligne 2 est l'index 0 du payload.
    await altRows(wrapper)[1]!.get('input').setValue('Deja pris')
    await wrapper.get('form').trigger('submit')
    await wrapper.setProps({ errors: { 'alternativeTitles.0.title': 'Titre deja utilise' } })

    expect(altRows(wrapper)[0]!.text()).not.toContain('Titre deja utilise')
    expect(altRows(wrapper)[1]!.text()).toContain('Titre deja utilise')
  })
})

describe('WebtoonForm : erreur globale des titres alternatifs', () => {
  it('annoncee par role=alert', () => {
    const wrapper = mountForm({ errors: { alternativeTitles: 'Trop de titres' } })
    const error = wrapper.get('#webtoon-alt-error')
    expect(error.attributes('role')).toBe('alert')
    expect(error.text()).toBe('Trop de titres')
  })
})

describe('WebtoonForm : alerte de doublon', () => {
  function alert(wrapper: VueWrapper) {
    return wrapper.find('[role="status"] .webtoon-form__duplicates')
  }

  async function typeTitle(wrapper: VueWrapper, value: string) {
    await field(wrapper, 'Titre').setValue(value)
    vi.advanceTimersByTime(300)
    await flushPromises()
  }

  it('interroge check-duplicate 300 ms apres la saisie et affiche un lien', async () => {
    vi.useFakeTimers()
    fetchMock.mockResolvedValue([
      { id: 'webtoon-9', title: 'Solo Leveling', matchedTitle: 'Solo Leveling' },
    ])
    const wrapper = mountForm()
    await field(wrapper, 'Titre').setValue('solo leveling')
    vi.advanceTimersByTime(299)
    await flushPromises()
    expect(fetchMock).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/webtoons/check-duplicate', {
      query: { title: 'solo leveling' },
    })
    expect(alert(wrapper).text()).toContain('Ce webtoon existe peut-être déjà')
    const link = alert(wrapper).get('a')
    expect(link.attributes('href')).toBe('/catalogue/webtoon-9')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toContain('noopener')
    expect(link.text()).toBe('Solo Leveling (nouvel onglet)')
  })

  it('mentionne le titre alternatif qui correspond', async () => {
    vi.useFakeTimers()
    fetchMock.mockResolvedValue([
      { id: 'webtoon-9', title: 'Solo Leveling', matchedTitle: '나 혼자만 레벨업' },
    ])
    const wrapper = mountForm()
    await typeTitle(wrapper, '나 혼자만 레벨업')
    expect(alert(wrapper).text()).toContain('aussi appelé 나 혼자만 레벨업')
  })

  it('aucune alerte sans correspondance ni en cas d erreur reseau', async () => {
    vi.useFakeTimers()
    const wrapper = mountForm()
    await typeTitle(wrapper, 'Inconnu')
    expect(alert(wrapper).exists()).toBe(false)

    fetchMock.mockRejectedValue(new Error('reseau'))
    await typeTitle(wrapper, 'Inconnu 2')
    expect(alert(wrapper).exists()).toBe(false)
  })

  it('ignore une reponse obsolete arrivee apres la plus recente', async () => {
    vi.useFakeTimers()
    let resolveFirst: (value: unknown) => void = () => {}
    fetchMock
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce([])
    const wrapper = mountForm()
    await typeTitle(wrapper, 'Solo')
    await typeTitle(wrapper, 'Solo Levelingxyz')
    resolveFirst([{ id: 'webtoon-9', title: 'Solo Leveling', matchedTitle: 'Solo Leveling' }])
    await flushPromises()
    expect(alert(wrapper).exists()).toBe(false)
  })

  it('en edition, exclut le webtoon modifie', async () => {
    vi.useFakeTimers()
    const wrapper = mountForm({ initialValue: EXISTING })
    await typeTitle(wrapper, 'Solo Leveling 2')
    expect(fetchMock).toHaveBeenCalledWith('/api/webtoons/check-duplicate', {
      query: { title: 'Solo Leveling 2', excludeId: 'webtoon-1' },
    })
  })

  it('titre vide : pas de requete, alerte retiree', async () => {
    vi.useFakeTimers()
    fetchMock.mockResolvedValue([
      { id: 'webtoon-9', title: 'Solo Leveling', matchedTitle: 'Solo Leveling' },
    ])
    const wrapper = mountForm()
    await typeTitle(wrapper, 'Solo')
    expect(alert(wrapper).exists()).toBe(true)
    fetchMock.mockClear()
    await typeTitle(wrapper, '')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(alert(wrapper).exists()).toBe(false)
  })
})

// --- Couverture envoyee (roadmap etape 21) ---

const LOCAL_COVER = '/api/covers/0b6f2a52-1c1e-4f53-9d55-5b1c7a8e2f10.webp'

// Source transmise a l'apercu. Pas l'<img> : happy-dom ne charge pas les
// images, AppCover bascule alors sur la couverture generee.
function previewProp(wrapper: VueWrapper) {
  return wrapper.getComponent(AppCover).props('src') as string | null | undefined
}

function coverModeRadio(wrapper: VueWrapper, mode: 'url' | 'file') {
  return wrapper.get(`input[type="radio"][value="${mode}"]`)
}

function fileInput(wrapper: VueWrapper) {
  return wrapper.get('input[type="file"]')
}

// happy-dom : input.files n'est pas modifiable par setValue, on le
// redefinit avant de declencher "change".
async function chooseFile(wrapper: VueWrapper, file: File) {
  const input = fileInput(wrapper)
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

function imageFile(size = 1024, type = 'image/png', name = 'couverture.png') {
  return new File([new Uint8Array(size)], name, { type })
}

describe('WebtoonForm : couverture par fichier', () => {
  it('mode URL par defaut, choix accessible par boutons radio', () => {
    const wrapper = mountForm()
    expect((coverModeRadio(wrapper, 'url').element as HTMLInputElement).checked).toBe(true)
    expect(wrapper.find('input[type="file"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Couverture')
  })

  it('mode fichier : selecteur etiquete, formats acceptes, aide liee', async () => {
    const wrapper = mountForm()
    await coverModeRadio(wrapper, 'file').setValue(true)
    const input = fileInput(wrapper)
    const label = wrapper.get(`label[for="${input.attributes('id') ?? ''}"]`)
    expect(label.text()).toBe('Image de couverture')
    expect(input.attributes('accept')).toBe(COVER_ACCEPT)
    const hintId = input.attributes('aria-describedby')!
    expect(wrapper.get(`[id="${hintId}"]`).text()).toContain('4 Mo')
  })

  it('fichier valide : apercu et emission du fichier, sans coverUrl', async () => {
    const wrapper = mountForm()
    await field(wrapper, 'Titre').setValue('Titre')
    await field(wrapper, 'Auteur').setValue('Auteur')
    await coverModeRadio(wrapper, 'file').setValue(true)
    const file = imageFile()
    await chooseFile(wrapper, file)
    await vi.waitFor(() => {
      expect(previewProp(wrapper)).toMatch(/^data:image\/png;base64,/)
    })

    await wrapper.get('form').trigger('submit')
    const [payload, cover] = wrapper.emitted('submit')![0] as [
      { coverUrl?: string },
      { file: File | null; remove: boolean },
    ]
    expect(payload.coverUrl).toBeUndefined()
    // Le File lui-meme (pas un proxy reactif) : FormData.append l'exige.
    expect(cover.file).toBe(file)
    expect(cover.remove).toBe(false)
  })

  it('changer de mode oublie le fichier choisi et son apercu', async () => {
    const wrapper = mountForm()
    await coverModeRadio(wrapper, 'file').setValue(true)
    await chooseFile(wrapper, imageFile())
    await vi.waitFor(() => {
      expect(previewProp(wrapper)).toMatch(/^data:image\/png;base64,/)
    })

    await coverModeRadio(wrapper, 'url').setValue(true)
    await coverModeRadio(wrapper, 'file').setValue(true)
    expect(previewProp(wrapper)).toBeNull()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('button').some((b) => b.text() === 'Retirer le fichier choisi')).toBe(
      false
    )

    await wrapper.get('form').trigger('submit')
    expect((wrapper.emitted('submit')![0] as unknown[])[1]).toEqual({ file: null, remove: false })
  })

  it('changer de mode efface aussi le message d erreur du fichier', async () => {
    const wrapper = mountForm()
    await coverModeRadio(wrapper, 'file').setValue(true)
    await chooseFile(wrapper, imageFile(COVER_MAX_BYTES + 1))
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    await coverModeRadio(wrapper, 'url').setValue(true)
    await coverModeRadio(wrapper, 'file').setValue(true)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('fichier trop lourd : message clair, rien a envoyer', async () => {
    const wrapper = mountForm()
    await coverModeRadio(wrapper, 'file').setValue(true)
    await chooseFile(wrapper, imageFile(COVER_MAX_BYTES + 1))
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('4 Mo')
    expect(fileInput(wrapper).attributes('aria-invalid')).toBe('true')
    expect(fileInput(wrapper).attributes('aria-describedby')).toContain(alert.attributes('id'))

    await wrapper.get('form').trigger('submit')
    expect((wrapper.emitted('submit')![0] as unknown[])[1]).toEqual({ file: null, remove: false })
  })

  it('fichier non image : refuse cote client', async () => {
    const wrapper = mountForm()
    await coverModeRadio(wrapper, 'file').setValue(true)
    await chooseFile(wrapper, imageFile(10, 'text/plain', 'notes.txt'))
    expect(wrapper.get('[role="alert"]').text()).toContain("n'est pas une image")
  })

  it('erreur du serveur (prop errors.cover) affichee sous le selecteur', async () => {
    const wrapper = mountForm({ errors: { cover: 'Ce fichier dépasse la taille maximale (4 Mo).' } })
    await coverModeRadio(wrapper, 'file').setValue(true)
    expect(wrapper.get('[role="alert"]').text()).toBe(
      'Ce fichier dépasse la taille maximale (4 Mo).'
    )
  })

  it('couverture deja envoyee : mode fichier, apercu du chemin local, champ URL vide', async () => {
    const wrapper = mountForm({ initialValue: { ...EXISTING, coverUrl: LOCAL_COVER } })
    expect((coverModeRadio(wrapper, 'file').element as HTMLInputElement).checked).toBe(true)
    expect(previewProp(wrapper)).toBe(LOCAL_COVER)

    await coverModeRadio(wrapper, 'url').setValue(true)
    expect((coverInput(wrapper).element as HTMLInputElement).value).toBe('')
    // Champ vide : la couverture envoyee reste affichee (rien ne change).
    expect(previewProp(wrapper)).toBe(LOCAL_COVER)
  })

  it('couverture envoyee : la case "Retirer" demande le retrait', async () => {
    const wrapper = mountForm({ initialValue: { ...EXISTING, coverUrl: LOCAL_COVER } })
    const checkbox = wrapper
      .findAll('label.webtoon-form__remove-cover input[type="checkbox"]')
      .at(0)!
    await checkbox.setValue(true)
    expect(previewProp(wrapper)).toBeNull()

    await wrapper.get('form').trigger('submit')
    const [payload, cover] = wrapper.emitted('submit')![0] as [
      { coverUrl?: string },
      { file: File | null; remove: boolean },
    ]
    expect(payload.coverUrl).toBeUndefined()
    expect(cover).toEqual({ file: null, remove: true })
  })

  it('URL externe existante : reste en mode URL, renvoyee telle quelle', async () => {
    const wrapper = mountForm({
      initialValue: { ...EXISTING, coverUrl: 'https://exemple.test/c.jpg' },
    })
    expect((coverModeRadio(wrapper, 'url').element as HTMLInputElement).checked).toBe(true)
    await wrapper.get('form').trigger('submit')
    const [payload] = wrapper.emitted('submit')![0] as [{ coverUrl?: string }]
    expect(payload.coverUrl).toBe('https://exemple.test/c.jpg')
  })
})

describe('WebtoonForm : liens de lecture et familles de genres', () => {
  const button = (wrapper: VueWrapper, text: string) =>
    wrapper.findAll('button').find((item) => item.text() === text)!

  it('liens : ordre garde, lignes vides ignorees, erreur sur la bonne ligne', async () => {
    const links = [
      { url: 'https://a.test/vf', language: 'fr' as const },
      { url: 'https://b.test/en', language: 'en' as const },
    ]
    const wrapper = mountForm({ initialValue: { ...EXISTING, alternativeTitles: [], links } })
    await button(wrapper, 'Ajouter un lien').trigger('click')
    // Premiere ligne videe : la deuxieme devient l'index 0 du payload.
    await altRows(wrapper)[0]!.get('input').setValue('')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({ links: [links[1]] })

    await wrapper.setProps({ errors: { 'links.0.url': 'Adresse invalide' } })
    expect(altRows(wrapper)[1]!.text()).toContain('Adresse invalide')
    expect(altRows(wrapper)[0]!.text()).not.toContain('Adresse invalide')
  })

  it('genres groupes par famille', () => {
    const murim: Genre = { id: 'theme-murim', name: 'Murim', slug: 'murim', kind: 'theme' }
    const wrapper = mountForm({ genres: [...GENRES, murim] })
    const legends = wrapper.findAll('legend').map((legend) => legend.text())
    expect(legends).toContain('Genres')
    expect(legends).toContain('Thèmes')
    expect(legends).not.toContain('Public')
  })
})

describe('WebtoonForm : ordre des champs', () => {
  it('la couverture est le premier bloc du formulaire', () => {
    const labels = mountForm()
      .get('form')
      .findAll('legend, .app-input__label')
      .map((label) => label.text())
    expect(labels.indexOf('Couverture')).toBe(0)
    expect(labels.indexOf('Titre')).toBeGreaterThan(0)
  })
})
