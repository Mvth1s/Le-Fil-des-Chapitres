import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { ReadingLanguage, UserWebtoonStatus } from '#models/user_webtoon'
import type { PublicationStatus, ReleaseFrequency, OriginCountry } from '#models/webtoon'
import type { LinkLanguage } from '#models/webtoon_link'
import type { WebtoonTitleLanguage } from '#models/webtoon_title'
import { EXPORT_FORMAT_VERSION } from '#validators/import_data'

/*
| Export des donnees de l'utilisateur (roadmap etape 20). Format decrit
| champ par champ dans docs/FORMAT_EXPORT.md :
| - JSON versionne : tout ce qu'il faut pour reconstruire la liste
|   (catalogue des titres lus, progression, tags, historique). C'est le
|   seul format reimportable ;
| - CSV : vue a plat, une ligne par entree, pour un tableur.
| Seules les entrees visibles sont exportees (pas celles d'un webtoon en
| corbeille).
*/

export const EXPORT_TIMEZONE = 'Europe/Paris'

export interface ExportedHistoryLine {
  before: number
  after: number
  createdAt: string
}

export interface ExportedEntry {
  webtoon: {
    title: string
    author: string
    descriptionFr: string | null
    descriptionEn: string | null
    mangaupdatesId: string | null
    mangadexId: string | null
    coverUrl: string | null
    links: { url: string; language: LinkLanguage }[]
    artist: string | null
    originCountry: OriginCountry | null
    releaseStart: string | null
    releaseEnd: string | null
    latestChapterFr: number | null
    latestChapterEn: number | null
    chaptersTotal: number | null
    genres: string[]
    alternativeTitles: { title: string; language: WebtoonTitleLanguage }[]
    publicationStatus: PublicationStatus
    releaseDay: number | null
    releaseFrequency: ReleaseFrequency | null
  }
  status: UserWebtoonStatus
  chaptersRead: number
  readingLanguage: ReadingLanguage
  rating: number | null
  comment: string | null
  personalLink: string | null
  startedAt: string | null
  finishedAt: string | null
  tags: string[]
  history: ExportedHistoryLine[]
}

export interface ExportDocument {
  version: typeof EXPORT_FORMAT_VERSION
  exportedAt: string
  entries: ExportedEntry[]
  tags: { name: string; color: string }[]
}

const byName = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' })

// Paquets des listes IN (...) : 500 ids par requete.
const CHUNK_SIZE = 500

function chunk<T>(values: T[]): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < values.length; i += CHUNK_SIZE) chunks.push(values.slice(i, i + CHUNK_SIZE))
  return chunks
}

/** Ajoute value a la liste de key (Map de listes). */
function push<V>(map: Map<string, V[]>, key: string, value: V) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

interface EntryRow {
  id: string
  webtoon_id: string
  status: UserWebtoonStatus
  chapters_read: number
  reading_language: ReadingLanguage
  // DECIMAL renvoye en string par le driver pg (voir models/user_webtoon.ts).
  rating: string | null
  comment: string | null
  personal_link: string | null
  started_at: string | null
  finished_at: string | null
  title: string
  author: string
  description_fr: string | null
  description_en: string | null
  mangaupdates_id: string | null
  mangadex_id: string | null
  cover_url: string | null
  artist: string | null
  origin_country: OriginCountry | null
  release_start: string | null
  release_end: string | null
  latest_chapter_fr: number | null
  latest_chapter_en: number | null
  chapters_total: number | null
  publication_status: PublicationStatus
  release_day: number | null
  release_frequency: ReleaseFrequency | null
}

/**
 * Document d'export complet de l'utilisateur.
 *
 * Lecture par le query builder, sans modeles Lucid : un modele par ligne
 * (entree, webtoon, genre, tag et surtout ligne d'historique) coutait pres
 * d'1 Go de memoire pour 2 000 entrees et 100 000 lignes d'historique,
 * bien au-dela des 256 Mo du backend. Seules les colonnes utiles sont
 * lues, en objets simples ; les relations et l'historique par paquets de
 * 500 entrees. Le format de sortie est inchange.
 */
