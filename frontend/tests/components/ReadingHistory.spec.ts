import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ReadingHistory from '~/components/ReadingHistory.vue'
import type { ReadingLog, ReadingLogPage } from '~/types/reading-log'

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
mockNuxtImport('$fetch', () => fetchMock)

function makeLog(index: number): ReadingLog {
  return {
    id: `log-${String(index)}`,
    userWebtoonId: 'entry-1',
    chaptersBefore: index,
    chaptersAfter: index + 1,
    createdAt: '2026-12-18T21:23:00.000Z',
  }
}

function makePage(data: ReadingLog[], currentPage: number, lastPage: number): ReadingLogPage {
  return {
    meta: {
      total: data.length,
      perPage: 5,
      currentPage,
      lastPage,
      firstPage: 1,
      firstPageUrl: '',
      lastPageUrl: '',
      nextPageUrl: null,
      previousPageUrl: null,
    },
    data,
  }
}

beforeEach(() => {
  fetchMock.mockReset()
})

afterEach(() => {
  document.body.innerHTML = ''
})

function mountHistory(chaptersRead = 5) {
  return mountSuspended(ReadingHistory, {
    props: { entryId: 'entry-1', chaptersRead },
    attachTo: document.body,
  })
}

const itemTexts = (wrapper: Awaited<ReturnType<typeof mountHistory>>) =>
  wrapper.findAll('li').map((li) => li.text().replace(/\s+/g, ' '))

describe('ReadingHistory', () => {
  it('charge la premiere page et affiche date et progression', async () => {
    fetchMock.mockResolvedValue(makePage([makeLog(12)], 1, 1))
    const wrapper = await mountHistory()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/user/list/entry-1/history', {
      query: { page: 1, limit: 5 },
    })
    expect(wrapper.get('h2').text()).toBe('Historique de lecture')
    expect(itemTexts(wrapper)).toEqual(['18/12/2026 à 22:23 Ch. 12 →à 13'])
    // Fleche masquee aux lecteurs d'ecran, qui lisent "Ch. 12 a 13".
    expect(wrapper.get('[aria-hidden="true"]').text()).toBe('→')
    expect(wrapper.get('.sr-only').text()).toBe('à')
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-18T21:23:00.000Z')
    expect(wrapper.find('.history__more').exists()).toBe(false)
  })

  it('"Voir plus" ajoute la page suivante, puis disparait ; focus sur la 1re ligne ajoutee', async () => {
    fetchMock
      .mockResolvedValueOnce(makePage([makeLog(4), makeLog(3)], 1, 2))
      .mockResolvedValueOnce(makePage([makeLog(2)], 2, 2))
    const wrapper = await mountHistory()
    await flushPromises()

    await wrapper.get('.history__more').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenLastCalledWith('/api/user/list/entry-1/history', {
      query: { page: 2, limit: 5 },
    })
    expect(wrapper.findAll('li')).toHaveLength(3)
    expect(wrapper.find('.history__more').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.findAll('li')[2]!.element)
  })

  it('message dedie quand il n y a aucune progression', async () => {
    fetchMock.mockResolvedValue(makePage([], 1, 1))
    const wrapper = await mountHistory()
    await flushPromises()

    expect(wrapper.text()).toContain("Aucune progression enregistrée pour l'instant.")
    expect(wrapper.find('ol').exists()).toBe(false)
  })

  it('erreur : alerte et bouton Reessayer qui relance le chargement', async () => {
    fetchMock
      .mockRejectedValueOnce(new Error('500'))
      .mockResolvedValueOnce(makePage([makeLog(1)], 1, 1))
    const wrapper = await mountHistory()
    await flushPromises()

    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain("Impossible de charger l'historique pour le moment.")
    await alert.get('button').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('li')).toHaveLength(1)
  })

  it('recharge la premiere page quand chaptersRead change', async () => {
    fetchMock
      .mockResolvedValueOnce(makePage([makeLog(5)], 1, 1))
      .mockResolvedValueOnce(makePage([makeLog(6), makeLog(5)], 1, 1))
    const wrapper = await mountHistory(6)
    await flushPromises()

    await wrapper.setProps({ chaptersRead: 7 })
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(wrapper.findAll('li')).toHaveLength(2)
  })

  it('ignore une page 2 obsolete arrivee apres un rechargement de la page 1', async () => {
    let resolveStalePage: (page: ReadingLogPage) => void = () => {}
    fetchMock
      .mockResolvedValueOnce(makePage([makeLog(4), makeLog(3)], 1, 2))
      .mockReturnValueOnce(
        new Promise<ReadingLogPage>((resolve) => {
          resolveStalePage = resolve
        })
      )
      .mockResolvedValueOnce(makePage([makeLog(5), makeLog(4)], 1, 2))
    const wrapper = await mountHistory(5)
    await flushPromises()

    // "Voir plus" part, puis chaptersRead change avant sa reponse.
    await wrapper.get('.history__more').trigger('click')
    await wrapper.setProps({ chaptersRead: 6 })
    await flushPromises()
    resolveStalePage(makePage([makeLog(2)], 2, 2))
    await flushPromises()

    expect(wrapper.findAll('li').map((li) => li.find('.history__change').text())).toEqual([
      expect.stringContaining('Ch. 5'),
      expect.stringContaining('Ch. 4'),
    ])
    expect(wrapper.find('.history__more').exists()).toBe(true)
  })
})
