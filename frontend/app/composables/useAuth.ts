import type { AuthUser } from '~/types/auth'

/**
 * Compte connecte (roadmap etape 24), partage par useState :
 * - undefined : pas encore demande au backend ;
 * - null : aucune session ;
 * - AuthUser : session valide.
 *
 * Seule une 401 de /me signifie "pas de session" (null, puis redirection vers
 * la connexion). Toute autre erreur (502, 504, reseau) laisse l'etat inconnu
 * et leve `unavailable` : AuthUnavailableNotice l'annonce, sans rediriger,
 * et la navigation suivante redemande /me.
 *
 * Resolu par le middleware de route global (middleware/auth.global.ts) au
 * premier rendu, cote serveur : useRequestFetch relaie le cookie de la
 * requete entrante au proxy Nitro, et l'etat est transmis au navigateur
 * dans le payload. Pas de second appel a l'hydratation, donc pas de flash
 * de la page de connexion.
 */
export function useAuth() {
  const user = useState<AuthUser | null | undefined>('auth-user', () => undefined)
  const unavailable = useState<boolean>('auth-unavailable', () => false)
  const requestFetch = useRequestFetch()
  const toast = useToast()

  async function refresh() {
    try {
      user.value = await requestFetch<AuthUser>('/api/auth/me')
      unavailable.value = false
    } catch (error) {
      if (httpStatus(error) === 401) {
        user.value = null
        unavailable.value = false
      } else {
        unavailable.value = true
      }
    }
    return user.value
  }

  /**
   * Nouvelle session (connexion, inscription) ou fin de session : les
   * donnees mises en cache par useFetch appartenaient peut-etre a un autre
   * compte, on les oublie.
   */
  function setUser(value: AuthUser | null) {
    clearNuxtData()
    user.value = value
    unavailable.value = false
  }

  async function logout() {
    try {
      await $fetch('/api/auth/logout', { method: 'POST' })
    } catch (error) {
      // 401 : session deja expiree, le resultat est le meme. Sinon, le cookie
      // est toujours valable : ne pas laisser croire que le compte est ferme.
      if (httpStatus(error) !== 401) {
        toast.error(
          t('La déconnexion a échoué, ton compte est encore ouvert. Réessaie dans un instant.')
        )
        return
      }
    }
    setUser(null)
    // Un tag choisi comme filtre n'a pas de sens pour le compte suivant.
    clearNuxtState(LIST_FILTERS_KEY)
    await navigateTo(LOGIN_PATH)
  }

  // Roadmap etape 25 : affichage des actions reservees du catalogue
  // (modifier, supprimer, corbeille, couverture hors creation). Confort
  // seulement, la securite reste au backend.
  const isAdmin = computed(() => isAdminUser(user.value))

  return { user, unavailable, isAdmin, refresh, setUser, logout }
}
