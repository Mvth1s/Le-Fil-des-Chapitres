// Ligne du journal de progression (backend app/models/reading_log.ts).
export interface ReadingLog {
  id: string
  userWebtoonId: string
  chaptersBefore: number
  chaptersAfter: number
  createdAt: string
}

// Format du paginator Lucid, cles en camelCase.
export interface PaginationMeta {
  total: number
  perPage: number
  currentPage: number
  lastPage: number
  firstPage: number
  firstPageUrl: string
  lastPageUrl: string
  nextPageUrl: string | null
  previousPageUrl: string | null
}

export interface ReadingLogPage {
  meta: PaginationMeta
  data: ReadingLog[]
}
