import { setTimeout as sleep } from 'node:timers/promises'
import db from '@adonisjs/lucid/services/db'
import type { OriginCountry } from '#models/webtoon'
import { cleanSummary } from '#services/webtoon_description'

/*
| Complete les fiches a partir de MangaUpdates, MangaDex et WEBTOON (commande
| webtoons:sync, lancee chaque nuit par .github/workflows/update-catalogue.yml).
|
| Une fiche est suivie si elle a un identifiant MangaUpdates ou MangaDex
| (mangaupdates_id, mangadex_id), ou si un de ses liens de
| lecture mene a une serie WEBTOON officielle (webtoons.com, /fr/ ou /en/) :
| le flux RSS que le site publie donne alors le dernier episode.
|
| - Au premier passage seulement : resumes, artiste, pays, annee de debut
|   (champs vides) et genres (ajoutes, jamais retires). Ensuite les corrections
|   faites a la main ne sont plus touchees. Exception : un resume francais
|   redige pour le site cede la place a celui de MangaDex, des qu'il existe.
| - A chaque passage : dernier chapitre connu en FR (MangaDex, WEBTOON)
|   et en EN (MangaUpdates, MangaDex, WEBTOON), le plus haut l'emporte. Jamais en baisse : une source en retard ou
|   une saisie manuelle plus recente ne fait pas reculer le compteur.
|
| Une fiche terminee n'est relue que tous les 30 jours.
*/

const WEBTOON =
  /^https:\/\/www\.webtoons\.com\/(fr|en)\/([a-z0-9-]+)\/([a-z0-9-]+)\/list\?title_no=(\d+)$/
const USER_AGENT = 'LeFilDesChapitres/1.0 (+https://github.com/Mvth1s/Le-Fil-des-Chapitres)'
// MangaDex accepte 5 requetes par seconde, MangaUpdates demande un rythme
// raisonnable sans donner de chiffre.
const MANGADEX_DELAY_MS = 250
const MANGAUPDATES_DELAY_MS = 1000
const FINISHED_REFRESH_DAYS = 30
const MAX_CHAPTER = 10_000
// Une categorie MangaUpdates est ouverte au vote : un seul avis ne suffit pas.
const MIN_CATEGORY_VOTES = 2

/** body : requete POST en JSON. */
export type FetchJson = (url: string, body?: unknown) => Promise<any>

