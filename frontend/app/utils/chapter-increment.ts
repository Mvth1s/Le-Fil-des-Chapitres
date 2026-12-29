import type { UserWebtoon, UserWebtoonStatus } from '~/types/user-webtoon'
import type { Webtoon } from '~/types/webtoon'

/*
 * Statuts pour lesquels le bouton "+1 chapitre" est propose. Par defaut
 * (accueil, liste de lecture) : en cours uniquement. Le catalogue l'ouvre
 * aussi aux titres "a lire" (issue #76) : pas de +1 sur termine, en pause ou
 * abandonne.
 */
export const DEFAULT_INCREMENT_STATUSES: readonly UserWebtoonStatus[] = ['reading']
export const CATALOGUE_INCREMENT_STATUSES: readonly UserWebtoonStatus[] = [
  'plan_to_read',
  'reading',
]

// Total ou s'arrete le +1 : seule une serie terminee en a un (etape 17). Une
// valeur saisie peut le depasser. Pour une serie en cours, en pause ou annulee, chapters_total =
// chapitres parus connus, informatif : le lecteur peut le depasser.
export function chaptersLimit(
  webtoon: Pick<Webtoon, 'chaptersTotal' | 'publicationStatus'>
): number | null {
  return webtoon.publicationStatus === 'finished' ? webtoon.chaptersTotal : null
}

// +1 propose si le statut le permet et que la borne n'est pas atteinte
// (pas de borne : total inconnu ou serie non terminee).
export function canIncrementEntry(
  entry: Pick<UserWebtoon, 'status' | 'chaptersRead'>,
  webtoon: Pick<Webtoon, 'chaptersTotal' | 'publicationStatus'>,
  statuses: readonly UserWebtoonStatus[] = DEFAULT_INCREMENT_STATUSES
): boolean {
  const limit = chaptersLimit(webtoon)
  return statuses.includes(entry.status) && (limit === null || entry.chaptersRead < limit)
}

// Progression affichee sur la carte, le tableau du catalogue et la fiche :
// "12 / 50", "12" (total inconnu), "12 (10 parus)" quand le lecteur a
// depasse les chapitres parus connus d'une serie non terminee.
export function chapterProgressLabel(chaptersRead: number, chaptersTotal: number | null): string {
  if (chaptersTotal === null) return String(chaptersRead)
  if (chaptersRead > chaptersTotal) return t('{0} ({1} parus)', [chaptersRead, chaptersTotal])
  return `${String(chaptersRead)} / ${String(chaptersTotal)}`
}

// Barre de progression en %, plafonnee a 100. null si le total est inconnu (ou 0).
export function progressPercent(chaptersRead: number, chaptersTotal: number | null): number | null {
  return chaptersTotal ? Math.min(100, Math.round((chaptersRead / chaptersTotal) * 100)) : null
}
