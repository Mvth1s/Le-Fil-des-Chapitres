export interface Genre {
  id: string
  name: string
  slug: string
}

// Duplique WEBTOON_TITLE_LANGUAGES du backend (app/models/webtoon_title.ts).
export const TITLE_LANGUAGES = ['fr', 'en', 'ko', 'ja', 'other'] as const

export type TitleLanguage = (typeof TITLE_LANGUAGES)[number]

export interface AlternativeTitle {
  id: string
  webtoonId: string
  title: string
  language: TitleLanguage
  createdAt: string
  updatedAt: string
}

// Reponse de GET /api/webtoons/check-duplicate : webtoon existant dont un
// titre (principal ou alternatif, matchedTitle) est egal ou proche.
export interface PossibleDuplicate {
  id: string
  title: string
  matchedTitle: string
}

export interface Webtoon {
  id: string
  title: string
  author: string
  description: string | null
  coverUrl: string | null
  chaptersTotal: number | null
  link: string | null
  createdAt: string
  updatedAt: string
  genres: Genre[]
  // Renvoye par GET /api/webtoons et /api/webtoons/:id, absent des webtoons
  // imbriques dans la liste de lecture (non precharge).
  alternativeTitles?: AlternativeTitle[]
}

// Payload envoye a POST /api/webtoons et PUT /api/webtoons/:id. Les champs
// optionnels absents (undefined) ne sont pas serialises dans le JSON envoye :
// cote backend, un champ absent signifie "ne pas modifier" (voir
// webtoons_controller.ts#update), pas "effacer".
export interface WebtoonFormPayload {
  title: string
  author: string
  description?: string
  coverUrl?: string
  chaptersTotal?: number
  link?: string
  genreIds: string[]
  // Toujours envoye : remplace la liste complete cote backend.
  alternativeTitles: Array<{ title: string; language: TitleLanguage }>
}
