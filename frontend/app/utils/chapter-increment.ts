import type { UserWebtoon, UserWebtoonStatus } from '~/types/user-webtoon'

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

// +1 propose si le statut le permet et que le total connu n'est pas atteint
// (total inconnu : rien ne borne la progression).
export function canIncrementEntry(
  entry: Pick<UserWebtoon, 'status' | 'chaptersRead'>,
  chaptersTotal: number | null,
  statuses: readonly UserWebtoonStatus[] = DEFAULT_INCREMENT_STATUSES
): boolean {
  return (
    statuses.includes(entry.status) &&
    (chaptersTotal === null || entry.chaptersRead < chaptersTotal)
  )
}
