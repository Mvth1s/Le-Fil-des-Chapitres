import db from '@adonisjs/lucid/services/db'
import type { PublicationStatus, ReleaseFrequency } from '#models/webtoon'
import type { WebtoonTitleLanguage } from '#models/webtoon_title'
import { normalizeTitle } from '#services/title_normalizer'

/*
| Lecture des reponses de MangaUpdates et MangaDex : titres, etat de la serie,
| auteurs, couverture, rythme de parution. Partage par le releve de nuit
| (catalogue_sync.ts) et la recherche a l'ajout (catalogue_lookup.ts).
| Aucune requete vers ces sites ici.
*/

/** "Novel" et assimiles : hors sujet. */
export const COMIC_TYPES = ['Manhwa', 'Manhua', 'Manga', 'OEL', 'French', 'Thai', 'Vietnamese']

/** Auteur saisi faute de mieux : remplace des qu'une source en donne un. */
export const UNKNOWN_AUTHOR = 'Inconnu'

/** Plafond d'une fiche, releve et saisie compris (validators, formulaire). */
export const MAX_ALTERNATIVE_TITLES = 100

export interface FoundTitle {
  title: string
  language: WebtoonTitleLanguage
}

/** Identifiant d'adresse (base 36) depuis l'identifiant d'API (base 10). */
export const toSourceId = (seriesId: number | string) => Number(seriesId).toString(36)

/** MangaUpdates renvoie "&#039;" ou "&amp;" dans ses titres. */
export function decodeEntities(text: string) {
  return text
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/** Adresse acceptee par la colonne cover_url, null sinon. */
export function httpsUrl(value: unknown) {
  return typeof value === 'string' && value.startsWith('https://') && value.length <= 500
    ? value
    : null
}

/** MangaUpdates ne donne pas la langue : seule une ecriture propre la prouve. */
function languageOf(title: string): WebtoonTitleLanguage {
  if (/\p{Script=Hangul}/u.test(title)) return 'ko'
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(title)) return 'ja'
  return 'other'
}

/**
 * Tous les titres connus, une fois chacun. MangaDex d'abord : il donne la
 * langue. "ko-ro" (coreen en lettres latines) n'est pas du coreen : "other".
 */
export function titlesFrom(series: any, manga: any): FoundTitle[] {
  const known: readonly string[] = ['fr', 'en', 'ko', 'ja']
  const attributes = manga?.attributes ?? {}
  const found: FoundTitle[] = [
    ...[attributes.title ?? {}, ...(attributes.altTitles ?? [])].flatMap((entry: object) =>
      Object.entries(entry).map(([code, title]) => ({
        title: String(title),
        language: (known.includes(code) ? code : 'other') as WebtoonTitleLanguage,
      }))
    ),
    ...[series?.title, ...(series?.associated ?? []).map((row: any) => row.title)]
      .filter(Boolean)
      .map((value) => {
        const title = decodeEntities(String(value))
        return { title, language: languageOf(title) }
      }),
  ]
  const seen = new Set<string>()
  return found
    .map((entry) => ({ ...entry, title: entry.title.trim() }))
    .filter(({ title }) => {
      const form = normalizeTitle(title)
      if (form === '' || title.length > 255 || seen.has(form)) return false
      seen.add(form)
      return true
    })
}

/**
 * Titres a ajouter a une fiche : ni deja presents, ni utilises par une autre
 * fiche active (regle anti-doublon de validators/webtoon_title_rules.ts).
 */
export async function newTitles(
  found: FoundTitle[],
  webtoon: { id: string | null; title: string }
): Promise<FoundTitle[]> {
  if (found.length === 0) return []
  const forms = found.map(({ title }) => normalizeTitle(title))
  const main = db
    .from('webtoons')
    .whereNull('deleted_at')
    .whereIn('normalized_title', forms)
    .select('normalized_title')
  const alternative = db
    .from('webtoon_titles')
    .join('webtoons', 'webtoons.id', 'webtoon_titles.webtoon_id')
    .whereNull('webtoons.deleted_at')
    .whereIn('webtoon_titles.normalized_title', forms)
    .select('webtoon_titles.normalized_title')
  const used = new Set([
    normalizeTitle(webtoon.title),
    ...[...(await main), ...(await alternative)].map((row) => row.normalized_title),
  ])
  let room = MAX_ALTERNATIVE_TITLES
  if (webtoon.id) {
    const [{ count }] = await db
      .from('webtoon_titles')
      .where('webtoon_id', webtoon.id)
      .count('* as count')
    room -= Number(count)
  }
  return found.filter((_, index) => !used.has(forms[index])).slice(0, Math.max(0, room))
}

