import db from '@adonisjs/lucid/services/db'
import Genre from '#models/genre'
import {
  COMIC_TYPES,
  authorsFrom,
  coverFrom,
  decodeEntities,
  httpsUrl,
  newTitles,
  suggestedStatus,
  titlesFrom,
  toSourceId,
} from '#services/catalogue_enrich'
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

/** Remplacable par les tests : aucune requete reseau. */
export const lookupSources: { get: FetchJson } = { get: fetchSource }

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
  const genres = await Genre.query().whereIn('slug', details?.genreSlugs ?? [])
  return {
    title,
    author: authorsFrom(series, manga),
    artist: details?.artist ?? null,
    descriptionFr: details?.descriptionFr ?? null,
    descriptionEn: cleanSummary(details?.descriptionEn),
    originCountry: details?.country ?? null,
    releaseStart: details?.year ?? null,
    publicationStatus: suggestedStatus(series, manga),
    latestChapterFr: fr,
    latestChapterEn: en,
    chaptersTotal: Math.max(fr ?? 0, en ?? 0) || null,
    // Sans ceux d'une autre fiche : ils feraient refuser l'ajout.
    alternativeTitles: await newTitles(titlesFrom(series, manga), { id: null, title }),
    coverUrl: coverFrom(series),
    mangaupdatesId: sourceId,
    mangadexId: (manga?.id as string | undefined) ?? null,
    genres: genres.map((genre) => genre.serialize()),
    duplicates: await findPossibleDuplicates(title),
  }
}
