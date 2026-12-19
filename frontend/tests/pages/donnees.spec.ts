import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import DonneesPage from '~/pages/liste/donnees.vue'
import type { ImportReport } from '~/types/user-data'

const { fetchMock, clearMock } = vi.hoisted(() => ({ fetchMock: vi.fn(), clearMock: vi.fn() }))

mockNuxtImport('$fetch', () => fetchMock)
mockNuxtImport('clearNuxtData', () => clearMock)

function makeReport(overrides: Partial<ImportReport> = {}): ImportReport {
  return {
    mode: 'preview',
    applied: false,
    summary: {
      toCreate: 1,
      toUpdate: 1,
      unchanged: 0,
      conflicts: 1,
      errors: 0,
      webtoonsToCreate: 1,
      webtoonsToRestore: 0,
      tagsToCreate: 1,
    },
    toCreate: [{ index: 0, title: 'Nouveau titre', webtoon: 'create', warnings: [] }],
    toUpdate: [{ index: 1, title: 'Titre suivi', webtoon: 'existing', warnings: [] }],
    unchanged: [],
    conflicts: [
      {
        index: 1,
        title: 'Titre suivi',
        kept: 'imported',
        existing: { status: 'reading', chaptersRead: 3, rating: null },
        imported: { status: 'reading', chaptersRead: 8, rating: null },
      },
    ],
    errors: [],
    tagsToCreate: ['Relecture'],
    ...overrides,
  }
}

beforeEach(() => {
  fetchMock.mockReset()
  clearMock.mockReset()
  useToast().toasts.value = []
})

afterEach(() => {
  document.body.innerHTML = ''
})

function mountPage() {
  return mountSuspended(DonneesPage, { attachTo: document.body })
}

