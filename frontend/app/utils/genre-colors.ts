export type GenreTone = 'sage' | 'blue' | 'rose' | 'beige' | 'neutral'

export interface TagColors {
  bg: string
  fg: string
}

// Tokens CSS (main.css) : la teinte claire de la couleur en fond, son encre
// en texte. Les valeurs changent avec le theme ; chaque couple depasse 4.5:1
// dans les deux themes (tests/utils/design-tokens.spec.ts). En clair, le
// texte beige du UI kit (#7E6A3B, 4.32:1) est assombri (--color-beige-ink).
export const GENRE_TONE_COLORS: Record<GenreTone, TagColors> = {
  sage: { bg: 'var(--color-primary-tint)', fg: 'var(--color-primary-ink)' },
  blue: { bg: 'var(--color-blue-tint)', fg: 'var(--color-blue-ink)' },
  rose: { bg: 'var(--color-rose-tint)', fg: 'var(--color-rose-ink)' },
  beige: { bg: 'var(--color-beige-tint)', fg: 'var(--color-beige-ink)' },
  neutral: { bg: 'var(--color-bg-sunken)', fg: 'var(--color-text)' },
}

// Les genres du referentiel (backend genre_seeder.ts), indexes par nom. Themes
// et public gardent le ton neutre : la couleur distingue les genres.
export const GENRE_TONES: Record<string, GenreTone> = {
  'Action': 'sage',
  'Comédie': 'sage',
  'Sports': 'sage',
  'Historique': 'sage',
  'Arts martiaux': 'sage',
  'Aventure': 'sage',
  'Super-héros': 'sage',
  'Romance': 'rose',
  'Horreur': 'rose',
  'Isekai': 'rose',
  "Boys' Love": 'rose',
  "Girls' Love": 'rose',
  'Fantasy': 'beige',
  'Drame': 'beige',
  'Tranche de vie': 'beige',
  'Tragédie': 'beige',
  'Thriller': 'blue',
  'Mystère': 'blue',
  'Surnaturel': 'blue',
  'Science-Fiction': 'blue',
  'Crime': 'blue',
  'Mecha': 'blue',
  'Psychologique': 'blue',
}

// Repli neutre : themes, public et genre inconnu.
export function genreColors(name: string): TagColors {
  return GENRE_TONE_COLORS[GENRE_TONES[name] ?? 'neutral']
}
