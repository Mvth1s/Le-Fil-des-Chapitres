import db from '@adonisjs/lucid/services/db'
import type { OriginCountry, PublicationStatus, ReleaseFrequency } from '#models/webtoon'
import type { GenreKind } from '#models/genre'
import type { LinkLanguage } from '#models/webtoon_link'
import type { WebtoonTitleLanguage } from '#models/webtoon_title'

/*
| Fiches en liste : catalogue et liste de lecture.
|
| Lues par le query builder et non par les modeles : un modele par fiche, par
| genre de fiche et par titre coutait plus de 300 Mo avec trois lecteurs
| simultanes et 284 fiches, pour 256 Mo disponibles (test de charge du
| 24/12/2026, docs/DEPLOIEMENT.md). Meme choix que data_export.ts. Les
| resumes ne sont pas lus : seule la fiche les affiche.
*/
export interface ListedWebtoon {
  id: string
  title: string
  author: string
  coverUrl: string | null
  chaptersTotal: number | null
  mangaupdatesId: string | null
  mangadexId: string | null
  artist: string | null
  originCountry: OriginCountry | null
  releaseStart: string | null
  releaseEnd: string | null
  latestChapterFr: number | null
  latestChapterEn: number | null
  publicationStatus: PublicationStatus
  releaseDay: number | null
  releaseFrequency: ReleaseFrequency | null
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
  genres: { id: string; name: string; slug: string; kind: GenreKind }[]
  alternativeTitles?: {
    id: string
    webtoonId: string
    title: string
    language: WebtoonTitleLanguage
    createdAt: Date
    updatedAt: Date
  }[]
  links?: { url: string; language: LinkLanguage }[]
}

const COLUMNS = {
  id: 'id',
  title: 'title',
  author: 'author',
  coverUrl: 'cover_url',
  chaptersTotal: 'chapters_total',
  mangaupdatesId: 'mangaupdates_id',
  mangadexId: 'mangadex_id',
  artist: 'artist',
  originCountry: 'origin_country',
  releaseStart: 'release_start',
  releaseEnd: 'release_end',
  latestChapterFr: 'latest_chapter_fr',
  latestChapterEn: 'latest_chapter_en',
  publicationStatus: 'publication_status',
  releaseDay: 'release_day',
  releaseFrequency: 'release_frequency',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  deletedAt: 'deleted_at',
}

/**
 * Fiches actives, triees par titre. ids : seulement celles-ci. titles et
 * links : relations du catalogue ; links jamais sans session (l'appelant
 * decide).
 */
export async function listWebtoons(
  options: { ids?: string[]; titles?: boolean; links?: boolean } = {}
): Promise<ListedWebtoon[]> {
  const { ids, titles = false, links = false } = options
  const query = db.from('webtoons').whereNull('deleted_at').orderBy('title', 'asc').select(COLUMNS)
  if (ids) query.whereIn('id', ids)
  const webtoons: ListedWebtoon[] = await query
  const byId = new Map(webtoons.map((webtoon) => [webtoon.id, webtoon]))
  for (const webtoon of webtoons) {
    webtoon.genres = []
    if (titles) webtoon.alternativeTitles = []
    if (links) webtoon.links = []
  }

  // Un objet par genre, partage par toutes ses fiches.
  const genres: ListedWebtoon['genres'] = await db
    .from('genres')
    .orderBy('kind', 'asc')
    .orderBy('name', 'asc')
    .select('id', 'name', 'slug', 'kind')
  // Relations limitees aux fiches demandees (page du catalogue, liste).
  const pivots: { genre_id: string; webtoon_ids: string[] }[] = await db
    .from('webtoon_genres')
    .if(ids, (relation) => relation.whereIn('webtoon_id', ids!))
    .groupBy('genre_id')
    .select('genre_id')
    .select(db.raw('array_agg(webtoon_id) AS webtoon_ids'))
  const webtoonIdsByGenre = new Map(pivots.map((row) => [row.genre_id, row.webtoon_ids]))
  for (const genre of genres) {
    for (const id of webtoonIdsByGenre.get(genre.id) ?? []) byId.get(id)?.genres.push(genre)
  }

  if (titles) {
    const rows: NonNullable<ListedWebtoon['alternativeTitles']> = await db
      .from('webtoon_titles')
      .if(ids, (relation) => relation.whereIn('webtoon_id', ids!))
      .orderBy('title', 'asc')
      .select({
        id: 'id',
        webtoonId: 'webtoon_id',
        title: 'title',
        language: 'language',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      })
    for (const row of rows) byId.get(row.webtoonId)?.alternativeTitles?.push(row)
  }
  if (links) {
    const rows: { webtoon_id: string; url: string; language: LinkLanguage }[] = await db
      .from('webtoon_links')
      .if(ids, (relation) => relation.whereIn('webtoon_id', ids!))
      .orderBy('position', 'asc')
      .select('webtoon_id', 'url', 'language')
    for (const { webtoon_id: id, url, language } of rows) {
      byId.get(id)?.links?.push({ url, language })
    }
  }
  return webtoons
}
