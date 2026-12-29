import type {
  AlternativeTitle,
  LinkLanguage,
  LookupDetails,
  OriginCountry,
  Webtoon,
  WebtoonFormPayload,
  WebtoonLink,
} from '~/types/webtoon'
import type { ReadingLanguage, UserWebtoon, UserWebtoonStatus } from '~/types/user-webtoon'

// Libelles des informations de la fiche (formulaire, fiche, filtres).
export const LINK_LANGUAGE_LABELS: Record<LinkLanguage, string> = {
  fr: 'Français',
  en: 'Anglais',
  ko: 'Coréen',
  ja: 'Japonais',
  zh: 'Chinois',
  other: 'Autre',
}

export const COUNTRY_LABELS: Record<OriginCountry, string> = {
  KR: 'Corée du Sud',
  CN: 'Chine',
  JP: 'Japon',
  TW: 'Taïwan',
  TH: 'Thaïlande',
  ID: 'Indonésie',
  VN: 'Viêt Nam',
  FR: 'France',
  BE: 'Belgique',
  ES: 'Espagne',
  IT: 'Italie',
  GB: 'Royaume-Uni',
  US: 'États-Unis',
  CA: 'Canada',
}

// "2020", "mai 2020" ou "12 mai 2020" selon la precision connue. UTC : une
// date sans heure ne doit pas glisser d'un jour selon le fuseau.
export function partialDateLabel(value: string): string {
  if (value.length === 4) return value
  return new Intl.DateTimeFormat(dateLocale(), {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
    day: value.length === 10 ? 'numeric' : undefined,
  }).format(new Date(value))
}

// Periode de publication, null si aucune date n'est connue.
export function releasePeriodLabel(
  webtoon: Pick<Webtoon, 'releaseStart' | 'releaseEnd' | 'publicationStatus'>
): string | null {
  const start = webtoon.releaseStart ? partialDateLabel(webtoon.releaseStart) : null
  const end = webtoon.releaseEnd ? partialDateLabel(webtoon.releaseEnd) : null
  if (start && end) return start === end ? start : t('{0} à {1}', [start, end])
  if (end) return t('Terminé : {0}', [end])
  if (!start) return null
  return webtoon.publicationStatus === 'ongoing' ? t('Depuis {0}', [start]) : t('Début : {0}', [start])
}

// Site d'un lien de lecture, sans "www.". L'adresse vient de l'API, qui n'accepte
// que des URL http(s) valides.
export function linkSite(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : url
}

// Lien ouvert par le bouton "Lire" : celui que le membre a note pour lui,
// sinon le premier lien officiel dans sa langue de lecture, sinon le premier.
export function readingLink(
  webtoon: Pick<Webtoon, 'links'>,
  personalLink?: string | null,
  language: ReadingLanguage = 'fr'
): { url: string; language: WebtoonLink['language'] | null } | null {
  if (personalLink) return { url: personalLink, language: null }
  const links = webtoon.links ?? []
  return links.find((link) => link.language === language) ?? links[0] ?? null
}

const COVER_SOURCES: Record<string, string> = {
  'mangaupdates.com': 'MangaUpdates',
  'mangadex.org': 'MangaDex',
  'pstatic.net': 'WEBTOON',
  'webtoons.com': 'WEBTOON',
}

// Site d'ou vient la couverture, a crediter. null : image envoyee par un membre.
export function coverSource(url: string | null): string | null {
  if (!url || !URL.canParse(url)) return null
  const site = linkSite(url)
  const known = Object.keys(COVER_SOURCES).find((host) => site === host || site.endsWith(`.${host}`))
  return known ? (COVER_SOURCES[known] ?? site) : site
}

/** Langue de lecture d'une entree, francais par defaut. */
export function readingLanguageOf(entry: Pick<UserWebtoon, 'readingLanguage'>): ReadingLanguage {
  return entry.readingLanguage ?? 'fr'
}

type ReadingState = Pick<UserWebtoon, 'status' | 'chaptersRead' | 'readingLanguage'>
type LatestChapters = Pick<Webtoon, 'latestChapterFr' | 'latestChapterEn'>

/*
 * Chapitres parus au-dela de la progression, dans la langue de lecture. Si son
 * dernier chapitre est inconnu, l'autre langue est indiquee a la place : le
 * francais est souvent absent des sources du releve.
 * Seulement pour une lecture commencee : ailleurs, tout serait "a lire".
 */
function unreadChapters(entry: ReadingState, webtoon: LatestChapters) {
  if (entry.status !== 'reading' && entry.status !== 'on_hold') return null
  const latest = { fr: webtoon.latestChapterFr, en: webtoon.latestChapterEn }
  const wanted = readingLanguageOf(entry)
  const language = latest[wanted] ? wanted : wanted === 'fr' ? 'en' : 'fr'
  const count = (latest[language] ?? 0) - entry.chaptersRead
  return count > 0 ? { language, count } : null
}