export async function buildExport(
  userId: string,
  now: DateTime = DateTime.now()
): Promise<ExportDocument> {
  // Entrees visibles (meme condition que le scope UserWebtoon.visible).
  const entries: EntryRow[] = await db
    .from('user_webtoons')
    .join('webtoons', 'webtoons.id', 'user_webtoons.webtoon_id')
    .where('user_webtoons.user_id', userId)
    .whereNull('webtoons.deleted_at')
    .select(
      'user_webtoons.id',
      'user_webtoons.webtoon_id',
      'user_webtoons.status',
      'user_webtoons.chapters_read',
      'user_webtoons.reading_language',
      'user_webtoons.rating',
      'user_webtoons.comment',
      'user_webtoons.personal_link',
      'webtoons.title',
      'webtoons.author',
      'webtoons.description_fr',
      'webtoons.description_en',
      'webtoons.mangaupdates_id',
      'webtoons.mangadex_id',
      'webtoons.cover_url',
      'webtoons.artist',
      'webtoons.origin_country',
      'webtoons.release_start',
      'webtoons.release_end',
      'webtoons.latest_chapter_fr',
      'webtoons.latest_chapter_en',
      'webtoons.chapters_total',
      'webtoons.publication_status',
      'webtoons.release_day',
      'webtoons.release_frequency'
    )
    .select(
      db.raw(`to_char(user_webtoons.started_at, 'YYYY-MM-DD') as started_at`),
      db.raw(`to_char(user_webtoons.finished_at, 'YYYY-MM-DD') as finished_at`)
    )

  const tags: { name: string; color: string }[] = await db
    .from('tags')
    .where('user_id', userId)
    .orderByRaw('lower(name) asc')
    .select('name', 'color')

  const genresByWebtoon = new Map<string, string[]>()
  const titlesByWebtoon = new Map<string, { title: string; language: WebtoonTitleLanguage }[]>()
  const linksByWebtoon = new Map<string, { url: string; language: LinkLanguage }[]>()
  const tagsByEntry = new Map<string, string[]>()
  const historyByEntry = new Map<string, ExportedHistoryLine[]>()

  for (const part of chunk(entries)) {
    const webtoonIds = part.map((entry) => entry.webtoon_id)
    const entryIds = part.map((entry) => entry.id)

    const genreRows: { webtoon_id: string; slug: string }[] = await db
      .from('webtoon_genres')
      .join('genres', 'genres.id', 'webtoon_genres.genre_id')
      .whereIn('webtoon_genres.webtoon_id', webtoonIds)
      .select('webtoon_genres.webtoon_id', 'genres.slug')
    for (const row of genreRows) push(genresByWebtoon, row.webtoon_id, row.slug)

    const titleRows: { webtoon_id: string; title: string; language: WebtoonTitleLanguage }[] =
      await db
        .from('webtoon_titles')
        .whereIn('webtoon_id', webtoonIds)
        .select('webtoon_id', 'title', 'language')
    for (const row of titleRows) {
      push(titlesByWebtoon, row.webtoon_id, { title: row.title, language: row.language })
    }

    const linkRows: { webtoon_id: string; url: string; language: LinkLanguage }[] = await db
      .from('webtoon_links')
      .whereIn('webtoon_id', webtoonIds)
      .orderBy('position', 'asc')
      .select('webtoon_id', 'url', 'language')
    for (const row of linkRows) {
      push(linksByWebtoon, row.webtoon_id, { url: row.url, language: row.language })
    }

    const tagRows: { user_webtoon_id: string; name: string }[] = await db
      .from('user_webtoon_tags')
      .join('tags', 'tags.id', 'user_webtoon_tags.tag_id')
      .whereIn('user_webtoon_tags.user_webtoon_id', entryIds)
      .select('user_webtoon_tags.user_webtoon_id', 'tags.name')
    for (const row of tagRows) push(tagsByEntry, row.user_webtoon_id, row.name)

    const logRows: {
      user_webtoon_id: string
      chapters_before: number
      chapters_after: number
      created_at: Date
    }[] = await db
      .from('reading_logs')
      .whereIn('user_webtoon_id', entryIds)
      .orderBy('created_at', 'asc')
      .orderBy('id', 'asc')
      .select('user_webtoon_id', 'chapters_before', 'chapters_after', 'created_at')
    for (const row of logRows) {
      push(historyByEntry, row.user_webtoon_id, {
        before: row.chapters_before,
        after: row.chapters_after,
        // timestamptz lu en Date par le driver pg : ISO 8601 en UTC.
        createdAt: row.created_at.toISOString(),
      })
    }
  }

  const exported = entries.map((entry): ExportedEntry => ({
    webtoon: {
      title: entry.title,
      author: entry.author,
      descriptionFr: entry.description_fr,
      descriptionEn: entry.description_en,
      mangaupdatesId: entry.mangaupdates_id,
      mangadexId: entry.mangadex_id,
      coverUrl: entry.cover_url,
      links: linksByWebtoon.get(entry.webtoon_id) ?? [],
      artist: entry.artist,
      originCountry: entry.origin_country,
      releaseStart: entry.release_start,
      releaseEnd: entry.release_end,
      latestChapterFr: entry.latest_chapter_fr,
      latestChapterEn: entry.latest_chapter_en,
      chaptersTotal: entry.chapters_total,
      genres: (genresByWebtoon.get(entry.webtoon_id) ?? []).sort(),
      alternativeTitles: (titlesByWebtoon.get(entry.webtoon_id) ?? []).sort((a, b) =>
        byName(a.title, b.title)
      ),
      publicationStatus: entry.publication_status,
      releaseDay: entry.release_day,
      releaseFrequency: entry.release_frequency,
    },
    status: entry.status,
    chaptersRead: entry.chapters_read,
    readingLanguage: entry.reading_language,
    rating: entry.rating === null ? null : Number(entry.rating),
    comment: entry.comment,
    personalLink: entry.personal_link,
    startedAt: entry.started_at,
    finishedAt: entry.finished_at,
    tags: (tagsByEntry.get(entry.id) ?? []).sort(byName),
    history: historyByEntry.get(entry.id) ?? [],
  }))
  exported.sort((a, b) => byName(a.webtoon.title, b.webtoon.title))

  return {
    version: EXPORT_FORMAT_VERSION,
    exportedAt: now.toUTC().toISO()!,
    entries: exported,
    tags,
  }
}

