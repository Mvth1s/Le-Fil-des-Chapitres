// Duplique TAG_COLORS du backend (app/models/tag.ts) : cles des couleurs de
// la charte, jamais d'hexadecimal libre.
export const TAG_COLORS = ['primary', 'blue', 'rose', 'beige', 'accent'] as const

export type TagColor = (typeof TAG_COLORS)[number]

// Memes bornes que le backend (models/tag.ts).
export const TAG_NAME_MAX_LENGTH = 40
export const TAGS_PER_USER_LIMIT = 50

// Tag personnel (roadmap etape 18), tel que renvoye dans `tags` d'une entree
// de GET /api/user/list.
export interface Tag {
  id: string
  userId: string
  name: string
  color: TagColor
  createdAt: string
  updatedAt: string
}

// Reponse de GET /api/user/tags : le tag et son nombre d'entrees.
export interface TagWithCount extends Tag {
  entriesCount: number
}
