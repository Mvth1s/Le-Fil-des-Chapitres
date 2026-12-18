import type { Ref } from 'vue'
import type { PossibleDuplicate } from '~/types/webtoon'

/**
 * Anti-doublon du formulaire webtoon (roadmap etape 16) : 300 ms apres la
 * derniere frappe, demande au backend les webtoons dont un titre est egal
 * ou proche de `title`. Seule la reponse a la derniere requete est
 * appliquee (une reponse lente ne doit pas ecraser une plus recente).
 * Une erreur reseau vide simplement la liste : l'alerte est une aide, elle
 * ne bloque jamais la saisie. `excludeId` : webtoon en cours de modification.
 */
export function useDuplicateCheck(title: Ref<string>, excludeId?: string) {
  const apiBase = useApiBase()
  const debouncedTitle = useDebouncedRef(title, 300)
  const duplicates = ref<PossibleDuplicate[]>([])
  let lastRequest = 0

  watch(debouncedTitle, async (value) => {
    const requestId = ++lastRequest
    const trimmed = value.trim()
    if (trimmed === '') {
      duplicates.value = []
      return
    }
    let result: PossibleDuplicate[]
    try {
      result = await $fetch<PossibleDuplicate[]>(`${apiBase}/webtoons/check-duplicate`, {
        query: excludeId ? { title: trimmed, excludeId } : { title: trimmed },
      })
    } catch {
      result = []
    }
    if (requestId === lastRequest) {
      duplicates.value = result
    }
  })

  return { duplicates: readonly(duplicates) }
}
