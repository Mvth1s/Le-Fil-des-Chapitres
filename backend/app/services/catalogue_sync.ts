import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import db from '@adonisjs/lucid/services/db'
import type { OriginCountry, PublicationStatus } from '#models/webtoon'
import {
  UNKNOWN_AUTHOR,
  agreedStatus,
  authorsFrom,
  coverFrom,
  exactMatch,
  newTitles,
  officialWebtoonLinks,
  previousSeasons,
  rhythmFrom,
  titlesFrom,
  type FoundTitle,
} from '#services/catalogue_enrich'
import { MAX_LINKS } from '#validators/webtoon_details_rules'
import { normalizeTitle } from '#services/title_normalizer'
import { cleanSummary } from '#services/webtoon_description'

/*
| Complete les fiches a partir de MangaUpdates, MangaDex et WEBTOON (commande
| webtoons:sync, lancee chaque nuit par .github/workflows/update-catalogue.yml).
|
| Une fiche est suivie si elle a un identifiant MangaUpdates ou MangaDex
| (mangaupdates_id, mangadex_id), ou si un de ses liens de
| lecture mene a une serie WEBTOON officielle (webtoons.com, /fr/ ou /en/) :
| le flux RSS que le site publie donne alors le dernier episode.
| Une fiche sans aucune source est d'abord reliee a MangaUpdates si un seul
| resultat porte exactement son titre ; sinon elle est citee dans le bilan.
|
| - Au premier passage seulement : resumes, artiste, pays, annee de debut
|   (champs vides) et genres (ajoutes, jamais retires). Ensuite les corrections
|   faites a la main ne sont plus touchees. Exception : un resume francais
|   redige pour le site cede la place a celui de MangaDex, des qu'il existe.
| - A chaque passage : dernier chapitre connu en FR (MangaDex, WEBTOON)
|   et en EN (MangaUpdates, MangaDex, WEBTOON), le plus haut l'emporte. Jamais en baisse : une source en retard ou
|   une saisie manuelle plus recente ne fait pas reculer le compteur.
|   Le total de la fiche suit le plus grand des deux, sans jamais baisser.
| - A chaque passage aussi : titres alternatifs (ajoutes, jamais retires),
|   liens WEBTOON officiels cites par les sources, auteur et couverture
|   s'ils manquent, etat de la serie quand les sources
|   s'accordent (une serie terminee n'est jamais rouverte).
| - Une fois par semaine : jour et frequence de parution, s'ils manquent.
*/

const WEBTOON =
  /^https:\/\/www\.webtoons\.com\/(fr|en)\/([a-z0-9-]+)\/([a-z0-9-]+)\/list\?title_no=(\d+)$/
const USER_AGENT = 'LeFilDesChapitres/1.0 (+https://github.com/Mvth1s/Le-Fil-des-Chapitres)'
// MangaDex accepte 5 requetes par seconde, MangaUpdates demande un rythme
// raisonnable sans donner de chiffre.
const MANGADEX_DELAY_MS = 250
const MANGAUPDATES_DELAY_MS = 1000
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
  author: string
  publication_status: PublicationStatus
  /** Ni jour ni frequence de parution. */
  no_rhythm: boolean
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
  get: FetchJson,
  /** chapters: false evite deux requetes quand seule la fiche compte. */
  { chapters = true } = {}
) {
  let muId = ids.mangaupdates_id
  const mdId = ids.mangadex_id
  let manga: any = null

  if (!muId && mdId) {
    const { data } = await get(
      `https://api.mangadex.org/manga/${mdId}?includes[]=artist&includes[]=author`
    )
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
    if (!manga || !chapters) return null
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
    en: highest([
      // Numerotation qui repart de 1 a chaque saison : on compte depuis le debut.
      toChapter(Number(series?.latest_chapter) + previousSeasons(series)),
      await latest('en'),
    ]),
  }
}

/** Adresse du flux RSS d'une serie WEBTOON, null pour toute autre adresse. */
export function webtoonFeedUrl(url: string) {
  const match = url.match(WEBTOON)
  if (!match) return null
  const [, language, genre, slug, titleNo] = match
  return `https://www.webtoons.com/${language}/${genre}/${slug}/rss?title_no=${titleNo}`
}

/** Attend entre deux requetes, selon le site. */
export function politely(get: FetchJson, noDelay = false): FetchJson {
  return async (url, body) => {
    if (!noDelay) {
      const isMangaDex = url.startsWith('https://api.mangadex.org/')
      await sleep(isMangaDex ? MANGADEX_DELAY_MS : MANGAUPDATES_DELAY_MS)
    }
    return get(url, body)
  }
}

