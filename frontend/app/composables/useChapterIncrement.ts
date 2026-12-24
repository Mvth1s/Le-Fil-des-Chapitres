import type { Ref } from 'vue'
import type { UserWebtoon } from '~/types/user-webtoon'

/*
 * "+1 chapitre" depuis une WebtoonCard (accueil, catalogue, liste). `entries`
 * est la donnee de useFetch('user-list') : la remplacer suffit a mettre a jour
 * toutes les pages qui partagent cette cle. Pas de mise a jour optimiste : le
 * bouton est inactif (busy) le temps de la requete.
 */
export function useChapterIncrement(entries: Ref<UserWebtoon[] | undefined>) {
  const apiBase = useApiBase()
  const toast = useToast()
  const pendingIds = reactive(new Set<string>())

  // Renvoie l'entree mise a jour par le serveur (le statut peut passer a
  // "completed"), ou null en cas d'echec (toast deja affiche).
  async function increment(entry: UserWebtoon): Promise<UserWebtoon | null> {
    if (pendingIds.has(entry.id)) return null
    // Hors ligne (roadmap etape 23) : rien n'est envoye ni mis en attente, la
    // valeur affichee ne change pas.
    if (isOffline()) {
      toast.error(t(OFFLINE_WRITE_MESSAGE))
      return null
    }
    pendingIds.add(entry.id)
    let updated: UserWebtoon
    try {
      updated = await $fetch<UserWebtoon>(`${apiBase}/user/list/${entry.id}/progress`, {
        method: 'PATCH',
        // Le serveur ajoute 1 a la valeur en base : un onglet pas a jour ne
        // fait pas reculer la progression (#117).
        body: { increment: true },
      })
    } catch (error) {
      // Seule l'erreur de $fetch est analysee ici : une TypeError levee plus
      // loin (mise a jour locale) ne doit pas passer pour une coupure reseau.
      // Reseau coupe pendant la requete : meme message que hors ligne.
      toast.error(
        isNetworkError(error)
          ? t(OFFLINE_WRITE_MESSAGE)
          : (extractBusinessError(error) ??
              Object.values(extractValidationErrors(error))[0] ??
              t('La mise à jour de la progression a échoué. Réessaie dans un instant.'))
      )
      return null
    } finally {
      pendingIds.delete(entry.id)
    }
    // data de useFetch est un shallowRef : on remplace le tableau. webtoon
    // est conserve (la reponse PATCH ne precharge pas ses genres).
    entries.value = (entries.value ?? []).map((item) =>
      item.id === entry.id ? { ...item, ...updated, webtoon: item.webtoon } : item
    )
    return updated
  }

  return { increment, pendingIds }
}