/** Noms de genres, categories et tags des deux sites, en minuscules, vers nos slugs. */
const GENRE_SLUGS: Record<string, string> = {
  'action': 'action',
  'adventure': 'aventure',
  'martial arts': 'arts-martiaux',
  'comedy': 'comedie',
  'crime': 'crime',
  'drama': 'drame',
  'fantasy': 'fantasy',
  'historical': 'historique',
  'horror': 'horreur',
  'isekai': 'isekai',
  'transported to another world': 'isekai',
  'reincarnated in another world': 'isekai',
  'mecha': 'mecha',
  'mystery': 'mystere',
  'psychological': 'psychologique',
  'romance': 'romance',
  'sci-fi': 'science-fiction',
  'slice of life': 'tranche-de-vie',
  'sports': 'sports',
  'superhero': 'super-heros',
  'supernatural': 'surnaturel',
  'thriller': 'thriller',
  'tragedy': 'tragedie',
  'yaoi': 'boys-love',
  'shounen ai': 'boys-love',
  "boys' love": 'boys-love',
  'yuri': 'girls-love',
  'shoujo ai': 'girls-love',
  "girls' love": 'girls-love',
  'shounen': 'shonen',
  'seinen': 'seinen',
  'shoujo': 'shojo',
  'josei': 'josei',
  'ecchi': 'ecchi',
  'mature': 'mature',
  'adult': 'mature',
  'academy': 'academie',
  'magic school': 'academie',
  'animals': 'animaux',
  'pet/s': 'animaux',
  'assassin/s': 'assassins',
  'hunter/s': 'chasseurs',
  'monster hunter/s': 'chasseurs',
  'cooking': 'cuisine',
  'chef/s': 'cuisine',
  'cultivation': 'cultivation',
  'delinquents': 'delinquants',
  'delinquent/s': 'delinquants',
  'demons': 'demons',
  'demon/s': 'demons',
  'demon lord/king': 'demons',
  'god/s': 'dieux',
  'goddess/es': 'dieux',
  'dungeon/s': 'donjons',
  'dragon/s': 'dragons',
  'aliens': 'extraterrestres',
  'alien/s': 'extraterrestres',
  'ghosts': 'fantomes',
  'ghost/s': 'fantomes',
  'gender bender': 'gender-bender',
  'genderswap': 'gender-bender',
  'harem': 'harem',
  'reverse harem': 'harem-inverse',
  'video games': 'jeux-video',
  'game world': 'jeux-video',
  'game elements': 'jeux-video',
  'mafia': 'mafia',
  'mafia/mobster': 'mafia',
  'gangster/s': 'mafia',
  'magic': 'magie',
  'medical': 'medical',
  'doctor/s': 'medical',
  'military': 'militaire',
  'soldier/s': 'militaire',
  'monsters': 'monstres',
  'monster/s': 'monstres',
  'murim': 'murim',
  'music': 'musique',
  'necromancer/s': 'necromancie',
  'nobility/aristocracy': 'noblesse',
  'post-apocalyptic': 'post-apocalyptique',
  'apocalypse': 'post-apocalyptique',
  'virtual reality': 'realite-virtuelle',
  'time rewind': 'regression',
  'regression': 'regression',
  'reincarnation': 'reincarnation',
  'survival': 'survie',
  'system': 'systeme',
  'level system': 'systeme',
  'tower climbing': 'tour',
  'tower/s': 'tour',
  'vampires': 'vampires',
  'vampire/s': 'vampires',
  'revenge': 'vengeance',
  'office workers': 'vie-de-bureau',
  'office worker/s': 'vie-de-bureau',
  'school life': 'vie-scolaire',
  'villainess': 'vilaine',
  'time travel': 'voyage-dans-le-temps',
  'wuxia': 'wuxia',
  'zombies': 'zombies',
  'zombie/s': 'zombies',
}

const COUNTRY_BY_TYPE: Record<string, OriginCountry> = { Manhwa: 'KR', Manhua: 'CN', Manga: 'JP' }
const COUNTRY_BY_LANGUAGE: Record<string, OriginCountry> = {
  'ko': 'KR',
  'zh': 'CN',
  'zh-hk': 'CN',
  'ja': 'JP',
}

export interface SourceDetails {
  descriptionFr: string | null
  descriptionEn: string | null
  artist: string | null
  country: OriginCountry | null
  year: string | null
  genreSlugs: string[]
}

/** Corps JSON, ou texte pour un flux RSS. */
export async function fetchSource(url: string, body?: unknown) {
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'application/json, application/rss+xml',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const type = response.headers.get('content-type') ?? ''
  return type.includes('json') ? response.json() : response.text()
}

/** "AAAA" ou null : l'annee est un texte libre sur MangaUpdates. */
function toYear(value: unknown) {
  return /^(19|20)\d{2}$/.test(String(value)) ? String(value) : null
}

/** Noms joints, sans depasser la colonne : on retire des noms entiers. */
function joinNames(names: string[]) {
  const unique = [...new Set(names.filter(Boolean))]
  while (unique.join(', ').length > 255) unique.pop()
  return unique.join(', ') || null
}

function toChapter(value: unknown) {
  const chapter = Math.floor(Number(value))
  return chapter >= 1 && chapter <= MAX_CHAPTER ? chapter : null
}

function highest(values: (number | null)[]) {
  return values.reduce((max, value) => (value !== null && value > (max ?? 0) ? value : max), null)
}

export function detailsFromMangaUpdates(series: any): SourceDetails {
  const labels: string[] = [
    ...(series.genres ?? []).map((row: any) => row.genre),
    ...(series.categories ?? [])
      .filter((row: any) => row.votes >= MIN_CATEGORY_VOTES)
      .map((row: any) => row.category),
  ]
  return {
    descriptionFr: null,
    descriptionEn: cleanSummary(series.description),
    artist: joinNames(
      (series.authors ?? []).filter((row: any) => row.type === 'Artist').map((row: any) => row.name)
    ),
    country: COUNTRY_BY_TYPE[series.type] ?? null,
    year: toYear(series.year),
    genreSlugs: toSlugs(labels),
  }
}

