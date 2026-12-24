import type { UserWebtoonStatus } from '~/types/user-webtoon'

export interface StatsTopGenre {
  name: string
  slug: string
  count: number
}

// UserWebtoon.load('webtoon') sans preload imbrique de genres (voir
// stats_controller.ts#index) : contrairement a GET /api/user/list, webtoon
// n'a pas de champ "genres" ici. On ne type donc que ce qui est reellement
// present, plutot que de reutiliser le type UserWebtoon complet.
export interface StatsTopRatedEntry {
  id: string
  chaptersRead: number
  rating: number
  webtoon: {
    id: string
    title: string
    author: string
    coverUrl: string | null
  }
}

export interface Stats {
  totalWebtoons: number
  totalChaptersRead: number
  byStatus: Record<UserWebtoonStatus, number>
  topGenres: StatsTopGenre[]
  distinctGenres: number
  topRated: StatsTopRatedEntry[]
}

// GET /api/stats/activity (roadmap etape 15). Dates au format YYYY-MM-DD,
// jours civils a Paris (fuseau fixe cote backend).
export interface ActivityDay {
  date: string
  chapters: number
}

export interface ActivityStats {
  from: string
  to: string
  timezone: string
  // Uniquement les jours avec au moins un chapitre, tries.
  days: ActivityDay[]
  totalChapters: number
  currentStreak: number
  longestStreak: number
  chaptersThisMonth: number
}
