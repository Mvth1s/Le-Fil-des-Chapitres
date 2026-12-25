/**
 * Restauration d'un webtoon en corbeille (roadmap etape 19), partagee par le
 * bouton "Annuler" du toast de suppression (fiche) et la page Corbeille.
 * Apres succes, le catalogue et la liste de lecture deja charges (cles
 * 'catalogue:...' et 'user-list') sont rafraichis : le titre, sa
 * progression et sa note y reapparaissent sans rechargement de page.
 * Renvoie true si la restauration a abouti ; l'echec est annonce par toast.
 */
export function useWebtoonRestore() {
  const apiBase = useApiBase()
  const toast = useToast()
  const nuxtApp = useNuxtApp()

  async function restore(webtoonId: string, title?: string): Promise<boolean> {
    try {
      await $fetch(`${apiBase}/webtoons/${webtoonId}/restore`, { method: 'POST' })
    } catch (error) {
      toast.error(restoreErrorMessage(error))
      return false
    }
    // Une cle par recherche du catalogue (utils/catalogue.ts).
    const pages = Object.keys(nuxtApp.payload.data).filter(isCataloguePageKey)
    await refreshNuxtData([...pages, 'user-list'])
    toast.success(title ? t('{0} a été restauré.', [title]) : t('Le webtoon a été restauré.'))
    return true
  }

  return { restore }
}
