import type { ThemeChoice } from '~/utils/theme'

// Choix de theme partage (navbar, page design-system). L'application au DOM,
// le suivi de prefers-color-scheme et la synchronisation entre onglets vivent
// dans plugins/theme.client.ts.
// En SSR, le choix vaut toujours le defaut : le vrai choix est lu dans
// localStorage apres le montage (le script inline a deja pose l'attribut).
// `ready` passe a true a ce moment : avant, le selecteur est masque pour ne
// pas afficher "Clair" coche alors que le theme sombre est applique.
export function useTheme() {
  const choice = useState<ThemeChoice>('theme-choice', () => DEFAULT_THEME_CHOICE)
  const ready = useState<boolean>('theme-ready', () => false)

  function setChoice(next: ThemeChoice) {
    choice.value = next
    storeThemeChoice(next)
  }

  return { choice: readonly(choice), ready: readonly(ready), setChoice }
}
