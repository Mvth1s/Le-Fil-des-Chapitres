/**
 * Une 401 recue sur n'importe quel appel /api (session expiree ou
 * invalidee pendant que la page est ouverte) ramene a la connexion, avec
 * la page courante en cible de retour (roadmap etape 24).
 *
 * $fetch global remplace par une instance qui porte ce controle : il est
 * utilise par les appels directs des pages comme par useFetch cote
 * navigateur. Les endpoints /api/auth/* sont exclus (une 401 de /me
 * signifie simplement "pas de session", et le middleware s'en charge).
 */
export default defineNuxtPlugin((nuxtApp) => {
  let redirecting = false

  globalThis.$fetch = $fetch.create({
    onResponseError({ request, response }) {
      if (response.status !== 401 || redirecting) return
      const url = typeof request === 'string' ? request : request.url
      if (isAuthEndpoint(url)) return
      const route = nuxtApp.$router.currentRoute.value
      if (isAuthPage(route.path)) return
      redirecting = true
      void nuxtApp.runWithContext(async () => {
        useAuth().setUser(null)
        await navigateTo(loginLocation(route.fullPath))
        redirecting = false
      })
    },
  })
})
