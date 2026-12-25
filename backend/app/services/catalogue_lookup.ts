import db from '@adonisjs/lucid/services/db'
import Genre from '#models/genre'
import type { PublicationStatus } from '#models/webtoon'
import { fetchSource, readSources, type FetchJson } from '#services/catalogue_sync'
import { cleanSummary } from '#services/webtoon_description'
import { findPossibleDuplicates } from '#services/duplicate_finder'

/*
| Recherche au moment d'ajouter un titre. MangaUpdates donne la liste (toute
| langue, manhwa et manhua compris) ; la fiche choisie est completee par
| MangaDex, relie par identifiant exact comme dans le releve de nuit.
| Rien n'est ecrit : le resultat preremplit le formulaire, qu'on relit.
|
| Seules des adresses fixes sont appelees ; la saisie n'est jamais une URL.
*/
const MAX_RESULTS = 8
// "Novel" et assimiles : hors sujet.
const COMIC_TYPES = ['Manhwa', 'Manhua', 'Manga', 'OEL', 'French', 'Thai', 'Vietnamese']

/** Remplacable par les tests : aucune requete reseau. */
export const lookupSources: { get: FetchJson } = { get: fetchSource }

/** Identifiant d'adresse (base 36) depuis l'identifiant d'API (base 10). */
const toSourceId = (seriesId: number | string) => Number(seriesId).toString(36)

export async function searchSources(title: string) {
  const { results = [] } = await lookupSources.get(
    'https://api.mangaupdates.com/v1/series/search',
    { search: title, perpage: 20 }
  )
  const found = results
    .map((result: any) => result.record)
    .filter((record: any) => COMIC_TYPES.includes(record.type))
    .slice(0, MAX_RESULTS)
    .map((record: any) => ({
      sourceId: toSourceId(record.series_id),
      title: decodeEntities(String(record.title)).slice(0, 255),
      type: String(record.type),
      year: String(record.year ?? '') || null,
      coverUrl: httpsUrl(record.image?.url?.thumb),
    }))
  const known: { id: string; mangaupdates_id: string }[] = await db
    .from('webtoons')
    .whereNull('deleted_at')
    .whereIn(
      'mangaupdates_id',
      found.map((item: { sourceId: string }) => item.sourceId)
    )
    .select('id', 'mangaupdates_id')
  const idBySource = new Map(known.map((row) => [row.mangaupdates_id, row.id]))
  return found.map((item: { sourceId: string }) => ({
    ...item,
    // Deja au catalogue : la page renvoie vers la fiche existante.
    webtoonId: idBySource.get(item.sourceId) ?? null,
  }))
}

/** Champs du formulaire d'ajout, inconnus a null. */
export async function lookupDetails(sourceId: string) {
  const { series, manga, details, fr, en } = await readSources(
    { mangaupdates_id: sourceId, mangadex_id: null },
    lookupSources.get
  )
  const title = decodeEntities(String(series.title)).slice(0, 255)
  const authors: string[] = (series.authors ?? [])
    .filter((row: any) => row.type === 'Author')
    .map((row: any) => String(row.name))
  const genres = await Genre.query().whereIn('slug', details?.genreSlugs ?? [])
  return {
    title,
    author: [...new Set(authors)].join(', ').slice(0, 255) || null,
    artist: details?.artist ?? null,
    descriptionFr: details?.descriptionFr ?? null,
    descriptionEn: cleanSummary(details?.descriptionEn),
    originCountry: details?.country ?? null,
    releaseStart: details?.year ?? null,
    publicationStatus: publicationStatusOf(series, manga),
    latestChapterFr: fr,
    latestChapterEn: en,
    coverUrl: httpsUrl(series.image?.url?.original),
    mangaupdatesId: sourceId,
    mangadexId: (manga?.id as string | undefined) ?? null,
    genres: genres.map((genre) => genre.serialize()),
    duplicates: await findPossibleDuplicates(title),
  }
}

/**
 * Etat de la serie. MangaDex le donne tel quel. Sur MangaUpdates, seul le
 * texte libre status convient ("179 Chapters (Complete)") : son champ
 * completed parle de la traduction, pas de la serie. Dans le doute, "en
 * cours" : "terminee" ferait passer des lectures en Termine a tort.
 */
function publicationStatusOf(series: any, manga: any): PublicationStatus {
  const known: Record<string, PublicationStatus> = {
    completed: 'finished',
    hiatus: 'hiatus',
    cancelled: 'cancelled',
  }
  if (manga) return known[manga.attributes.status] ?? 'ongoing'
  const text = String(series.status ?? '')
  if (/ongoing/i.test(text)) return 'ongoing'
  if (/hiatus/i.test(text)) return 'hiatus'
  if (/discontinue|cancell?ed|dropped|axed/i.test(text)) return 'cancelled'
  return /\(completed?\)/i.test(text) ? 'finished' : 'ongoing'
}

/** Adresse acceptee par la colonne cover_url, null sinon. */
function httpsUrl(value: unknown) {
  return typeof value === 'string' && value.startsWith('https://') && value.length <= 500
    ? value
    : null
}

/** MangaUpdates renvoie "&#039;" ou "&amp;" dans ses titres. */
function decodeEntities(text: string) {
  return text
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}
