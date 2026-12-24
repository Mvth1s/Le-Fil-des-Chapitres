import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import UserWebtoon, { USER_WEBTOON_STATUSES } from '#models/user_webtoon'
import { getCurrentUser } from '#services/current_user'
import {
  ACTIVITY_TIMEZONE,
  activityRangeValidator,
  resolveActivityRange,
} from '#validators/activity_range'

/*
| Statistiques d'activite (roadmap etape 15), toutes calculees en SQL sur
| reading_logs, filtrees sur l'utilisateur courant via user_webtoons.
|
| Chapitres lus d'un jour = somme des hausses (chapters_after -
| chapters_before > 0) du jour. Une baisse est une correction de saisie, pas
| une lecture : elle ne compte pas, et elle n'est pas soustraite non plus
| (une correction ne doit pas "effacer" une journee de lecture du calendrier).
|
| Un jour = jour civil a Paris : created_at (timestamptz) est converti par
| AT TIME ZONE avant d'etre tronque au jour. Un log a 23h30 UTC en hiver
| appartient donc au jour suivant.
|
| Corbeille (roadmap etape 19) : les entrees dont le webtoon est en
| corbeille, et leurs reading_logs, sont exclues de toutes les statistiques
| (scope UserWebtoon.visible, ou ACTIVE_WEBTOON_JOIN en SQL brut). Elles
| reviennent dans les chiffres a la restauration.
*/
const ACTIVE_WEBTOON_JOIN = 'JOIN webtoons w ON w.id = uw.webtoon_id AND w.deleted_at IS NULL'
const POSITIVE_DELTA = 'GREATEST(rl.chapters_after - rl.chapters_before, 0)'
const PARIS_DAY = `(rl.created_at AT TIME ZONE '${ACTIVITY_TIMEZONE}')::date`

/**
 * CAHIER_DES_CHARGES.md US-11. Agregations SQL plutot qu'un chargement
 * complet suivi d'un calcul en memoire (voir consignes backend du projet).
 */
export default class StatsController {
  async index(ctx: HttpContext) {
    const { response } = ctx
    const user = await getCurrentUser(ctx)

    const [totalRow] = await UserWebtoon.query()
      .apply((scopes) => scopes.visible())
      .where('userId', user.id)
      .count('* as total')

    const [chaptersRow] = await UserWebtoon.query()
      .apply((scopes) => scopes.visible())
      .where('userId', user.id)
      .sum('chapters_read as total')

    const statusRows = await UserWebtoon.query()
      .apply((scopes) => scopes.visible())
      .where('userId', user.id)
      .groupBy('status')
      .select('status')
      .count('* as count')

    const byStatus = Object.fromEntries(USER_WEBTOON_STATUSES.map((status) => [status, 0]))
    for (const row of statusRows) {
      byStatus[row.status] = Number(row.$extras.count)
    }

    const topGenres = await db
      .from('user_webtoons')
      .where('user_webtoons.user_id', user.id)
      .join('webtoons', 'webtoons.id', 'user_webtoons.webtoon_id')
      .whereNull('webtoons.deleted_at')
      .join('webtoon_genres', 'webtoon_genres.webtoon_id', 'user_webtoons.webtoon_id')
      .join('genres', 'genres.id', 'webtoon_genres.genre_id')
      // Themes et public exclus : ce sont des statistiques de genres.
      .where('genres.kind', 'genre')
      .groupBy('genres.id', 'genres.name', 'genres.slug')
      .select('genres.name', 'genres.slug')
      .count('* as count')
      .orderBy('count', 'desc')
      .limit(3)

    const [distinctRow] = await db
      .from('user_webtoons')
      .where('user_webtoons.user_id', user.id)
      .join('webtoons', 'webtoons.id', 'user_webtoons.webtoon_id')
      .whereNull('webtoons.deleted_at')
      .join('webtoon_genres', 'webtoon_genres.webtoon_id', 'user_webtoons.webtoon_id')
      .join('genres', 'genres.id', 'webtoon_genres.genre_id')
      .where('genres.kind', 'genre')
      .countDistinct('webtoon_genres.genre_id as total')

    const topRated = await UserWebtoon.query()
      .apply((scopes) => scopes.visible())
      .where('userId', user.id)
      .whereNotNull('rating')
      .preload('webtoon')
      .orderBy('rating', 'desc')
      .limit(5)

    return response.ok({
      totalWebtoons: Number(totalRow.$extras.total),
      totalChaptersRead: Number(chaptersRow.$extras.total ?? 0),
      byStatus,
      topGenres: topGenres.map((row) => ({
        name: row.name,
        slug: row.slug,
        count: Number(row.count),
      })),
      topRated,
      distinctGenres: Number(distinctRow.total),
    })
  }

