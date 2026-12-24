import { TAG_COLORS, TAG_NAME_MAX_LENGTH, type Tag, type TagColor } from '~/types/tag'

// Libelle de chaque couleur de la charte (choix du tag) et ses variables CSS :
// `dot` = couleur pleine (pastille decorative), `bg` = teinte claire du fond,
// sur laquelle le nom reste en --color-text (contraste AA verifie dans
// tests/utils/design-tokens.spec.ts).
export const TAG_COLOR_LABELS: Record<TagColor, string> = {
  primary: 'Vert olive',
  blue: 'Bleu poudré',
  rose: 'Rose poudré',
  beige: 'Beige',
  accent: 'Doré',
}

export const TAG_COLOR_OPTIONS = TAG_COLORS.map((value) => ({
  value,
  label: TAG_COLOR_LABELS[value],
}))

export function tagColorVars(color: TagColor) {
  return { dot: `var(--color-${color})`, bg: `var(--color-${color}-tint)` }
}

// Tri par nom sans casse ni accents, proche de celui du backend (lower(name)
// et collation de la base) : l'ordre peut differer pour des noms accentues.
export function sortTagsByName<T extends Pick<Tag, 'name'>>(tags: T[]): T[] {
  return tags.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))
}

export interface TagFormValues {
  name: string
  color: TagColor
}

// Erreurs par champ, avec les memes cles que les erreurs VineJS du serveur.
// existingNames : noms des autres tags (doublon sans casse refuse).
export function validateTag(
  values: TagFormValues,
  existingNames: string[] = []
): Record<string, string> {
  const errors: Record<string, string> = {}
  const name = values.name.trim()
  if (name === '') {
    errors.name = t('Indique un nom de tag.')
  } else if (name.length > TAG_NAME_MAX_LENGTH) {
    errors.name = t("Le nom d'un tag ne dépasse pas {0} caractères.", [TAG_NAME_MAX_LENGTH])
  } else if (existingNames.some((other) => other.toLowerCase() === name.toLowerCase())) {
    errors.name = t('Tu as déjà un tag avec ce nom.')
  }
  if (!(TAG_COLORS as readonly string[]).includes(values.color)) {
    errors.color = t('Choisis une couleur parmi celles proposées.')
  }
  return errors
}
