import db from '@adonisjs/lucid/services/db'
import { UNKNOWN_AUTHOR } from '#services/catalogue_enrich'

/** Ce qui manque a une fiche, dans l'ordre d'affichage de la page. */
export type CatalogueIssue = 'source' | 'cover' | 'summary' | 'author'

/** Fiches actives a completer a la main, par titre. */
export async function catalogueIssues() {
  const rows: {
    id: string
    title: string
    source: boolean
    cover: boolean
    summary: boolean
    author: boolean
  }[] = await db
    .from('webtoons')
    .whereNull('deleted_at')
    .select('id', 'title')
    .select(
      db.raw(
        `mangaupdates_id IS NULL AND mangadex_id IS NULL AS source,
         cover_url IS NULL AS cover,
         description_fr IS NULL AS summary,
         author = ? AS author`,
        [UNKNOWN_AUTHOR]
      )
    )
    .orderBy('title', 'asc')
  const kinds: CatalogueIssue[] = ['source', 'cover', 'summary', 'author']
  return rows
    .map((row) => ({
      id: row.id,
      title: row.title,
      issues: kinds.filter((kind) => row[kind]),
    }))
    .filter(({ issues }) => issues.length > 0)
}
