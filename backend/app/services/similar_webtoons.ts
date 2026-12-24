import db from '@adonisjs/lucid/services/db'
import { listWebtoons, type ListedWebtoon } from '#services/catalogue_list'

const MAX_SIMILAR = 4
/** Un seul genre commun (Action...) rapprocherait la moitie du catalogue. */
const MIN_SHARED = 2

/**
 * Fiches actives les plus proches par genres et themes, la plus proche
 * d'abord. Un genre rare compte plus qu'un genre courant (poids en
 * logarithme), et la part commune est rapportee a l'ensemble des genres des
 * deux fiches : sinon les fiches aux genres nombreux gagneraient toujours.
 * Vide si la fiche n'existe pas ou est en corbeille.
 */
export async function similarWebtoons(id: string): Promise<ListedWebtoon[]> {
  const { rows } = await db.rawQuery<{ rows: { webtoon_id: string }[] }>(
    `WITH pivots AS (
       SELECT webtoon_id, genre_id FROM webtoon_genres
       JOIN webtoons ON webtoons.id = webtoon_id AND deleted_at IS NULL
     ),
     weights AS (
       SELECT genre_id,
         ln(1 + (SELECT count(DISTINCT webtoon_id) FROM pivots)::float / count(*)) AS weight
       FROM pivots GROUP BY genre_id
     ),
     totals AS (
       SELECT webtoon_id, sum(weight) AS total
       FROM pivots JOIN weights USING (genre_id) GROUP BY webtoon_id
     ),
     shared AS (
       SELECT other.webtoon_id, sum(weight) AS weight, count(*) AS genres
       FROM pivots own
       JOIN pivots other ON other.genre_id = own.genre_id AND other.webtoon_id <> own.webtoon_id
       JOIN weights ON weights.genre_id = own.genre_id
       WHERE own.webtoon_id = :id
       GROUP BY other.webtoon_id
     )
     SELECT shared.webtoon_id
     FROM shared
     JOIN totals ON totals.webtoon_id = shared.webtoon_id
     JOIN totals own ON own.webtoon_id = :id
     WHERE shared.genres >= :minShared
     ORDER BY shared.weight / (totals.total + own.total - shared.weight) DESC, shared.webtoon_id
     LIMIT :limit`,
    { id, minShared: MIN_SHARED, limit: MAX_SIMILAR }
  )
  const ids = rows.map((row) => row.webtoon_id)
  if (ids.length === 0) return []
  const webtoons = await listWebtoons({ ids })
  return webtoons.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
}
