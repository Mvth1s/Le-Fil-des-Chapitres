import vine from '@vinejs/vine'
import { TAGS_PER_USER_LIMIT } from '#models/tag'

/**
 * tagIds de POST et PUT /api/user/list (roadmap etape 18) : liste complete
 * des tags de l'entree (remplacement, pas d'ajout). Absent = inchange,
 * [] = aucun tag. L'appartenance des tags a l'utilisateur est verifiee par
 * le controller (une requete en base, sous verrou).
 */
export const tagIdsSchema = () =>
  vine.array(vine.string().uuid()).maxLength(TAGS_PER_USER_LIMIT).distinct().optional()
