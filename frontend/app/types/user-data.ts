import type { UserWebtoonStatus } from '~/types/user-webtoon'

// Rapport de POST /api/user/import (roadmap etape 20). Duplique
// ImportReport du backend (app/services/data_import.ts).

export type WebtoonResolution = 'existing' | 'create' | 'restore'

export interface ImportItem {
  // Position de l'entree dans le fichier (0 = premiere).
  index: number
  title: string
  webtoon: WebtoonResolution
  warnings: string[]
}

export interface ProgressSnapshot {
  status: UserWebtoonStatus
  chaptersRead: number
  rating: number | null
}

export interface ImportConflict {
  index: number
  title: string
  kept: 'existing' | 'imported'
  existing: ProgressSnapshot
  imported: ProgressSnapshot
}

export interface ImportError {
  index: number | null
  title: string | null
  message: string
}

export interface ImportReport {
  mode: 'preview' | 'apply'
  applied: boolean
  summary: {
    toCreate: number
    toUpdate: number
    unchanged: number
    conflicts: number
    errors: number
    webtoonsToCreate: number
    webtoonsToRestore: number
    tagsToCreate: number
  }
  toCreate: ImportItem[]
  toUpdate: ImportItem[]
  unchanged: ImportItem[]
  conflicts: ImportConflict[]
  errors: ImportError[]
  tagsToCreate: string[]
}
