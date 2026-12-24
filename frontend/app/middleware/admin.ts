/**
 * Pages reservees a l'administrateur (roadmap etape 25) : corbeille et
 * modification d'une fiche. Pose par definePageMeta({ middleware: 'admin' }),
 * apres le middleware global auth (le compte est deja connu).
 *
 * Compte non admin : redirection vers la fiche (modification) ou le
 * catalogue (corbeille). Cote navigateur, un toast explique pourquoi ; au
 * rendu serveur (acces direct par l'URL), la redirection part en 302 avant
 * tout rendu.
 *
 * Confort seulement : les routes de l'API concernees repondent 403 a un
 * compte non admin, quelle que soit la page affichee. Etat inconnu (serveur
 * injoignable) : on laisse passer, l'API refusera de toute facon.
 */
export default defineNuxtRouteMiddleware((to) => {
  const { user } = useAuth()
  if (!user.value || isAdminUser(user.value)) return
  if (import.meta.client) useToast().error(t(ADMIN_ONLY_MESSAGE))
  return navigateTo(adminFallbackPath(to.params))
})
