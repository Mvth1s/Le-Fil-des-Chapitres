import type { Tag } from '~/types/tag'
import type { Webtoon } from '~/types/webtoon'

// Duplique USER_WEBTOON_STATUSES du backend (app/models/user_webtoon.ts) :
// pas de partage de code entre les deux projets Nuxt/AdonisJS distincts.
export const USER_WEBTOON_STATUSES = [
  'reading',
  'completed',
  'on_hold',
  'dropped',
  'plan_to_read',
] as const

export type UserWebtoonStatus = (typeof USER_WEBTOON_STATUSES)[number]

export type ReadingLanguage = 'fr' | 'en'

export interface UserWebtoon {
  id: string
  userId: string
  webtoonId: string
  status: UserWebtoonStatus
  chaptersRead: number
  // Langue de lecture. Absente si le backend n'est pas encore a jour (readingLanguageOf).
  readingLanguage?: ReadingLanguage
  rating: number | null
  comment: string | null
  // Lien de lecture note par le membre, visible de lui seul.
  personalLink: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  updatedAt: string
  // Calcule par le backend (roadmap etape 17) : lecteur a jour d'une serie en
  // cours dont un jour de parution est passe depuis sa derniere progression.
  newChapterLikely: boolean
  webtoon: Webtoon
  // Tags personnels (etape 18), tries par nom. Toujours present, [] si aucun.
  tags: Tag[]
}
