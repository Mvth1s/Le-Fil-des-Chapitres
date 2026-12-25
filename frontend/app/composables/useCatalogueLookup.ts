import type { LookupResult } from '~/types/webtoon'

/*
 * Recherche chez MangaUpdates et MangaDex, par le backend (quota par compte) :
 * page d'ajout et recherche au-dela du catalogue. Lancee par un bouton, jamais
 * pendant la saisie : ces sites demandent un rythme raisonnable.
 */
export function useCatalogueLookup() {
  const apiBase = useApiBase()
  const results = ref<LookupResult[] | null>(null)
  const searching = ref(false)
  const status = ref('')
  const failure = ref('')

  function reset() {
    results.value = null
    status.value = ''
    failure.value = ''
  }

  async function search(query: string) {
    const title = query.trim()
    if (title.length < 2 || searching.value) return
    reset()
    searching.value = true
    status.value = t('Recherche...')
    try {
      results.value = await $fetch<LookupResult[]>(`${apiBase}/catalogue-lookup`, {
        query: { title },
      })
      status.value =
        results.value.length === 0
          ? t('Aucun résultat. Essaie le titre anglais.')
          : `${countLabel(results.value.length, 'résultat', 'résultats')}.`
    } catch (error) {
      status.value = ''
      failure.value = lookupFailure(error)
    } finally {
      searching.value = false
    }
  }

  return { results, searching, status, failure, search, reset }
}

// 429 et 502 : le backend explique. Le reste : message general.
export function lookupFailure(error: unknown): string {
  const message = (error as { data?: { message?: string } } | undefined)?.data?.message
  const known = [429, 502].includes(httpStatus(error) ?? 0)
  return message && known
    ? translateMessage(message)
    : t('La recherche a échoué. Tu peux remplir la fiche à la main.')
}