// Nombre du badge, null si rien a lire (tri de la liste).
export function unreadCount(entry: UserWebtoon): number | null {
  return unreadChapters(entry, entry.webtoon)?.count ?? null
}

// Accueil : lectures en cours avec des chapitres non lus. Le plus petit retard
// d'abord : ce sont les series suivies au fil des sorties.
export function withNewChapters(entries: UserWebtoon[]): UserWebtoon[] {
  return entries
    .filter((entry) => entry.status === 'reading' && unreadCount(entry) !== null)
    .sort((a, b) => (unreadCount(a) ?? 0) - (unreadCount(b) ?? 0))
}

// "12 à lire en FR", null si rien de plus n'est connu.
export function remainingChaptersLabel(entry: ReadingState, webtoon: LatestChapters): string | null {
  const unread = unreadChapters(entry, webtoon)
  return unread && t('{0} à lire en {1}', [unread.count, unread.language.toUpperCase()])
}

// "Ch. 12 / 50, lu en FR". Rien de lu : pas de langue.
export function readingProgressLabel(
  entry: Pick<UserWebtoon, 'chaptersRead' | 'readingLanguage'>,
  chaptersTotal: number | null
): string {
  const progress = chapterProgressLabel(entry.chaptersRead, chaptersTotal)
  return entry.chaptersRead === 0
    ? t('Ch. {0}', [progress])
    : t('Ch. {0}, lu en {1}', [progress, readingLanguageOf(entry).toUpperCase()])
}

const SOURCES = {
  mangaupdates: {
    url: 'https://www.mangaupdates.com/series/',
    pattern: /^(?:https?:\/\/(?:www\.)?mangaupdates\.com\/series\/)?([0-9a-z]{1,12})(?:[/?#].*)?$/i,
  },
  mangadex: {
    url: 'https://mangadex.org/title/',
    pattern:
      /^(?:https?:\/\/(?:www\.)?mangadex\.org\/title\/)?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:[/?#].*)?$/i,
  },
}

/** Adresse publique d'une source, null sans identifiant. */
export function sourceUrl(source: keyof typeof SOURCES, id?: string | null): string | null {
  return id ? `${SOURCES[source].url}${id}` : null
}

/** Identifiant tire d'une adresse collee ; null si elle ne correspond pas. */
export function sourceIdFrom(source: keyof typeof SOURCES, value: string): string | null {
  return SOURCES[source].pattern.exec(value.trim())?.[1]?.toLowerCase() ?? null
}

/** Domaine seul, meme si une adresse complete a ete collee. */
export function siteHost(value: string): string {
  const text = value.trim().toLowerCase()
  return URL.canParse(text) ? new URL(text).hostname : text
}

// Choix de la page d'ajout (ListChoice.vue).
export interface ListChoiceValue {
  add: boolean
  status: UserWebtoonStatus
  link: string
}

/** Message d'erreur, '' si le lien est vide ou est une adresse web. */
export function personalLinkError(link: string): string {
  if (link.trim() === '') return ''
  try {
    if (/^https?:$/.test(new URL(link.trim()).protocol)) return ''
  } catch {
    // Adresse illisible.
  }
  return t('Indique une adresse complète, qui commence par https://.')
}

/** Fiche trouvee par la recherche, prete pour POST /api/webtoons. */
export function lookupPayload(details: LookupDetails): WebtoonFormPayload {
  const { duplicates: _duplicates, genres, author, ...fields } = details
  return {
    ...fields,
    author: author ?? '',
    releaseDay: null,
    releaseFrequency: null,
    genreIds: genres.map((genre) => genre.id),
  }
}

/**
 * Titres alternatifs d'une fiche : francais, anglais et langue d'origine
 * montres, le reste replie. Le chinois n'a pas de code a lui (TITLE_LANGUAGES) :
 * il se reconnait a son ecriture. Sans aucun titre a montrer, les 3 premiers.
 */
export function splitAlternativeTitles(
  webtoon: Pick<Webtoon, 'alternativeTitles' | 'originCountry'>
): { main: AlternativeTitle[]; more: AlternativeTitle[] } {
  const titles = webtoon.alternativeTitles ?? []
  const country = webtoon.originCountry
  const isMain = ({ title, language }: AlternativeTitle) =>
    language === 'fr' ||
    language === 'en' ||
    (language === 'ko' && country === 'KR') ||
    (language === 'ja' && country === 'JP') ||
    (language === 'other' &&
      (country === 'CN' || country === 'TW') &&
      /^[\p{Script=Han}\p{P}\p{N}\s]+$/u.test(title))
  const main = titles.filter(isMain)
  if (main.length === 0) return { main: titles.slice(0, 3), more: titles.slice(3) }
  return { main, more: titles.filter((title) => !isMain(title)) }
}