export function authorsFrom(series: any, manga: any): string | null {
  const names: string[] = [
    ...(series?.authors ?? []).filter((row: any) => row.type === 'Author'),
    ...(series ? [] : (manga?.relationships ?? []))
      .filter((row: any) => row.type === 'author')
      .map((row: any) => row.attributes ?? {}),
  ]
    .map((row: any) => decodeEntities(String(row.name ?? '')))
    .filter(Boolean)
  return [...new Set(names)].join(', ').slice(0, 255) || null
}

export const coverFrom = (series: any) => httpsUrl(series?.image?.url?.original)

function mangaUpdatesStatus(series: any): PublicationStatus | null {
  const text = String(series?.status ?? '')
  if (/ongoing/i.test(text)) return 'ongoing'
  if (/hiatus/i.test(text)) return 'hiatus'
  if (/discontinue|cancell?ed|dropped|axed/i.test(text)) return 'cancelled'
  return /\(completed?\)/i.test(text) ? 'finished' : null
}

function mangaDexStatus(manga: any): PublicationStatus | null {
  const known: Record<string, PublicationStatus> = {
    ongoing: 'ongoing',
    completed: 'finished',
    hiatus: 'hiatus',
    cancelled: 'cancelled',
  }
  return known[manga?.attributes?.status] ?? null
}

/**
 * Etat pour la fiche qu'on ajoute, relue avant l'enregistrement : MangaDex
 * d'abord, "en cours" dans le doute. Sur MangaUpdates, seul le texte libre
 * status convient ("179 Chapters (Complete)") : son champ completed parle de
 * la traduction, pas de la serie.
 */
export const suggestedStatus = (series: any, manga: any): PublicationStatus =>
  (manga ? mangaDexStatus(manga) : mangaUpdatesStatus(series)) ?? 'ongoing'

/**
 * Etat pour le releve, ecrit sans relecture : null si les deux sites se
 * contredisent. "Terminee" a tort ferait passer des lectures en Termine.
 */
export function agreedStatus(series: any, manga: any): PublicationStatus | null {
  const statuses = [mangaUpdatesStatus(series), mangaDexStatus(manga)].filter(
    (status) => status !== null
  )
  return new Set(statuses).size === 1 ? statuses[0] : null
}

/**
 * Chapitres des saisons precedentes, quand le compteur repart de 1 a chaque
 * saison ("S1: 78 Chapters, S2: 337 Chapters, S3: 235 Chapters", dernier
 * chapitre 235). 0 dans le doute : il faut que la derniere saison corresponde
 * au dernier chapitre, et qu'aucune plage "(58-100)" ne montre une
 * numerotation continue.
 */
export function previousSeasons(series: any): number {
  const latest = Number(series?.latest_chapter)
  const seasons = String(series?.status ?? '')
    .split('\n')
    .flatMap((line) => {
      const season = line.match(/^[\s*]*S(?:eason\s*)?(\d+)[\s*]*:[\s*]*(\d+)\s+Chapters?\b(.*)$/i)
      return season ? [{ chapters: Number(season[2]), range: /\d\s*\\?[-~]/.test(season[3]) }] : []
    })
  const last = seasons.at(-1)
  if (!last || seasons.length < 2 || seasons.some(({ range }) => range)) return 0
  // Quelques chapitres d'ecart : la traduction suit la version originale.
  if (latest > last.chapters + 1 || latest < last.chapters - 3) return 0
  return seasons.slice(0, -1).reduce((sum, { chapters }) => sum + chapters, 0)
}

