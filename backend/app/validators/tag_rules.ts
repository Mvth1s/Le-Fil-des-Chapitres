import vine, { SimpleMessagesProvider } from '@vinejs/vine'
import type { Database } from '@adonisjs/lucid/database'
import { TAG_COLORS, TAG_NAME_MAX_LENGTH } from '#models/tag'

/**
 * Regles communes a la creation et a la mise a jour d'un tag (roadmap
 * etape 18). Le validator recoit l'utilisateur courant (et le tag modifie,
 * a exclure de la recherche) en metadonnees : l'unicite du nom est propre
 * a chaque utilisateur et insensible a la casse, comme l'index
 * tags_user_id_lower_name_unique.
 */
export interface TagValidatorMeta {
  userId: string
  tagId?: string
}

export function tagNameSchema() {
  return vine
    .string()
    .trim()
    .minLength(1)
    .maxLength(TAG_NAME_MAX_LENGTH)
    .unique(async (db: Database, value, field) => {
      const { userId, tagId } = field.meta as TagValidatorMeta
      const query = db
        .from('tags')
        .where('user_id', userId)
        .whereRaw('lower(name) = lower(?)', [value])
      if (tagId) query.whereNot('id', tagId)
      return !(await query.first())
    })
}

export function tagColorSchema() {
  return vine.enum(TAG_COLORS)
}

// Messages en francais, affiches tels quels sous le champ par le frontend.
export const tagMessages = new SimpleMessagesProvider({
  'name.required': 'Indique un nom de tag.',
  'name.minLength': 'Indique un nom de tag.',
  'name.maxLength': `Le nom d'un tag ne dépasse pas ${TAG_NAME_MAX_LENGTH} caractères.`,
  'name.database.unique': 'Tu as déjà un tag avec ce nom.',
  'color.required': 'Choisis une couleur.',
  'color.enum': 'Choisis une couleur parmi celles proposées.',
})
