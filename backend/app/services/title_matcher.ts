import db from '@adonisjs/lucid/services/db'
import { normalizeTitle } from '#services/title_normalizer'

/*
| Titres proches d'une recherche sans resultat ("omnicient reader" trouve
| "Omniscient Reader"). Comparaison par groupes de trois lettres, comme
| l'extension pg_trgm de PostgreSQL, faite ici pour ne pas dependre d'une
| extension que l'hebergeur pourrait refuser. Appelee seulement quand la
| recherche exacte ne trouve rien.
*/
const MIN_LENGTH = 4
/** Part des groupes de la recherche qui doivent se retrouver dans le titre. */
const MIN_SCORE = 0.55
const MAX_MATCHES = 12

function trigrams(text: string) {
  const found = new Set<string>()
  for (const word of normalizeTitle(text).split(' ')) {
    const padded = `  ${word} `
    for (let index = 0; index + 3 <= padded.length; index++) {
      found.add(padded.slice(index, index + 3))
    }
  }
  return found
}

/**
 * 0 a 1 : part de la recherche presente dans le titre. A egalite, un titre
 * court passe devant : "Solo Leveling" avant "Solo Leveling: Ragnarok".
 */
export function titleScore(search: string, title: string) {
  const wanted = trigrams(search)
  const known = trigrams(title)
  const shared = [...wanted].filter((part) => known.has(part)).length
  return shared / wanted.size + (shared / (wanted.size + known.size)) * 0.01
}

/** Identifiants des fiches, la plus proche d'abord. */
export async function closestWebtoons(search: string): Promise<string[]> {
  if (normalizeTitle(search).length < MIN_LENGTH) return []
  const titles: { id: string; title: string }[] = await db
    .from('webtoons')
    .whereNull('deleted_at')
    .select('id', 'title')
    .unionAll((query) => {
      query
        .from('webtoon_titles')
        .join('webtoons', 'webtoons.id', 'webtoon_titles.webtoon_id')
        .whereNull('webtoons.deleted_at')
        .select('webtoons.id', 'webtoon_titles.title')
    })
  const best = new Map<string, number>()
  for (const { id, title } of titles) {
    const score = titleScore(search, title)
    if (score >= MIN_SCORE && score > (best.get(id) ?? 0)) best.set(id, score)
  }
  return [...best]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_MATCHES)
    .map(([id]) => id)
}
