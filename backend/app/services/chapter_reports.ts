import db from '@adonisjs/lucid/services/db'
import type { ReadingLanguage } from '#models/user_webtoon'

/*
| Chapitres lus au-dela du dernier chapitre connu dans la langue de lecture :
| la fiche partagee est en retard, ou le membre s'est trompe. L'administrateur
| tranche.
|
| Rien n'est enregistre au moment de la lecture : la liste se deduit des
| entrees. Un signalement disparait donc seul quand le membre corrige sa saisie
| ou quand le releve de nuit rattrape la fiche. Seul un refus est garde
| (dismissed_chapter), et ne vaut que pour ce nombre precis.
|
| Aucun pseudo n'est lu : l'administrateur n'a pas acces aux listes des autres.
*/
export interface ChapterReport {
  webtoonId: string
  language: ReadingLanguage
  chapter: number
}

const KNOWN = `CASE entry.reading_language
  WHEN 'fr' THEN webtoon.latest_chapter_fr ELSE webtoon.latest_chapter_en END`

// Un signalement par fiche et par langue : le plus haut des chapitres lus.
const PENDING = `
  FROM user_webtoons entry
  JOIN webtoons webtoon ON webtoon.id = entry.webtoon_id AND webtoon.deleted_at IS NULL
  WHERE entry.chapters_read > COALESCE(${KNOWN}, 0)
    AND entry.chapters_read IS DISTINCT FROM entry.dismissed_chapter
  GROUP BY webtoon.id, entry.reading_language`

/** D'abord ceux qui depassent aussi le total de la fiche. */
export async function pendingChapterReports() {
  const { rows } = await db.rawQuery(
    `SELECT webtoon.id AS "webtoonId", webtoon.title, entry.reading_language AS language,
            max(entry.chapters_read) AS chapter, max(${KNOWN}) AS known,
            webtoon.chapters_total AS "chaptersTotal"
     ${PENDING}
     ORDER BY max(entry.chapters_read) > COALESCE(webtoon.chapters_total, 0) DESC,
              webtoon.title, language`
  )
  return rows as (ChapterReport & {
    title: string
    known: number | null
    chaptersTotal: number | null
  })[]
}

export async function countPendingChapterReports() {
  const { rows } = await db.rawQuery(`SELECT count(*) AS total FROM (SELECT 1 ${PENDING}) reports`)
  return Number(rows[0].total)
}

/**
 * Monte le dernier chapitre de la langue, et le total. Jamais en baisse. Sans
 * effet si plus personne n'a lu jusque-la (saisie corrigee entre-temps).
 * updated_at ne bouge pas, comme pour le releve de nuit.
 */
export async function approveChapterReports(reports: ChapterReport[]) {
  await db.transaction(async (trx) => {
    for (const { webtoonId, language, chapter } of reports) {
      const column = language === 'fr' ? 'latest_chapter_fr' : 'latest_chapter_en'
      await trx.rawQuery(
        `UPDATE webtoons
         SET ${column} = GREATEST(${column}, ?::int),
             chapters_total = GREATEST(chapters_total, ?::int)
         WHERE id = ? AND deleted_at IS NULL AND EXISTS (
           SELECT 1 FROM user_webtoons
           WHERE webtoon_id = webtoons.id AND reading_language = ? AND chapters_read >= ?)`,
        [chapter, chapter, webtoonId, language, chapter]
      )
    }
  })
}

/** Ne plus signaler ce nombre. Un autre nombre sera signale a nouveau. */
export async function dismissChapterReports(reports: ChapterReport[]) {
  await db.transaction(async (trx) => {
    for (const { webtoonId, language, chapter } of reports) {
      await trx
        .from('user_webtoons')
        .where({ webtoon_id: webtoonId, reading_language: language, chapters_read: chapter })
        .update({ dismissed_chapter: chapter })
    }
  })
}