export function detailsFromMangaDex(manga: any): SourceDetails {
  const text = manga.attributes.description ?? {}
  return {
    descriptionFr: cleanSummary(text.fr),
    descriptionEn: cleanSummary(text.en),
    artist: joinNames(
      (manga.relationships ?? [])
        .filter((row: any) => row.type === 'artist')
        .map((row: any) => row.attributes?.name)
    ),
    country: COUNTRY_BY_LANGUAGE[manga.attributes.originalLanguage] ?? null,
    year: toYear(manga.attributes.year),
    genreSlugs: toSlugs([
      ...(manga.attributes.tags ?? []).map((tag: any) => tag.attributes.name.en),
      manga.attributes.publicationDemographic ?? '',
    ]),
  }
}

function toSlugs(labels: string[]) {
  const slugs = labels.map((label) => GENRE_SLUGS[label.toLowerCase()]).filter(Boolean)
  return [...new Set(slugs)]
}

/** Dernier chapitre publie sur MangaDex dans une langue, ou null. */
export function latestFromAggregate(aggregate: any): number | null {
  // volumes et chapters valent [] (et non {}) quand ils sont vides.
  const chapters = Object.values<any>(aggregate.volumes ?? {}).flatMap((volume) =>
    Object.values<any>(volume.chapters ?? {}).map((chapter) => toChapter(chapter.chapter))
  )
  return highest(chapters)
}

/**
 * Dernier episode d'un flux RSS WEBTOON : "Ep. 96", "EP188", "Ep.24 Titre".
 * Un titre marque d'une saison est ignore : sa numerotation peut repartir de 1.
 */
export function latestFromWebtoonRss(xml: string): number | null {
  // Le premier bloc est l'en-tete du flux (titre de la serie).
  const titles = xml
    .split('<item>')
    .slice(1)
    .map((item) => item.match(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/)?.[1] ?? '')
  return highest(titles.map((title) => toChapter(title.match(/^[ée]p(?:isode)?\.?\s*(\d+)/i)?.[1])))
}

interface Row {
  id: string
  title: string
  mangaupdates_id: string | null
  mangadex_id: string | null
  /** Liens vers webtoons.com seulement. */
  webtoon_urls: string[]
  latest_chapter_fr: number | null
  latest_chapter_en: number | null
  synced_at: Date | null
}

/** Resume accepte par les validators (10 000 caracteres). */
const MAX_SUMMARY = 10_000

/**
 * Lit la fiche sur les deux sites. Chacun mene a l'autre par l'identifiant
 * MangaUpdates que MangaDex indique : seule une correspondance exacte est
 * retenue, jamais un titre ressemblant.
 */
export async function readSources(
  ids: Pick<Row, 'mangaupdates_id' | 'mangadex_id'>,
  get: FetchJson
) {
  let muId = ids.mangaupdates_id
  const mdId = ids.mangadex_id
  let manga: any = null

  if (!muId && mdId) {
    const { data } = await get(`https://api.mangadex.org/manga/${mdId}?includes[]=artist`)
    manga = data
    // 7 caracteres : les anciens identifiants, plus courts, ne servent plus.
    const linked = String(data.attributes.links?.mu ?? '')
    if (/^[0-9a-z]{7}$/.test(linked)) muId = linked
  }
  // Identifiant d'adresse en base 36, identifiant d'API en base 10.
  const series = muId
    ? await get(`https://api.mangaupdates.com/v1/series/${Number.parseInt(muId, 36)}`)
    : null
  if (series && !manga) {
    const query = new URLSearchParams({ title: series.title, limit: '10' })
    query.append('includes[]', 'artist')
    for (const rating of ['safe', 'suggestive', 'erotica']) query.append('contentRating[]', rating)
    const { data: results = [] } = await get(`https://api.mangadex.org/manga?${query}`)
    manga = results.find((item: any) => item.attributes.links?.mu === muId) ?? null
  }

  const latest = async (language: string) => {
    if (!manga) return null
    const url = `https://api.mangadex.org/manga/${manga.id}/aggregate?translatedLanguage[]=${language}`
    return latestFromAggregate(await get(url))
  }

  const details = [
    ...(series ? [detailsFromMangaUpdates(series)] : []),
    ...(manga ? [detailsFromMangaDex(manga)] : []),
  ]
  return {
    series,
    manga,
    // null : aucune de ces deux sources, rien pour completer la fiche.
    details: details.length > 0 ? mergeDetails(details) : null,
    fr: await latest('fr'),
    en: highest([toChapter(series?.latest_chapter), await latest('en')]),
  }
}

