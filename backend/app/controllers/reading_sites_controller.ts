import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import vine from '@vinejs/vine'

const HOST = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/
const hostSchema = () => vine.string().trim().toLowerCase().regex(HOST)
const moveSiteValidator = vine.compile(vine.object({ from: hostSchema(), to: hostSchema() }))

// "https://hote/chemin" decoupe sur "/" : pas d'expression reguliere, dont le
// "?" serait lu comme un parametre par knex.
const host = (url: string) => `lower(split_part(${url}, '/', 3))`
const moved = (url: string) =>
  `split_part(${url}, '/', 1) || '//' || ?::text || ` +
  `substr(${url}, length(split_part(${url}, '/', 1) || '//' || split_part(${url}, '/', 3)) + 1)`

/**
 * Sites de lecture (admin). Pas de table : la liste est calculee a partir
 * des liens, donc toujours juste. Quand un site change de domaine, tous ses
 * liens sont corriges d'un coup.
 */
export default class ReadingSitesController {
  /** GET /api/reading-sites : sites, du plus utilise au moins utilise. */
  async index({ response }: HttpContext) {
    const { rows } = await db.rawQuery(
      `SELECT ${host('url')} AS host, count(*)::int AS links,
              count(DISTINCT webtoon_id)::int AS webtoons,
              array_agg(DISTINCT language::text ORDER BY language::text) AS languages
       FROM webtoon_links GROUP BY 1 ORDER BY 2 DESC, 1`
    )
    return response.ok(rows)
  }

  /**
   * PUT /api/reading-sites { from, to } : remplace le domaine dans l'adresse,
   * le reste du chemin ne change pas. Un lien qui existe deja sous le
   * nouveau domaine sur la meme fiche est retire au lieu d'etre double.
   */
  async update({ request, response }: HttpContext) {
    const { from, to } = await request.validateUsing(moveSiteValidator)
    const updated = await db.transaction(async (trx) => {
      await trx.rawQuery(
        `DELETE FROM webtoon_links old USING webtoon_links kept
         WHERE ${host('old.url')} = ? AND kept.webtoon_id = old.webtoon_id
           AND kept.id <> old.id AND kept.url = ${moved('old.url')}`,
        [from, to]
      )
      const result = await trx.rawQuery(
        `UPDATE webtoon_links SET url = ${moved('url')}
         WHERE ${host('url')} = ? AND length(${moved('url')}) <= 500`,
        [to, from, to]
      )
      return result.rowCount as number
    })
    return response.ok({ updated })
  }
}
