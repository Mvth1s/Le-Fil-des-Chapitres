// Les 9 degrades de couverture du UI kit (data.jsx, objet G), construits sur
// les quatre teintes de la charte. Utilises pour la couverture generee (V4).
// Les arrets sont des tokens CSS (main.css, --cover-*) : le theme sombre les
// assombrit sans changer la teinte.
export const COVER_GRADIENTS = {
  sage: 'linear-gradient(155deg, var(--cover-sage-1) 0%, var(--cover-sage-2) 60%, var(--cover-sage-3) 100%)',
  blue: 'linear-gradient(160deg, var(--cover-blue-1) 0%, var(--cover-blue-2) 55%, var(--cover-blue-3) 100%)',
  rose: 'linear-gradient(165deg, var(--cover-rose-1) 0%, var(--cover-rose-2) 55%, var(--cover-rose-3) 100%)',
  beige: 'linear-gradient(150deg, var(--cover-beige-1) 0%, var(--cover-beige-2) 55%, var(--cover-beige-3) 100%)',
  sageRose: 'linear-gradient(160deg, var(--cover-sage-1) 0%, var(--cover-rose-2) 100%)',
  blueRose: 'linear-gradient(160deg, var(--cover-blue-2) 0%, var(--cover-rose-2) 100%)',
  beigeBlue: 'linear-gradient(160deg, var(--cover-beige-2) 0%, var(--cover-blue-2) 100%)',
  beigeSage: 'linear-gradient(160deg, var(--cover-beige-2) 0%, var(--cover-sage-2) 100%)',
  goldNight: 'linear-gradient(165deg, var(--cover-night-1) 0%, var(--cover-night-2) 60%, var(--cover-night-3) 100%)',
} as const

export type CoverGradientKey = keyof typeof COVER_GRADIENTS

const GRADIENT_LIST: string[] = Object.values(COVER_GRADIENTS)

// Choix deterministe du degrade de la couverture generee (V4) : meme id, meme
// degrade, d'un rendu a l'autre (SSR comme client). Hash 31 classique sur les
// points de code, ramene en entier non signe (>>> 0) pour un modulo positif.
export function coverGradientFor(id: string): string {
  let hash = 0
  for (const char of id) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  return GRADIENT_LIST[hash % GRADIENT_LIST.length] ?? COVER_GRADIENTS.sage
}