/** Derniers episodes WEBTOON. Un flux en panne n'empeche pas de lire le reste. */
async function readWebtoon(row: Row, get: FetchJson, onError: (message: string) => void) {
  const latest: Record<string, number | null> = { fr: null, en: null }
  for (const url of row.webtoon_urls) {
    const match = url.match(WEBTOON)
    if (!match) continue
    const [, language, genre, slug, titleNo] = match
    try {
      const xml = await get(
        `https://www.webtoons.com/${language}/${genre}/${slug}/rss?title_no=${titleNo}`
      )
      latest[language] = highest([latest[language], latestFromWebtoonRss(String(xml))])
    } catch (error) {
      onError(`flux WEBTOON illisible (${errorMessage(error)})`)
    }
  }
  return latest
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'erreur inconnue'
}

/** Premiere valeur connue de chaque champ, union des genres. */
function mergeDetails(sources: SourceDetails[]): SourceDetails {
  const first = <T>(pick: (source: SourceDetails) => T | null) =>
    sources.map(pick).find((value) => value !== null) ?? null
  const summary = (pick: (source: SourceDetails) => string | null) =>
    first(pick)?.slice(0, MAX_SUMMARY) ?? null
  return {
    descriptionFr: summary((source) => source.descriptionFr),
    descriptionEn: summary((source) => source.descriptionEn),
    artist: first((source) => source.artist),
    country: first((source) => source.country),
    year: first((source) => source.year),
    genreSlugs: [...new Set(sources.flatMap((source) => source.genreSlugs))],
  }
}

/** Dernier chapitre avant et apres le passage, null s'il n'a pas bouge. */
export type ChapterChange = { from: number | null; to: number } | null

export interface SyncReport {
  /** Fiches du catalogue, corbeille exclue, suivies ou non. */
  total: number
  checked: number
  completed: number
  newChapters: number
  failed: number
  changes: {
    id: string
    title: string
    completed: boolean
    fr: ChapterChange
    en: ChapterChange
  }[]
  /** Fiches en echec, et flux WEBTOON illisibles d'une fiche lue quand meme. */
  errors: { title: string; message: string }[]
}

const WEBTOON_LINKS = `SELECT url FROM webtoon_links
  WHERE webtoon_id = webtoons.id AND url LIKE 'https://www.webtoons.com/%'`

