// genre : famille (Action), theme : sujet (Murim), public : lectorat (Shonen).
export type GenreKind = 'genre' | 'public' | 'theme'

export interface Genre {
  id: string
  name: string
  slug: string
  kind: GenreKind
}

// Dupliquent LINK_LANGUAGES et ORIGIN_COUNTRIES du backend.
export const LINK_LANGUAGES = ['fr', 'en', 'ko', 'ja', 'zh', 'other'] as const
export type LinkLanguage = (typeof LINK_LANGUAGES)[number]

export interface WebtoonLink {
  url: string
  language: LinkLanguage
}

export const ORIGIN_COUNTRIES = [
  'KR',
  'CN',
  'JP',
  'TW',
  'TH',
  'ID',
  'VN',
  'FR',
  'BE',
  'ES',
  'IT',
  'GB',
  'US',
  'CA',
] as const
export type OriginCountry = (typeof ORIGIN_COUNTRIES)[number]

// Informations facultatives d'une fiche. null = inconnu.
export interface WebtoonDetails {
  // Resumes : absents de GET /api/webtoons, qui ne sert pas a les lire.
  // Resume francais redige pour le site, faute de mieux.
  descriptionFrBySite?: boolean
  descriptionFr?: string | null
  descriptionEn?: string | null
  // Sources suivies par le releve de nuit.
  mangaupdatesId?: string | null
  mangadexId?: string | null
  artist?: string | null
  originCountry?: OriginCountry | null
  // "AAAA", "AAAA-MM" ou "AAAA-MM-JJ".
  releaseStart?: string | null
  releaseEnd?: string | null
  // Dernier chapitre connu par langue (releve chaque nuit par le backend).
  latestChapterFr?: number | null
  latestChapterEn?: number | null
  // Premier = principal. Absent sans session.
  links?: WebtoonLink[]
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

export interface Webtoon extends WebtoonDetails {
  id: string
  title: string
  author: string
  coverUrl: string | null
  chaptersTotal: number | null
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
export interface WebtoonFormPayload extends WebtoonDetails {
  title: string
  author: string
  // null efface la valeur, absent la laisse inchangee.
  coverUrl?: string | null
  chaptersTotal?: number | null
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

// Resultat de GET /api/catalogue-lookup : titre trouve sur MangaUpdates.
export interface LookupResult {
  sourceId: string
  title: string
  type: string
  year: string | null
  // Miniature.
  coverUrl: string | null
  // Fiche existante du catalogue, null sinon.
  webtoonId: string | null
}

// GET /api/catalogue-lookup/:sourceId : champs du formulaire d'ajout.
export interface LookupDetails extends WebtoonDetails {
  title: string
  author: string | null
  coverUrl: string | null
  publicationStatus: PublicationStatus
  chaptersTotal: number | null
  alternativeTitles: { title: string; language: TitleLanguage }[]
  genres: Genre[]
  duplicates: PossibleDuplicate[]
}

// Element de GET /api/reading-sites.
export interface ReadingSite {
  host: string
  links: number
}

// Element de GET /api/trash (roadmap etape 19) : webtoon en corbeille, avec
// la date de suppression definitive automatique (deletedAt + 30 jours).
export interface TrashedWebtoon extends Webtoon {
  deletedAt: string
  purgeAt: string
}
