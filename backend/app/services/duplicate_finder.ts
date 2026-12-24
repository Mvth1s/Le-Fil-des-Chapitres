import db from '@adonisjs/lucid/services/db'
import type { DatabaseQueryBuilderContract } from '@adonisjs/lucid/types/querybuilder'
import { normalizeTitle } from '#services/title_normalizer'

export const MAX_DUPLICATE_RESULTS = 5
// Longueur minimale (forme normalisee) pour qu'une inclusion compte comme
// "proche" : en dessous, des titres courts ("the", "god") ressortiraient
// partout.
export const MIN_CONTAINED_LENGTH = 4

// Candidats lus par requete. Les egalites sont triees en premier AVANT cette
// limite : un titre egal ressort meme si beaucoup de titres le contiennent.
const CANDIDATE_LIMIT = 50

export interface PossibleDuplicate {
  id: string
  title: string
  // Titre (principal ou alternatif, tel que saisi) qui a provoque la
  // correspondance.
  matchedTitle: string
}

interface Row {
  id: string
  title: string
  matched_title: string
  normalized_title: string
}

/**
 * Webtoons actifs (hors corbeille) dont un titre (principal ou alternatif) est egal ou proche du
 * titre donne, apres normalisation (roadmap etape 16) :
 * - egal : memes formes normalisees ;
 * - proche : l'une contient l'autre, la plus courte faisant au moins
 *   MIN_CONTAINED_LENGTH caracteres.
 * Un webtoon n'apparait qu'une fois. Ordre : egalites d'abord, puis titre.
 * Les formes normalisees ne contiennent ni "%" ni "_" (voir
 * title_normalizer.ts) : elles servent de motif LIKE sans echappement.
 */
export async function findPossibleDuplicates(
  title: string,
  excludeId?: string
): Promise<PossibleDuplicate[]> {
  const normalized = normalizeTitle(title)
  if (normalized === '') return []

  const matches = (column: string) => (query: DatabaseQueryBuilderContract) => {
    query.where(column, normalized)
    if (normalized.length >= MIN_CONTAINED_LENGTH) {
      query.orWhere(column, 'like', `%${normalized}%`)
    }
    query.orWhereRaw(`char_length(${column}) >= ? and ? like '%' || ${column} || '%'`, [
      MIN_CONTAINED_LENGTH,
      normalized,
    ])
  }

  const mainQuery = db
    .from('webtoons')
    .select('id', 'title', 'title as matched_title', 'normalized_title')
    .where(matches('normalized_title'))
    // Corbeille (roadmap etape 19) : un webtoon supprime n'est pas un doublon.
    .whereNull('deleted_at')
    .orderByRaw('(normalized_title = ?) desc', [normalized])
    .orderBy('title', 'asc')
    .limit(CANDIDATE_LIMIT)
  const alternativeQuery = db
    .from('webtoon_titles')
    .join('webtoons', 'webtoons.id', 'webtoon_titles.webtoon_id')
    .select(
      'webtoons.id',
      'webtoons.title',
      'webtoon_titles.title as matched_title',
      'webtoon_titles.normalized_title'
    )
    .where(matches('webtoon_titles.normalized_title'))
    .whereNull('webtoons.deleted_at')
    .orderByRaw('(webtoon_titles.normalized_title = ?) desc', [normalized])
    .orderBy('webtoons.title', 'asc')
    .limit(CANDIDATE_LIMIT)
  if (excludeId) {
    mainQuery.whereNot('id', excludeId)
    alternativeQuery.whereNot('webtoons.id', excludeId)
  }

  // Lignes du titre principal en premier : a egalite, c'est lui qui est
  // retenu comme matchedTitle.
  const rows: Row[] = [...(await mainQuery), ...(await alternativeQuery)]
  const best = new Map<string, { row: Row; exact: boolean }>()
  for (const row of rows) {
    const exact = row.normalized_title === normalized
    const current = best.get(row.id)
    if (!current || (exact && !current.exact)) {
      best.set(row.id, { row, exact })
    }
  }

  return [...best.values()]
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        a.row.title.localeCompare(b.row.title, 'fr', { sensitivity: 'base' })
    )
    .slice(0, MAX_DUPLICATE_RESULTS)
    .map(({ row }) => ({ id: row.id, title: row.title, matchedTitle: row.matched_title }))
}