/** Nom du fichier telecharge : le-fil-des-chapitres-AAAA-MM-JJ.json|csv (date de Paris). */
export function exportFileName(format: 'json' | 'csv', now: DateTime = DateTime.now()) {
  return `le-fil-des-chapitres-${now.setZone(EXPORT_TIMEZONE).toISODate()}.${format}`
}

/*
| CSV (RFC 4180, ecrit a la main pour ne pas ajouter de dependance) :
| - separateur ";" : c'est celui qu'Excel et LibreOffice Calc attendent en
|   francais, ou la virgule est le separateur decimal (note "8,5") ;
| - encodage UTF-8 precede du BOM (EF BB BF), sans lequel Excel lit le
|   fichier en Windows-1252 (accents casses) ;
| - fins de ligne CRLF ;
| - une cellule est entouree de guillemets si elle contient le separateur,
|   un guillemet, un retour a la ligne ou des espaces en bordure ; ses
|   guillemets sont doubles ("" pour ") ;
| - injection de formule : une cellule texte qui commence par = + - @,
|   tabulation ou retour chariot est prefixee d'une apostrophe, sinon le
|   tableur l'executerait comme une formule (titre "=HYPERLINK(...)").
*/
export const CSV_SEPARATOR = ';'
export const CSV_BOM = '\uFEFF'
const CSV_EOL = '\r\n'
// Separateur des listes (tags, genres) dans une cellule.
export const CSV_LIST_SEPARATOR = '|'

const STATUS_LABELS: Record<UserWebtoonStatus, string> = {
  reading: 'En cours',
  completed: 'Terminé',
  on_hold: 'En pause',
  dropped: 'Abandonné',
  plan_to_read: 'À lire',
}

const CSV_HEADER = [
  'Titre',
  'Auteur',
  'Statut',
  'Chapitres lus',
  'Chapitres total',
  'Note',
  'Tags',
  'Genres',
  'Date de début',
  'Date de fin',
  'Commentaire',
]

const FORMULA_TRIGGERS = /^[=+\-@\t\r]/

/** Cellule texte : neutralisation des formules, puis echappement CSV. */
export function csvTextCell(value: string | null): string {
  if (value === null || value === '') return ''
  const safe = FORMULA_TRIGGERS.test(value) ? `'${value}` : value
  return csvEscape(safe)
}

/** Echappement RFC 4180 (le contenu n'est jamais modifie autrement). */
export function csvEscape(value: string): string {
  if (/[";\r\n]/.test(value) || value !== value.trim()) {
    return `"${value.replaceAll('"', '""')}"`
  }
  return value
}

/** Nombre au format francais (virgule decimale), jamais negatif ici. */
function csvNumberCell(value: number | null): string {
  return value === null ? '' : String(value).replace('.', ',')
}

/**
 * CSV d'une ligne par entree, a partir du document d'export (memes
 * entrees, meme ordre). Les genres sont exportes par nom (lisible) et non
 * par slug : ce fichier n'est pas reimportable.
 */
export function exportToCsv(document: ExportDocument, genreNames: Map<string, string>): string {
  const lines = [CSV_HEADER.map(csvTextCell).join(CSV_SEPARATOR)]
  for (const entry of document.entries) {
    lines.push(
      [
        csvTextCell(entry.webtoon.title),
        csvTextCell(entry.webtoon.author),
        csvTextCell(STATUS_LABELS[entry.status]),
        csvNumberCell(entry.chaptersRead),
        csvNumberCell(entry.webtoon.chaptersTotal),
        csvNumberCell(entry.rating),
        csvTextCell(entry.tags.join(CSV_LIST_SEPARATOR)),
        csvTextCell(
          entry.webtoon.genres.map((slug) => genreNames.get(slug) ?? slug).join(CSV_LIST_SEPARATOR)
        ),
        csvTextCell(entry.startedAt),
        csvTextCell(entry.finishedAt),
        csvTextCell(entry.comment),
      ].join(CSV_SEPARATOR)
    )
  }
  return CSV_BOM + lines.join(CSV_EOL) + CSV_EOL
}