/** Genres ajoutes a une fiche, jamais retires. */
export async function addGenres(
  client: { rawQuery: (sql: string, bindings: any[]) => PromiseLike<unknown> },
  id: string,
  slugs: string[]
) {
  if (slugs.length === 0) return
  await client.rawQuery(
    `INSERT INTO webtoon_genres (webtoon_id, genre_id)
     SELECT ?, id FROM genres WHERE slug = ANY(?::text[])
     ON CONFLICT DO NOTHING`,
    [id, slugs]
  )
}

/** Derniers episodes WEBTOON. Un flux en panne n'empeche pas de lire le reste. */
async function readWebtoon(row: Row, get: FetchJson, onError: (message: string) => void) {
  const latest: Record<string, number | null> = { fr: null, en: null }
  for (const url of row.webtoon_urls) {
    const feed = webtoonFeedUrl(url)
    const language = url.match(WEBTOON)?.[1]
    if (!feed || !language) continue
    try {
      const xml = await get(feed)
      latest[language] = highest([latest[language], latestFromWebtoonRss(String(xml))])
    } catch (error) {
      onError(`flux WEBTOON illisible (${errorMessage(error)})`)
    }
  }
  return latest
}

/** Sous cette part des chapitres connus, un flux ne montre qu'un extrait. */
const MIN_FEED_SHARE = 0.2

/**
 * Liens WEBTOON cites par les sources, pour les langues ou la fiche n'en a
 * pas. Chacun est verifie par son flux : une serie retiree, ou dont seuls les
 * premiers episodes sont publics, n'est pas ajoutee.
 */
async function findOfficialLinks(
  row: Row,
  sources: Awaited<ReturnType<typeof readSources>>,
  get: FetchJson
) {
  const known = Math.max(
    sources.fr ?? 0,
    sources.en ?? 0,
    row.latest_chapter_fr ?? 0,
    row.latest_chapter_en ?? 0
  )
  const links: { language: 'fr' | 'en'; url: string; latest: number }[] = []
  const official = officialWebtoonLinks(sources.series, sources.manga)
  // Le francais d'abord : il devient le lien principal d'une fiche sans lien.
  for (const language of ['fr', 'en'] as const) {
    const url = official.get(language)
    if (!url) continue
    if (row.webtoon_urls.some((existing) => existing.includes(`webtoons.com/${language}/`))) {
      continue
    }
    const feed = webtoonFeedUrl(url)
    if (!feed) continue
    const latest = await get(feed).then(
      (xml) => latestFromWebtoonRss(String(xml)),
      () => null
    )
    if (latest !== null && latest >= known * MIN_FEED_SHARE) links.push({ language, url, latest })
  }
  return links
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

/** Sorties datees d'une serie, les plus recentes d'abord. */
async function readRhythm(series: any, get: FetchJson) {
  const { results = [] } = await get('https://api.mangaupdates.com/v1/releases/search', {
    search: String(series.series_id),
    search_type: 'series',
    orderby: 'date',
    asc: 'desc',
    perpage: 100,
  })
  return rhythmFrom(
    results.map(({ record }: any) => ({ chapter: record.chapter, date: record.release_date }))
  )
}

/** Relie une fiche sans source, ou dit pourquoi elle ne peut pas l'etre. */
async function findSource(row: Row, get: FetchJson) {
  const alternatives = await db.from('webtoon_titles').where('webtoon_id', row.id).select('title')
  const { results = [] } = await get('https://api.mangaupdates.com/v1/series/search', {
    search: row.title,
    perpage: 25,
  })
  const match = exactMatch(results, [row.title, ...alternatives.map(({ title }) => title)])
  if ('reason' in match) return match
  const other = await db
    .from('webtoons')
    .whereNull('deleted_at')
    .where('mangaupdates_id', match.sourceId)
    .select('title')
    .first()
  return other ? { reason: `même série que ${other.title}` } : match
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
    /** Reliee cette nuit a MangaUpdates. */
    linked?: boolean
    /** Nouvel etat de la serie. */
    status?: PublicationStatus
    /** Nombre de titres alternatifs ajoutes. */
    titles?: number
    /** Nombre de liens WEBTOON officiels ajoutes. */
    links?: number
  }[]
  /** Fiches sans source qu'aucun titre identique ne permet de relier. */
  unlinked: { title: string; reason: string }[]
  /** Fiches en echec, et flux WEBTOON illisibles d'une fiche lue quand meme. */
  errors: { title: string; message: string }[]
}

const WEBTOON_LINKS = `SELECT url FROM webtoon_links
  WHERE webtoon_id = webtoons.id AND url LIKE 'https://www.webtoons.com/%'`

