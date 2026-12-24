import type { ThemeChoice } from '~/utils/theme'

// Theme (roadmap etape 22), cote navigateur uniquement :
// - au montage, relit le choix memorise (le script inline du head a deja
//   pose data-theme : rien ne change a l'ecran) puis affiche le selecteur ;
// - a chaque changement de choix, applique le theme ;
// - en mode "Systeme", suit prefers-color-scheme en direct ;
// - suit un changement fait dans un autre onglet (evenement storage).
export default defineNuxtPlugin((nuxtApp) => {
  const choice = useState<ThemeChoice>('theme-choice', () => DEFAULT_THEME_CHOICE)
  const ready = useState<boolean>('theme-ready', () => false)
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_MEDIA_QUERY) : null

  function sync() {
    applyTheme(resolveTheme(choice.value, media?.matches ?? false))
  }

  // Apres l'hydratation : le selecteur est rendu cote serveur avec le choix
  // par defaut (et masque), le corriger avant provoquerait un ecart
  // d'hydratation.
  nuxtApp.hook('app:mounted', () => {
    choice.value = readStoredThemeChoice()
    ready.value = true
  })

  watch(choice, sync)

  media?.addEventListener('change', () => {
    if (choice.value === 'system') sync()
  })

  // Declenche seulement dans les autres onglets du meme site. key null =
  // localStorage.clear() : retour au defaut.
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return
    choice.value = parseThemeChoice(event.key === null ? null : event.newValue)
  })
})
