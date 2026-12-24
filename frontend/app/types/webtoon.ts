export interface Genre {
  id: string
  name: string
  slug: string
}

// Duplique WEBTOON_TITLE_LANGUAGES du backend (app/models/webtoon_title.ts).
export const TITLE_LANGUAGES = ['fr', 'en', 'ko', 'ja', 'other'] as const

export type TitleLanguage = (typeof TITLE_LANGUAGES)[number]

// Rythme de parution (roadmap etape 17). Dupliquent PUBLICATION_STATUSES et
// RELEASE_FREQUENCIES du backend (app/models/webtoon.ts).
export const PUBLICATION_STATUSES = ['ongoing', 'hiatus', 'finished', 'cancelled'] as const
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number]

export const RELEASE_FREQUENCIES = ['weekly', 'biweekly', 'monthly', 'irregular'] as const
export type ReleaseFrequency = (typeof RELEASE_FREQUENCIES)[number]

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
  publicationStatus: PublicationStatus
  // Jour de parution habituel : 0 = lundi ... 6 = dimanche. null = inconnu.
  releaseDay: number | null
  releaseFrequency: ReleaseFrequency | null
  createdAt: string
  updatedAt: string
  // Corbeille (roadmap etape 19) : null pour un webtoon actif. Absent des
  // reponses anterieures a l'etape 19 (donnees de test).
  deletedAt?: string | null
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
  // null efface la valeur, absent la laisse inchangee.
  description?: string | null
  coverUrl?: string | null
  chaptersTotal?: number | null
  link?: string | null
  // Toujours envoyes : null efface le jour ou la frequence.
  publicationStatus: PublicationStatus
  releaseDay: number | null
  releaseFrequency: ReleaseFrequency | null
  genreIds: string[]
  // Toujours envoye : remplace la liste complete cote backend.
  alternativeTitles: Array<{ title: string; language: TitleLanguage }>
}

// Couverture choisie dans le formulaire (roadmap etape 21), traitee par la
// page APRES l'enregistrement du webtoon : file = fichier a envoyer
// (POST /api/webtoons/:id/cover), remove = retirer la couverture envoyee
// (DELETE /api/webtoons/:id/cover). Les deux a null / false : rien a faire.
export interface WebtoonCoverChange {
  file: File | null
  remove: boolean
}

// Element de GET /api/trash (roadmap etape 19) : webtoon en corbeille, avec
// la date de suppression definitive automatique (deletedAt + 30 jours).
export interface TrashedWebtoon extends Webtoon {
  deletedAt: string
  purgeAt: string
}
