// Service worker (roadmap etape 23) : enregistre en production seulement,
// apres le chargement de la page pour ne pas concurrencer les ressources du
// premier rendu. Voir public/sw.js pour ce qui est mis en cache.
export default defineNuxtPlugin(() => {
  const register = () =>
    registerServiceWorker({
      enabled: !import.meta.dev,
      container: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
      onError: (error) => {
        console.error('[service worker] registration failed', error)
      },
    })

  if (document.readyState === 'complete') void register()
  else window.addEventListener('load', () => void register(), { once: true })
})