/** Series WEBTOON francaise et anglaise citees par les sources. */
export function officialWebtoonLinks(series: any, manga: any) {
  const text = `${series?.description ?? ''} ${manga?.attributes?.links?.engtl ?? ''}`
  const found = new Map<'fr' | 'en', string>()
  const pattern =
    /https?:\/\/www\.webtoons\.com\/(fr|en)\/([\w-]+)\/([\w-]+)\/list\?title_no=(\d+)/gi
  for (const [, language, genre, slug, titleNo] of text.matchAll(pattern)) {
    const key = language.toLowerCase() as 'fr' | 'en'
    if (!found.has(key)) {
      found.set(
        key,
        `https://www.webtoons.com/${key}/${genre}/${slug}/list?title_no=${titleNo}`.toLowerCase()
      )
    }
  }
  return found
}

const DAY_MS = 24 * 3600 * 1000
/** Fenetre observee, et nombre de sorties sans lequel rien n'est deduit. */
const RHYTHM_WINDOW_DAYS = 120
const MIN_RELEASES = 5
/** Part des sorties qui tombent le meme jour pour l'appeler "habituel". */
const SAME_DAY_SHARE = 0.6

/**
 * Jour et frequence deduits des sorties datees de MangaUpdates. Plusieurs
 * equipes publient le meme chapitre : seule compte la premiere date ou un
 * numero depasse tous les precedents. null si le rythme n'est pas net.
 */
export function rhythmFrom(
  releases: { chapter: unknown; date: unknown }[],
  now = new Date()
): { day: number; frequency: ReleaseFrequency } | null {
  const since = now.getTime() - RHYTHM_WINDOW_DAYS * DAY_MS
  const sorted = releases
    .map(({ chapter, date }) => ({
      // "314-315" : le dernier numero du lot.
      chapter: Math.max(...(String(chapter ?? '').match(/\d+/g) ?? []).map(Number)),
      time: Date.parse(`${date}T00:00:00Z`),
    }))
    .filter(({ chapter, time }) => Number.isFinite(chapter) && time >= since)
    .sort((a, b) => a.time - b.time || a.chapter - b.chapter)
  const days: number[] = []
  let highest = 0
  for (const { chapter, time } of sorted) {
    if (chapter <= highest) continue
    highest = chapter
    if (days.at(-1) !== time) days.push(time)
  }
  if (days.length < MIN_RELEASES) return null

  const gaps = days.slice(1).map((time, index) => (time - days[index]) / DAY_MS)
  const median = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]
  const frequency: ReleaseFrequency | null =
    median >= 6 && median <= 8
      ? 'weekly'
      : median >= 13 && median <= 15
        ? 'biweekly'
        : median >= 27 && median <= 32
          ? 'monthly'
          : null
  if (!frequency) return null

  // 0 = lundi, comme release_day.
  const counts = Array.from({ length: 7 }, () => 0)
  for (const time of days) counts[(new Date(time).getUTCDay() + 6) % 7]++
  const most = Math.max(...counts)
  return most / days.length >= SAME_DAY_SHARE ? { day: counts.indexOf(most), frequency } : null
}

/**
 * Serie MangaUpdates d'une fiche sans source : un titre identique, et un seul
 * resultat qui le porte. Plusieurs series du meme nom : a relier a la main.
 * Un manga japonais aussi : ce catalogue suit des webtoons, l'homonyme est
 * presque toujours une autre oeuvre ("Doctor & Daughter", 27/12/2026).
 */
export function exactMatch(
  results: any[],
  titles: string[]
): { sourceId: string } | { reason: string } {
  const wanted = new Set(titles.map(normalizeTitle).filter(Boolean))
  const matches = new Map<string, string>(
    results
      .filter(({ record }) => COMIC_TYPES.includes(record.type))
      .filter((result) =>
        [result.hit_title, result.record.title].some(
          (title) => title && wanted.has(normalizeTitle(decodeEntities(String(title))))
        )
      )
      .map(({ record }) => [toSourceId(record.series_id), record.type])
  )
  if (matches.size === 0) return { reason: 'aucun titre identique' }
  if (matches.size > 1) return { reason: `${matches.size} séries du même nom` }
  const [[sourceId, type]] = matches
  return type === 'Manga' ? { reason: 'un manga japonais porte ce nom' } : { sourceId }
}