async function chooseFile(
  wrapper: Awaited<ReturnType<typeof mountPage>>,
  content: string,
  name = 'export.json'
) {
  const input = wrapper.get<HTMLInputElement>('input[type="file"]')
  const file = new File([content], name, { type: 'application/json' })
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

function button(wrapper: Awaited<ReturnType<typeof mountPage>>, label: string) {
  const found = wrapper.findAll('button').find((b) => b.text() === label)
  if (!found) throw new Error(`bouton introuvable : ${label}`)
  return found
}

describe('page mes donnees', () => {
  it('liens d export JSON et CSV en telechargement, champ fichier etiquete', async () => {
    const wrapper = await mountPage()
    const json = wrapper.get('a[href="/api/user/export?format=json"]')
    expect(json.text()).toBe('Exporter en JSON')
    expect(json.attributes('download')).toBe('')
    expect(wrapper.get('a[href="/api/user/export?format=csv"]').text()).toBe('Exporter en CSV')
    expect(wrapper.get('label[for="import-file"]').text()).toContain('Fichier d\'export')
    expect(wrapper.find('a[href="/liste"]').exists()).toBe(true)
  })

  it('regions live presentes des le montage, seul leur contenu change', async () => {
    let resolvePreview: (report: ImportReport) => void = () => {}
    fetchMock.mockReturnValueOnce(
      new Promise<ImportReport>((resolve) => {
        resolvePreview = resolve
      })
    )
    const wrapper = await mountPage()
    const status = wrapper.get('[role="status"]')
    const alert = wrapper.get('[role="alert"]')
    const polite = wrapper.get('[aria-live="polite"]')
    expect(status.text()).toBe('')
    expect(alert.text()).toBe('')
    expect(polite.text()).toBe('')

    const input = wrapper.get<HTMLInputElement>('input[type="file"]')
    const file = new File(['{"version":1,"entries":[]}'], 'export.json')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await vi.waitFor(() => {
      expect(wrapper.get('[role="status"]').text()).toBe('Analyse du fichier...')
    })
    // Meme element : la region n'est pas recreee.
    expect(wrapper.get('[role="status"]').element).toBe(status.element)

    resolvePreview(makeReport())
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toBe('')
    expect(wrapper.get('[aria-live="polite"]').element).toBe(polite.element)
    expect(polite.text()).toContain("Aperçu de l'import")
  })

  it('apercu puis application : un seul envoi par etape, resultat affiche', async () => {
    fetchMock.mockResolvedValueOnce(makeReport())
    const wrapper = await mountPage()

    await chooseFile(wrapper, '{"version":1,"entries":[]}')

    expect(fetchMock).toHaveBeenCalledWith('/api/user/import', {
      method: 'POST',
      query: { mode: 'preview' },
      body: { version: 1, entries: [] },
    })
    expect(wrapper.text()).toContain("Aperçu de l'import de export.json")
    expect(wrapper.text()).toContain('1 titre ajouté, 1 titre mis à jour, 0 titre inchangé, 1 tag créé.')
    expect(wrapper.text()).toContain('Ajouts à ta liste (1)')
    expect(wrapper.text()).toContain('Nouveau titre : ajouté au catalogue')
    expect(wrapper.text()).toContain('Conflits résolus (1)')
    expect(wrapper.text()).toContain('Progression gardée : celle du fichier')

    fetchMock.mockResolvedValueOnce(makeReport({ mode: 'apply', applied: true }))
    await button(wrapper, "Appliquer l'import").trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenLastCalledWith('/api/user/import', {
      method: 'POST',
      query: { mode: 'apply' },
      body: { version: 1, entries: [] },
    })
    expect(wrapper.text()).toContain('Import terminé')
    expect(wrapper.find('a[href="/liste"].app-button').text()).toBe('Voir ma liste')
    expect(clearMock).toHaveBeenCalled()
    expect(useToast().toasts.value.map((toast) => toast.message)).toContain('Import terminé.')
  })

  it('erreurs dans l apercu : liste des erreurs et bouton Appliquer desactive', async () => {
    fetchMock.mockResolvedValueOnce(
      makeReport({
        errors: [{ index: 2, title: 'Fini', message: '41 chapitres lus dépassent le total.' }],
      })
    )
    const wrapper = await mountPage()
    await chooseFile(wrapper, '{"version":1,"entries":[]}')

    expect(wrapper.text()).toContain('1 erreur à corriger')
    expect(wrapper.text()).toContain('Entrée 3 (Fini) : 41 chapitres lus dépassent le total.')
    const apply = button(wrapper, "Appliquer l'import")
    expect(apply.attributes('aria-disabled')).toBe('true')
    expect(apply.attributes('aria-describedby')).toBe('apply-blocked')

    await apply.trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('fichier illisible : message sans appel au backend', async () => {
    const wrapper = await mountPage()
    await chooseFile(wrapper, 'pas du json', 'notes.txt')

    expect(fetchMock).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain("n'est pas un JSON valide")
  })

  it('fichier refuse par la validation du backend (422)', async () => {
    fetchMock.mockRejectedValueOnce({
      statusCode: 422,
      data: { errors: [{ field: 'version', message: 'The version field must be 1' }] },
    })
    const wrapper = await mountPage()
    await chooseFile(wrapper, '{"version":2}')

    const alert = wrapper.get('[role="alert"]').text()
    expect(alert).toContain("n'est pas un export valide")
    expect(alert).toContain('version : The version field must be 1')
    expect(wrapper.find('.import-report').exists()).toBe(false)
  })

  it('application refusee (422 avec rapport) : nouveau rapport affiche', async () => {
    fetchMock.mockResolvedValueOnce(makeReport())
    const wrapper = await mountPage()
    await chooseFile(wrapper, '{"version":1,"entries":[]}')

    fetchMock.mockRejectedValueOnce({
      statusCode: 422,
      data: makeReport({
        mode: 'apply',
        errors: [{ index: 0, title: 'Nouveau titre', message: 'Titre déjà pris.' }],
      }),
    })
    await button(wrapper, "Appliquer l'import").trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain("rien n'a été modifié")
    expect(wrapper.text()).toContain('Entrée 1 (Nouveau titre) : Titre déjà pris.')
    expect(clearMock).not.toHaveBeenCalled()
  })

  it('Annuler efface l apercu', async () => {
    fetchMock.mockResolvedValueOnce(makeReport())
    const wrapper = await mountPage()
    await chooseFile(wrapper, '{"version":1,"entries":[]}')

    await button(wrapper, 'Annuler').trigger('click')
    expect(wrapper.find('.import-report').exists()).toBe(false)
  })
})