  /**
   * GET /api/stats/activity?from=YYYY-MM-DD&to=YYYY-MM-DD
   * - days : uniquement les jours avec au moins un chapitre, tries.
   * - currentStreak / longestStreak : calcules sur TOUT l'historique, pour
   *   ne pas dependre de la plage demandee (une serie commencee avant from
   *   garde sa vraie longueur).
   * - chaptersThisMonth : mois civil courant a Paris, independant de la plage.
   */
  async activity(ctx: HttpContext) {
    const { request, response } = ctx
    const user = await getCurrentUser(ctx)
    const payload = await request.validateUsing(activityRangeValidator)
    const { from, to } = resolveActivityRange(payload)

    // Bornes en heure de Paris converties en instants : la condition porte
    // directement sur created_at (pas de fonction sur la colonne).
    const days = await db.rawQuery(
      `SELECT to_char(${PARIS_DAY}, 'YYYY-MM-DD') AS day,
              SUM(${POSITIVE_DELTA})::int AS chapters
         FROM reading_logs rl
         JOIN user_webtoons uw ON uw.id = rl.user_webtoon_id
         ${ACTIVE_WEBTOON_JOIN}
        WHERE uw.user_id = ?
          AND rl.created_at >= CAST(? AS date)::timestamp AT TIME ZONE ?
          AND rl.created_at < (CAST(? AS date) + 1)::timestamp AT TIME ZONE ?
        GROUP BY 1
       HAVING SUM(${POSITIVE_DELTA}) > 0
        ORDER BY 1`,
      [user.id, from, ACTIVITY_TIMEZONE, to, ACTIVITY_TIMEZONE]
    )

    /*
    | Series ("gaps and islands") : pour des jours consecutifs, jour - rang
    | donne la meme valeur ; chaque valeur distincte est une serie.
    | La serie en cours est celle qui finit aujourd'hui ou hier : la journee
    | d'aujourd'hui n'est pas finie, elle ne casse pas encore la serie.
    */
    const streaks = await db.rawQuery(
      `WITH active AS (
         SELECT ${PARIS_DAY} AS day
           FROM reading_logs rl
           JOIN user_webtoons uw ON uw.id = rl.user_webtoon_id
           ${ACTIVE_WEBTOON_JOIN}
          WHERE uw.user_id = ?
          GROUP BY 1
         HAVING SUM(${POSITIVE_DELTA}) > 0
       ),
       islands AS (
         SELECT day, day - (ROW_NUMBER() OVER (ORDER BY day))::int AS grp FROM active
       ),
       series AS (
         SELECT MAX(day) AS last_day, COUNT(*)::int AS length FROM islands GROUP BY grp
       )
       SELECT COALESCE(MAX(length), 0)::int AS longest,
              COALESCE(MAX(length) FILTER (
                WHERE last_day >= (now() AT TIME ZONE ?)::date - 1
              ), 0)::int AS current
         FROM series`,
      [user.id, ACTIVITY_TIMEZONE]
    )

    const month = await db.rawQuery(
      `SELECT COALESCE(SUM(${POSITIVE_DELTA}), 0)::int AS total
         FROM reading_logs rl
         JOIN user_webtoons uw ON uw.id = rl.user_webtoon_id
         ${ACTIVE_WEBTOON_JOIN}
        WHERE uw.user_id = ?
          AND rl.created_at >= date_trunc('month', now() AT TIME ZONE ?) AT TIME ZONE ?`,
      [user.id, ACTIVITY_TIMEZONE, ACTIVITY_TIMEZONE]
    )

    const dayRows = days.rows as Array<{ day: string; chapters: number }>
    const streakRow = streaks.rows[0] as { longest: number; current: number }

    return response.ok({
      from,
      to,
      timezone: ACTIVITY_TIMEZONE,
      days: dayRows.map((row) => ({ date: row.day, chapters: row.chapters })),
      totalChapters: dayRows.reduce((sum, row) => sum + row.chapters, 0),
      currentStreak: streakRow.current,
      longestStreak: streakRow.longest,
      chaptersThisMonth: (month.rows[0] as { total: number }).total,
    })
  }
}
