/**
 * Toute page exige une session, sauf les pages d'authentification (roadmap
 * etape 24) et le catalogue en lecture (isPublicPage). L'accueil est personnel :
 * un visiteur arrive sur le catalogue. Sans session : /connexion?redirect=<page demandee>,
 * la cible etant validee par safeRedirect (chemin interne uniquement).
 *
 * Au rendu serveur, la redirection part en 302 avant tout rendu : la page
 * protegee n'est jamais envoyee, et la PWA (start_url /liste, raccourci
 * /liste?statut=reading) arrive proprement sur la connexion.
 *
 * Serveur injoignable (/me en 502, 504, erreur reseau) : etat inconnu
 * (undefined), pas de redirection ; AuthUnavailableNotice affiche l'erreur.
 * Aucune donnee n'est exposee pour autant : l'API exige toujours la session.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  // Adresse inconnue : page 404, et non la connexion.
  if (to.matched.length === 0) return

  const { user, refresh } = useAuth()
  if (user.value === undefined) await refresh()

  if (isAuthPage(to.path)) {
    // Deja connecte : la page de connexion renvoie vers la cible.
    if (user.value && to.path === LOGIN_PATH) return navigateTo(safeRedirect(to.query.redirect))
    return
  }
  if (user.value !== null || isPublicPage(to.path)) return
  return navigateTo(to.path === '/' ? '/catalogue' : loginLocation(to.fullPath))
})