export async function syncCatalogue(options: {
  dryRun?: boolean
  /** Requetes sans attente, pour les tests. */
  noDelay?: boolean
  /** Cherche aussi le rythme de parution : le lundi par defaut (une requete
   * de plus par fiche). */
  rhythm?: boolean
  get?: FetchJson
  log?: (line: string) => void
}): Promise<SyncReport> {
  const {
    dryRun = false,
    noDelay = false,
    rhythm = new Date().getUTCDay() === 1,
    get = fetchSource,
    log = () => {},
  } = options
  const politeGet = politely(get, noDelay)

  if (!dryRun) await clearPlaceholders()
  const rows: Row[] = await db
    .from('webtoons')
    .whereNull('deleted_at')
    .orderBy('title', 'asc')
    .select('id', 'title', 'author', 'publication_status', 'mangaupdates_id', 'mangadex_id')
    .select(db.raw('release_day IS NULL AND release_frequency IS NULL AS no_rhythm'))
    .select(db.raw(`ARRAY(${WEBTOON_LINKS} ORDER BY position) AS webtoon_urls`))
    .select('latest_chapter_fr', 'latest_chapter_en', 'synced_at')

  const report: SyncReport = {
    total: rows.length,
    checked: 0,
    completed: 0,
    newChapters: 0,
    failed: 0,
    changes: [],
    unlinked: [],
    errors: [],
  }
  const addError = (row: Row, message: string) => {
    report.errors.push({ title: row.title, message })
    log(`${row.title} : ${message}`)
  }
  for (const row of rows) {
    try {
      let linked = false
      if (!row.mangaupdates_id && !row.mangadex_id) {
        const found = await findSource(row, politeGet)
        if ('sourceId' in found) {
          row.mangaupdates_id = found.sourceId
          linked = true
        } else if (row.webtoon_urls.length === 0) {
          report.unlinked.push({ title: row.title, reason: found.reason })
          log(`${row.title} : sans source (${found.reason})`)
          continue
        }
      }
      const sources = await readSources(row, politeGet)
      const webtoon = await readWebtoon(row, politeGet, (message) => addError(row, message))
      const links = await findOfficialLinks(row, sources, politeGet)
      const feed = (language: 'fr' | 'en') =>
        links.find((link) => link.language === language)?.latest ?? null
      const fr = highest([sources.fr, webtoon.fr, feed('fr')])
      const en = highest([sources.en, webtoon.en, feed('en')])
      const { details, series, manga } = sources
      const first = row.synced_at === null && details !== null
      const change = (known: number | null, found: number | null): ChapterChange =>
        found !== null && found > (known ?? 0) ? { from: known, to: found } : null
      const changes = {
        fr: change(row.latest_chapter_fr, fr),
        en: change(row.latest_chapter_en, en),
      }
      const newer = changes.fr !== null || changes.en !== null
      const agreed = row.publication_status === 'finished' ? null : agreedStatus(series, manga)
      const status = agreed !== row.publication_status ? agreed : null
      const titles = await newTitles(titlesFrom(series, manga), row)
      const ongoing = (status ?? row.publication_status) === 'ongoing'
      const releases =
        rhythm && series && ongoing && row.no_rhythm ? await readRhythm(series, politeGet) : null

      if (!dryRun)
        await save(row.id, {
          details: first ? details : null,
          descriptionFr: details?.descriptionFr ?? null,
          synced: details !== null,
          fr,
          en,
          mangaupdatesId: linked ? row.mangaupdates_id : null,
          author: row.author === UNKNOWN_AUTHOR ? authorsFrom(series, manga) : null,
          coverUrl: coverFrom(series),
          status,
          titles,
          rhythm: releases,
          links,
        })
      report.checked++
      if (first) report.completed++
      if (newer) report.newChapters++
      if (first || newer || linked || status || titles.length > 0 || links.length > 0) {
        report.changes.push({
          id: row.id,
          title: row.title,
          completed: first,
          ...changes,
          ...(linked && { linked }),
          ...(status && { status }),
          ...(titles.length > 0 && { titles: titles.length }),
          ...(links.length > 0 && { links: links.length }),
        })
        log(`${row.title} : FR ${fr ?? '-'}, EN ${en ?? '-'}${first ? ', fiche completee' : ''}`)
      }
    } catch (error) {
      // Une fiche en echec n'arrete pas les autres : reprise au passage suivant.
      report.failed++
      addError(row, `echec (${errorMessage(error)})`)
    }
  }
  if (!dryRun) await raiseTotals()
  return report
}

