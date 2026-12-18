/**
 * Course entre deux requetes : le validator verifie l'unicite, mais une
 * autre requete peut inserer le meme titre entre sa verification et
 * l'INSERT. PostgreSQL rejette alors l'ecriture (code 23505,
 * unique_violation) : sans traitement, l'erreur remonterait en 500.
 * Cette fonction traduit cette violation en corps 422 au meme format que
 * les erreurs VineJS, pour que le frontend l'affiche sur le bon champ.
 * Renvoie null pour toute autre erreur (a relancer telle quelle).
 */
const FIELD_BY_CONSTRAINT: Record<string, string> = {
  webtoons_title_unique: 'title',
  webtoon_titles_webtoon_id_normalized_title_unique: 'alternativeTitles',
}

export function uniqueViolationErrors(error: unknown) {
  const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string }
  if (code !== '23505') return null
  const field = (constraint && FIELD_BY_CONSTRAINT[constraint]) ?? 'title'
  return {
    errors: [{ message: 'The title has already been taken', rule: 'database.unique', field }],
  }
}
