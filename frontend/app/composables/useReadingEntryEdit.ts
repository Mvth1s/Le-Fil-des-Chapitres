import type { Ref } from 'vue'
import type { UserWebtoon } from '~/types/user-webtoon'

/*
 * Modification et retrait d'une entree, depuis la liste (crayon) et depuis la
 * fiche. `entries` est la donnee de useFetch('user-list'), partagee entre les
 * pages. `pendingIds` vient de useChapterIncrement : une seule requete a la
 * fois par entree, +1 compris.
 */
export function useReadingEntryEdit(
  entries: Ref<UserWebtoon[] | undefined>,
  pendingIds: Set<string>
) {
  const apiBase = useApiBase()
  const toast = useToast()
  const errors = ref<Record<string, string>>({})
  const globalError = ref('')
  const saving = ref(false)
  const removing = ref(false)

  function resetErrors() {
    errors.value = {}
    globalError.value = ''
  }

  // true si l'entree est enregistree ; sinon les erreurs sont remplies.
  async function save(entry: UserWebtoon, payload: Partial<ReadingEntryPayload>): Promise<boolean> {
    if (saving.value || pendingIds.has(entry.id)) return false
    pendingIds.add(entry.id)
    saving.value = true
    resetErrors()
    try {
      const updated = await $fetch<UserWebtoon>(`${apiBase}/user/list/${entry.id}`, {
        method: 'PUT',
        body: payload,
      })
      // data de useFetch est un shallowRef (Nuxt 4) : on remplace le tableau.
      // Pas de refresh(), qui repasserait pending a true, demonterait la liste
      // et ferait perdre le focus. webtoon est conserve : la reponse de PUT ne
      // precharge pas ses genres.
      entries.value = (entries.value ?? []).map((item) =>
        item.id === entry.id ? { ...item, ...updated, webtoon: item.webtoon } : item
      )
      toast.success(t('Ta lecture a été mise à jour.'))
      return true
    } catch (error) {
      // Erreur metier sans champ (chapitres > total) en message global, erreurs
      // VineJS sous leur champ, tout le reste en message generique.
      globalError.value = extractBusinessError(error) ?? ''
      if (!globalError.value) {
        errors.value = extractValidationErrors(error)
        if (Object.keys(errors.value).length === 0) {
          globalError.value = t("L'enregistrement a échoué. Réessaie dans un instant.")
        }
      }
      return false
    } finally {
      saving.value = false
      pendingIds.delete(entry.id)
    }
  }

  async function remove(entry: UserWebtoon): Promise<boolean> {
    if (removing.value) return false
    removing.value = true
    try {
      await $fetch(`${apiBase}/user/list/${entry.id}`, { method: 'DELETE' })
      entries.value = (entries.value ?? []).filter((item) => item.id !== entry.id)
      toast.success(t('Webtoon retiré de ta liste.'))
      return true
    } catch {
      toast.error(t('Le retrait a échoué. Réessaie dans un instant.'))
      return false
    } finally {
      removing.value = false
    }
  }

  return { errors, globalError, saving, removing, resetErrors, save, remove }
}
