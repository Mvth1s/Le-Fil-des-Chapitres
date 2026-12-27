import db from '@adonisjs/lucid/services/db'
import { authorsFrom, coverFrom } from '#services/catalogue_enrich'
import {
  addGenres,
  fetchSource,
  politely,
  readSources,
  webtoonFeedUrl,
  type FetchJson,
} from '#services/catalogue_sync'
import { normalizeTitle } from '#services/title_normalizer'
import { cleanSummary } from '#services/webtoon_description'

/*
| Actualisation ponctuelle des fiches (commande webtoons:refresh, lancee a la
| main par .github/workflows/update-catalogue.yml). Contrairement au releve de
| nuit, elle REMPLACE des valeurs deja saisies :
| - couverture heberge ailleurs que sur un site connu : celle de MangaUpdates.
|   Une image envoyee par un membre (/api/covers/) est gardee ;
| - resume francais : celui de WEBTOON, editeur officiel, sinon MangaDex ;
| - auteur, artiste et pays : ceux des sources, s'ils different vraiment ;
| - genres : ajoutes, jamais retires.
| Chaque remplacement est journalise avec l'ancienne valeur : le journal
| permet de revenir en arriere. Un dernier bloc liste les resumes francais
| qu'aucune source ne confirme, a relire.
*/
const COVER_SITES = ['mangaupdates.com', 'mangadex.org', 'pstatic.net', 'webtoons.com']

const WEBTOON_FR = /https:\/\/www\.webtoons\.com\/fr\/[a-z0-9-]+\/[a-z0-9-]+\/list\?title_no=\d+/

export function isTrustedCover(url: string) {
  if (url.startsWith('/api/covers/')) return true
  if (!URL.canParse(url)) return false
  const host = new URL(url).hostname
  return COVER_SITES.some((site) => host === site || host.endsWith(`.${site}`))
}

/** Resume de l'editeur : description du flux, avant le premier episode. */
export function summaryFromWebtoonRss(xml: string) {
  const header = xml.split('<item>')[0]
  return cleanSummary(
    header.match(/<description>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/description>/)?.[1]
  )
}

/** "KI Soryeong, Chugong" et "chugong, Ki Soryeong" : les memes personnes. */
const sameNames = (a: string | null, b: string) => {
  const names = (text: string) => text.split(',').map(normalizeTitle).sort().join('|')
  return a !== null && names(a) === names(b)
}

interface Row {
  id: string
  title: string
  author: string
  artist: string | null
  cover_url: string | null
  description_fr: string | null
  description_fr_by_site: boolean
  description_en: string | null
  origin_country: string | null
  mangaupdates_id: string | null
  mangadex_id: string | null
  webtoon_fr: string | null
}

export interface RefreshReport {
  checked: number
  changed: number
  failed: number
  /** Resumes francais qu'aucune source officielle ou MangaDex ne donne. */
  toReview: number
}

export async function refreshCatalogue(options: {
  dryRun?: boolean
  noDelay?: boolean
  get?: FetchJson
  log?: (line: string) => void
}): Promise<RefreshReport> {
  const { dryRun = false, noDelay = false, get = fetchSource, log = () => {} } = options
  const politeGet = politely(get, noDelay)
  const rows: Row[] = await db
    .from('webtoons')
    .whereNull('deleted_at')
    .where((query) => query.whereNotNull('mangaupdates_id').orWhereNotNull('mangadex_id'))
    .orderBy('title', 'asc')
    .select('id', 'title', 'author', 'artist', 'cover_url', 'description_fr')
    .select('description_fr_by_site', 'description_en', 'origin_country')
    .select('mangaupdates_id', 'mangadex_id')
    .select(
      db.raw(`(SELECT url FROM webtoon_links WHERE webtoon_id = webtoons.id
        AND url LIKE 'https://www.webtoons.com/fr/%' ORDER BY position LIMIT 1) AS webtoon_fr`)
    )

  const report: RefreshReport = { checked: 0, changed: 0, failed: 0, toReview: 0 }
  for (const row of rows) {
    try {
      const { series, manga, details } = await readSources(row, politeGet, { chapters: false })
      const feed = webtoonFeedUrl(
        row.webtoon_fr ?? String(series?.description ?? '').match(WEBTOON_FR)?.[0] ?? ''
      )
      // Un flux en panne n'empeche pas d'utiliser MangaDex.
      const official = feed
        ? await politeGet(feed).then(
            (xml) => summaryFromWebtoonRss(String(xml)),
            () => null
          )
        : null

      const changes: Record<string, string | boolean> = {}
      const replace = (column: keyof Row, value: string | null | undefined) => {
        if (value && value !== row[column]) changes[column] = value
      }
      if (!row.cover_url || !isTrustedCover(row.cover_url)) replace('cover_url', coverFrom(series))
      const summary = official ?? details?.descriptionFr
      replace('description_fr', summary?.slice(0, 10_000))
      // MangaDex seul cite parfois la plateforme ("Weibo Comic") comme auteur :
      // il ne remplace pas un nom deja saisi.
      const author = series ? authorsFrom(series, manga) : null
      if (author && !sameNames(row.author, author)) replace('author', author)
      const artist = series || !row.artist ? details?.artist : null
      if (artist && !sameNames(row.artist, artist)) replace('artist', artist)
      replace('origin_country', details?.country)
      if (!row.description_en) replace('description_en', details?.descriptionEn)

      report.checked++
      for (const [column, value] of Object.entries(changes)) {
        log(`${row.title} | ${column} | ${oneLine(row[column as keyof Row])} => ${oneLine(value)}`)
      }
      if (Object.keys(changes).length > 0) report.changed++
      if (!dryRun) {
        if (summary) changes.description_fr_by_site = false
        // updated_at garde la date de la derniere modification humaine.
        if (Object.keys(changes).length > 0) {
          await db.from('webtoons').where('id', row.id).update(changes)
        }
        await addGenres(db, row.id, details?.genreSlugs ?? [])
      }
      if (!summary && !row.description_fr_by_site) {
        report.toReview++
        log(
          `A RELIRE | ${row.mangaupdates_id ?? row.mangadex_id} | ${row.title} | ${oneLine(row.description_fr)} | ${oneLine(row.description_en ?? details?.descriptionEn)}`
        )
      }
    } catch (error) {
      report.failed++
      log(`${row.title} : echec (${error instanceof Error ? error.message : 'erreur inconnue'})`)
    }
  }
  return report
}

const oneLine = (value: unknown) =>
  value === null || value === undefined ? '(vide)' : String(value).replace(/\s+/g, ' ')
