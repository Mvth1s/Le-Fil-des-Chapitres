import { DateTime } from 'luxon'
import Webtoon from '#models/webtoon'
import { deleteLocalCovers } from '#services/cover_storage'

/*
| Corbeille (roadmap etape 19). Un webtoon supprime reste
| TRASH_RETENTION_DAYS jours en corbeille, puis il est supprime
| definitivement (cascade reelle : entrees de liste, historique, tags
| d'entree, titres alternatifs, genres associes), fichier de couverture
| envoyee compris (roadmap etape 21).
|
| Pas de tache planifiee : le backend alwaysdata se met en veille. La purge
| tourne au demarrage du backend (start/trash_purge.ts) et a chaque
| GET /api/trash, ce qui suffit : un element expire n'est visible nulle
| part ailleurs que dans la corbeille.
*/
export const TRASH_RETENTION_DAYS = 30

/** Date a partir de laquelle un element mis en corbeille a deletedAt est purge. */
export function purgeDateOf(deletedAt: DateTime): DateTime {
  return deletedAt.plus({ days: TRASH_RETENTION_DAYS })
}

/**
 * Supprime definitivement les webtoons en corbeille depuis au moins
 * TRASH_RETENTION_DAYS jours a la date now (injectable pour les tests).
 * Renvoie le nombre de webtoons purges.
 */
export async function purgeExpiredTrash(now: DateTime = DateTime.now()): Promise<number> {
  const cutoff = now.minus({ days: TRASH_RETENTION_DAYS })
  const purged = await Webtoon.query()
    .apply((scopes) => scopes.trashed())
    .where('deletedAt', '<=', cutoff.toJSDate())
    .delete()
    .returning(['id', 'cover_url'])
  // Apres le DELETE (deja valide, hors transaction) : un fichier n'est
  // jamais supprime pour un webtoon qui serait reste en base.
  await deleteLocalCovers(purged.map((row: { cover_url: string | null }) => row.cover_url))
  return purged.length
}
