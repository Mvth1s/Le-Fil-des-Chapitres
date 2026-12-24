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
  // Index unique partiel (WHERE deleted_at IS NULL), roadmap etape 19.
  webtoons_title_active_unique: 'title',
  webtoon_titles_webtoon_id_normalized_title_unique: 'alternativeTitles',
}

export function uniqueViolationErrors(error: unknown) {
  const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string }
  if (code !== '23505') return null
  const field = (constraint && FIELD_BY_CONSTRAINT[constraint]) ?? 'title'
  return {
    errors: [{ message: 'Ce titre est déjà dans le catalogue.', rule: 'database.unique', field }],
  }
}

/**
 * Meme traduction pour le nom d'un tag (etape 18) : seule la violation de
 * l'index tags_user_id_lower_name_unique devient une 422 sur `name`, avec
 * le message du validator (tag_rules.ts). Toute autre erreur : null.
 */
export function tagNameTakenErrors(error: unknown) {
  const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string }
  if (code !== '23505' || constraint !== 'tags_user_id_lower_name_unique') return null
  return {
    errors: [{ message: 'Tu as déjà un tag avec ce nom.', rule: 'database.unique', field: 'name' }],
  }
}

/**
 * Meme traduction pour l'inscription (etape 24) : deux inscriptions
 * simultanees avec le meme pseudo ou le meme e-mail passent toutes deux le
 * validator, la seconde est rejetee par un index unique. Toute autre
 * erreur : null.
 */
const ACCOUNT_FIELD_BY_CONSTRAINT: Record<string, { field: string; message: string }> = {
  users_lower_username_unique: { field: 'username', message: 'Ce pseudo est déjà pris.' },
  users_username_unique: { field: 'username', message: 'Ce pseudo est déjà pris.' },
  users_lower_email_unique: {
    field: 'email',
    message: 'Un compte existe déjà avec cette adresse e-mail.',
  },
}

export function accountTakenErrors(error: unknown) {
  const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string }
  const match = constraint ? ACCOUNT_FIELD_BY_CONSTRAINT[constraint] : undefined
  if (code !== '23505' || !match) return null
  return { errors: [{ message: match.message, rule: 'database.unique', field: match.field }] }
}