export async function syncCatalogue(options: {
  dryRun?: boolean
  /** Requetes sans attente, pour les tests. */
  noDelay?: boolean
  get?: FetchJson
  log?: (line: string) => void
}): Promise<SyncReport> {
  const { dryRun = false, noDelay = false, get = fetchSource, log = () => {} } = options
  const politeGet: FetchJson = async (url, body) => {
    if (!noDelay) {
      const isMangaDex = url.startsWith('https://api.mangadex.org/')
      await sleep(isMangaDex ? MANGADEX_DELAY_MS : MANGAUPDATES_DELAY_MS)
    }
    return get(url, body)
  }

  const staleBefore = new Date(Date.now() - FINISHED_REFRESH_DAYS * 24 * 3600 * 1000)
  const rows: Row[] = await db
    .from('webtoons')
    .whereNull('deleted_at')
    .where((query) =>
      query
        .whereNotNull('mangaupdates_id')
        .orWhereNotNull('mangadex_id')
        .orWhereRaw(`EXISTS (${WEBTOON_LINKS})`)
    )
    .where((query) =>
      query
        .whereNot('publication_status', 'finished')
        .orWhereNull('synced_at')
        .orWhere('synced_at', '<', staleBefore)
    )
    .orderBy('title', 'asc')
    .select('id', 'title', 'mangaupdates_id', 'mangadex_id')
    .select(db.raw(`ARRAY(${WEBTOON_LINKS} ORDER BY position) AS webtoon_urls`))
    .select('latest_chapter_fr', 'latest_chapter_en', 'synced_at')

  const [{ count }] = await db.from('webtoons').whereNull('deleted_at').count('* as count')
  const report: SyncReport = {
    total: Number(count),
    checked: 0,
    completed: 0,
    newChapters: 0,
    failed: 0,
    changes: [],
    errors: [],
  }
  const addError = (row: Row, message: string) => {
    report.errors.push({ title: row.title, message })
    log(`${row.title} : ${message}`)
  }
  for (const row of rows) {
    try {
      const sources = await readSources(row, politeGet)
      const webtoon = await readWebtoon(row, politeGet, (message) => addError(row, message))
      const fr = highest([sources.fr, webtoon.fr])
      const en = highest([sources.en, webtoon.en])
      const { details } = sources
      const first = row.synced_at === null && details !== null
      const change = (known: number | null, found: number | null): ChapterChange =>
        found !== null && found > (known ?? 0) ? { from: known, to: found } : null
      const changes = {
        fr: change(row.latest_chapter_fr, fr),
        en: change(row.latest_chapter_en, en),
      }
      const newer = changes.fr !== null || changes.en !== null

      if (!dryRun)
        await save(row.id, {
          details: first ? details : null,
          descriptionFr: details?.descriptionFr ?? null,
          synced: details !== null,
          fr,
          en,
        })
      report.checked++
      if (first) report.completed++
      if (newer) report.newChapters++
      if (first || newer) {
        report.changes.push({ id: row.id, title: row.title, completed: first, ...changes })
        log(`${row.title} : FR ${fr ?? '-'}, EN ${en ?? '-'}${first ? ', fiche completee' : ''}`)
      }
    } catch (error) {
      // Une fiche en echec n'arrete pas les autres : reprise au passage suivant.
      report.failed++
      addError(row, `echec (${errorMessage(error)})`)
    }
  }
  return report
}

/**
 * Ecrit sans passer par le modele : updated_at garde la date de la derniere
 * modification humaine. COALESCE et GREATEST s'appliquent aux valeurs lues au
 * moment de l'ecriture : une saisie faite pendant la synchronisation gagne.
 */
async function save(
  id: string,
  values: {
    details: SourceDetails | null
    /** Lu a chaque passage : remplace le resume redige pour le site. */
    descriptionFr: string | null
    /** Faux sans MangaUpdates ni MangaDex : une source ajoutee plus tard doit
     * encore completer la fiche. */
    synced: boolean
    fr: number | null
    en: number | null
  }
) {
  const { details, descriptionFr, synced, fr, en } = values
  await db.transaction(async (trx) => {
    await trx.rawQuery(
      `UPDATE webtoons SET
         latest_chapter_fr = GREATEST(latest_chapter_fr, ?::int),
         latest_chapter_en = GREATEST(latest_chapter_en, ?::int),
         description_fr = CASE WHEN description_fr_by_site THEN COALESCE(?::text, description_fr)
           ELSE COALESCE(description_fr, ?::text) END,
         description_fr_by_site = description_fr_by_site AND ?::text IS NULL,
         description_en = COALESCE(description_en, ?::text),
         artist = COALESCE(artist, ?::text),
         origin_country = COALESCE(origin_country, ?::text),
         -- Une fin deja saisie avant cette annee : on ne cree pas d'incoherence.
         release_start = COALESCE(release_start,
           CASE WHEN release_end IS NULL OR left(release_end, 4) >= ?::text THEN ?::text END),
         synced_at = CASE WHEN ?::boolean THEN now() ELSE synced_at END
       WHERE id = ?`,
      // Le type de rawQuery refuse null, accepte pourtant par PostgreSQL.
      [
        fr,
        en,
        descriptionFr,
        details?.descriptionFr ?? null,
        descriptionFr,
        details?.descriptionEn ?? null,
        details?.artist ?? null,
        details?.country ?? null,
        details?.year ?? null,
        details?.year ?? null,
        synced,
        id,
      ] as any[]
    )
    if (details && details.genreSlugs.length > 0) {
      await trx.rawQuery(
        `INSERT INTO webtoon_genres (webtoon_id, genre_id)
         SELECT ?, id FROM genres WHERE slug = ANY(?::text[])
         ON CONFLICT DO NOTHING`,
        [id, details.genreSlugs]
      )
    }
  })
}