/** Evite deux releves la meme nuit : le workflow a plusieurs horaires. */
export async function wasRecentlySynced(hours = 15) {
  const [{ recent, tracked }] = await db
    .from('webtoons')
    .whereNull('deleted_at')
    .select(
      db.raw(
        `count(*) FILTER (WHERE synced_at > now() - make_interval(hours => ?)) AS recent,
         count(*) FILTER (WHERE mangaupdates_id IS NOT NULL OR mangadex_id IS NOT NULL) AS tracked`,
        [hours]
      )
    )
  // La moitie au moins : un releve interrompu tot est refait.
  return Number(recent) > 0 && Number(recent) * 2 >= Number(tracked)
}

/**
 * "-" ou "?" saisi faute de mieux vaut un champ vide. synced_at remis a NULL :
 * la fiche est completee comme au premier passage. L'auteur est obligatoire,
 * il devient UNKNOWN_AUTHOR.
 */
async function clearPlaceholders() {
  // \? : un vrai point d'interrogation, pas un parametre de la requete.
  const empty = (column: string) => `btrim(${column}) IN ('', '-', '--', '\\?')`
  await db.rawQuery(
    `UPDATE webtoons SET
       author = CASE WHEN ${empty('author')} THEN ? ELSE author END,
       artist = CASE WHEN ${empty('artist')} THEN NULL ELSE artist END,
       description_fr = CASE WHEN ${empty('description_fr')} THEN NULL ELSE description_fr END,
       description_en = CASE WHEN ${empty('description_en')} THEN NULL ELSE description_en END,
       synced_at = NULL
     WHERE deleted_at IS NULL AND (${['author', 'artist', 'description_fr', 'description_en']
       .map(empty)
       .join(' OR ')})`,
    [UNKNOWN_AUTHOR]
  )
}

/**
 * Total de la fiche : le plus grand du francais et de l'anglais, sans jamais
 * baisser. Tout le catalogue d'un coup : un dernier chapitre saisi a la main
 * sur une fiche sans source compte aussi.
 */
async function raiseTotals() {
  await db.rawQuery(
    `UPDATE webtoons
     SET chapters_total = GREATEST(chapters_total, latest_chapter_fr, latest_chapter_en)
     WHERE deleted_at IS NULL
       AND GREATEST(latest_chapter_fr, latest_chapter_en) > COALESCE(chapters_total, 0)`
  )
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
    /** Source trouvee cette nuit. */
    mangaupdatesId: string | null
    /** Seulement si la fiche porte UNKNOWN_AUTHOR. */
    author: string | null
    coverUrl: string | null
    status: PublicationStatus | null
    titles: FoundTitle[]
    rhythm: ReturnType<typeof rhythmFrom>
    links: { language: string; url: string }[]
  }
) {
  const { details, descriptionFr, synced, fr, en, titles } = values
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
         mangaupdates_id = COALESCE(mangaupdates_id, ?::text),
         author = CASE WHEN author = ?::text THEN COALESCE(?::text, author) ELSE author END,
         cover_url = COALESCE(cover_url, ?::text),
         -- Une serie passee a "terminee" entre-temps le reste.
         publication_status = CASE WHEN publication_status = 'finished' THEN publication_status
           ELSE COALESCE(?::text, publication_status) END,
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
        values.mangaupdatesId,
        UNKNOWN_AUTHOR,
        values.author,
        values.coverUrl,
        values.status,
        synced,
        id,
      ] as any[]
    )
    // Apres les liens deja presents : le lien principal ne change pas.
    for (const { language, url } of values.links) {
      await trx.rawQuery(
        `INSERT INTO webtoon_links (id, webtoon_id, url, language, position)
         SELECT ?::uuid, ?::uuid, ?, ?, COALESCE(MAX(position) + 1, 0)
         FROM webtoon_links WHERE webtoon_id = ?::uuid HAVING count(*) < ?
         ON CONFLICT (webtoon_id, url) DO NOTHING`,
        [randomUUID(), id, url, language, id, MAX_LINKS]
      )
    }
    // Les deux ensemble, et seulement si rien n'a ete saisi.
    if (values.rhythm) {
      await trx
        .from('webtoons')
        .where('id', id)
        .whereNull('release_day')
        .whereNull('release_frequency')
        .update({
          release_day: values.rhythm.day,
          release_frequency: values.rhythm.frequency,
        })
    }
    if (titles.length > 0) {
      const now = new Date()
      await trx
        .insertQuery()
        .table('webtoon_titles')
        .knexQuery.insert(
          titles.map(({ title, language }) => ({
            id: randomUUID(),
            webtoon_id: id,
            title,
            language,
            normalized_title: normalizeTitle(title),
            created_at: now,
            updated_at: now,
          }))
        )
        .onConflict(['webtoon_id', 'normalized_title'])
        .ignore()
    }
    await addGenres(trx, id, details?.genreSlugs ?? [])
  })
}
