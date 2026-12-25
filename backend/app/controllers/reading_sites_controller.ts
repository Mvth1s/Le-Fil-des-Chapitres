import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import vine from '@vinejs/vine'
import { getCurrentUser } from '#services/current_user'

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
 * Sites des liens personnels du compte connecte. Pas de table : la liste est
 * calculee a partir des liens, donc toujours juste. Quand un site change de
 * domaine, tous ses liens sont corriges d'un coup, dans sa liste seulement.
 */
export default class ReadingSitesController {
  /** GET /api/reading-sites : sites, du plus utilise au moins utilise. */
  async index(ctx: HttpContext) {
    const user = await getCurrentUser(ctx)
    const { rows } = await db.rawQuery(
      `SELECT ${host('personal_link')} AS host, count(*)::int AS links
       FROM user_webtoons WHERE user_id = ? AND personal_link IS NOT NULL
       GROUP BY 1 ORDER BY 2 DESC, 1`,
      [user.id]
    )
    return ctx.response.ok(rows)
  }

  /**
   * PUT /api/reading-sites { from, to } : remplace le domaine dans l'adresse,
   * le reste du chemin ne change pas.
   */
  async update(ctx: HttpContext) {
    const user = await getCurrentUser(ctx)
    const { from, to } = await ctx.request.validateUsing(moveSiteValidator)
    const link = 'personal_link'
    const result = await db.rawQuery(
      `UPDATE user_webtoons SET ${link} = ${moved(link)}
       WHERE user_id = ? AND ${host(link)} = ? AND length(${moved(link)}) <= 500`,
      [to, user.id, from, to]
    )
    return ctx.response.ok({ updated: result.rowCount as number })
  }
}
