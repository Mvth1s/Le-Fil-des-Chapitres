/*
| Resumes et sources d'une fiche. Avant la 0.9.0, une seule description
| melangeait le texte, des blocs de liens et une ligne "Source : <adresse>"
| qui servait au releve de nuit. Chaque chose a maintenant sa colonne ;
| ce decoupage sert a la migration et aux anciens fichiers d'import.
*/
const SOURCE_LINE =
  /^\s*Source : https:\/\/(?:www\.mangaupdates\.com\/series|mangadex\.org\/title)\/\S*\s*$/gm
const MANGAUPDATES_URL = /https:\/\/www\.mangaupdates\.com\/series\/([0-9a-z]{1,12})(?![0-9a-z])/
const MANGADEX_URL = /https:\/\/mangadex\.org\/title\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/

export interface SplitDescription {
  descriptionFr: string | null
  descriptionEn: string | null
  mangaupdatesId: string | null
  mangadexId: string | null
}

/**
 * Vrai pour un texte qui n'est qu'une liste de liens ("**Link:** - Official
 * French - [Piccoma](...)") : sans les liens, les noms de langue et les
 * etiquettes, il ne reste aucune phrase.
 */
function isLinkList(text: string) {
  if (!/\bLinks?\b|\]\(|https?:\/\//i.test(text)) return false
  const rest = text
    .replace(/\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(
      /\b(links?|official|raw|english|french|original|webtoon|webcomic|novel|piccoma)\b/gi,
      ''
    )
  const words = rest.match(/\p{L}+/gu)?.length ?? 0
  return words < 12 && !/[.!?…]/.test(rest)
}

/**
 * Texte seul : sans les blocs "**Original Webtoon:**", listes de liens que
 * MangaUpdates ajoute a la fin, ni les liens Markdown.
 */
export function cleanSummary(text: string | null | undefined): string | null {
  if (!text || isLinkList(text)) return null
  const [summary] = text.replace(/\r/g, '').split(/^\s*(?:\*\*|-{3,}|\[Original )/m)
  // Un texte qui commence par du gras : seuls les blocs en "**...:**" sont coupes.
  const kept =
    summary.trim() === '' ? text.replace(/\r/g, '').split(/^\s*\*\*[^*\n]+:\s*\*\*/m)[0] : summary
  return (
    (kept.trim() === '' ? text : kept)
      .trim()
      // Origine du texte : "From Tapas:", "From [Tappytoon](/group/...):".
      .replace(/^From (?:\[[^\]]+\]\([^)]*\)|[A-Z][\w.]*(?: [A-Z][\w.]*){0,2}):\s+/, '')
      .replace(/\[([^\]]+)\]\((?:https?:\/)?\/[^)]*\)/g, '$1')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim() || null
  )
}

/** Compte de mots tres frequents : suffit a distinguer deux langues. */
export function isFrench(text: string) {
  const count = (words: RegExp) => text.toLowerCase().match(words)?.length ?? 0
  return (
    count(/\b(le|la|les|des|une|est|dans|qui|pour|et|son)\b/g) >
    count(/\b(the|and|of|is|to|in|his|with|her|that)\b/g)
  )
}

export function splitDescription(description: string | null | undefined): SplitDescription {
  const text = description ?? ''
  const summary = cleanSummary(text.replace(SOURCE_LINE, ''))
  const french = summary !== null && isFrench(summary)
  return {
    descriptionFr: french ? summary : null,
    descriptionEn: french ? null : summary,
    mangaupdatesId: text.match(MANGAUPDATES_URL)?.[1] ?? null,
    mangadexId: text.match(MANGADEX_URL)?.[1] ?? null,
  }
}
