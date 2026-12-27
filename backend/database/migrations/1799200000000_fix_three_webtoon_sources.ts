import { randomUUID } from 'node:crypto'
import { BaseSchema } from '@adonisjs/lucid/schema'

/*
| Donnees seulement, sources verifiees avec Mvth1s le 27/12/2026. Fiches
| retrouvees par leur titre normalise : sans effet sur une base ou elles
| n'existent pas.
*/

// Un numero lie a tort le meme jour (wrong) est remplace ; toute autre source
// deja saisie est gardee.
const SOURCES: {
  title: string
  mangaupdatesId: string
  wrong?: string
  links: [language: string, url: string][]
}[] = [
  {
    title: 'isekai dans lautre monde une fois de plus',
    mangaupdatesId: 'zlrg026', // Reloaded Into the Other World
    wrong: 'ta8rw2d',
    links: [
      ['fr', 'https://www.webtoons.com/fr/action/reloaded-into-the-other-world/list?title_no=4567'],
      [
        'en',
        'https://www.webtoons.com/en/fantasy/reloaded-into-the-other-world/list?title_no=5173',
      ],
    ],
  },
  {
    title: 'an unparalleled martial arts spirit',
    // La version longue de 2021. Celle de 2020 (eb72ie6) a ete arretee a 17 chapitres.
    mangaupdatesId: 'mqabpiu',
    links: [
      ['fr', 'https://fr.mangatoon.mobi/784650-lesprit-martial-supreme'],
      [
        'en',
        'https://www.webcomicsapp.com/comic/The-Omnipotent-Martial-Spirit/63490da28c252b2d852a6217',
      ],
    ],
  },
  {
    title: 'levolution commence avec un grand arbre',
    mangaupdatesId: 'tl84n1q', // Starting Over as a Tree
    links: [],
  },
]

/** "Doctor & Daughter" : manga de 2008 relie a tort au manhua du meme nom. */
const WRONG_MANGA = '14nh29n'
const RIGHT_MANHUA = 'ed79f71c-beb1-4133-9be5-37a45fc57895'
const AUTHOR = '安徽微漫'
/** Genres du manga que le manhua n'a pas. */
const WRONG_GENRES = ['ecchi', 'mature', 'vie-scolaire', 'science-fiction', 'seinen', 'girls-love']

export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      const addLink = (webtoonId: string, language: string, url: string) =>
        db.rawQuery(
          `INSERT INTO webtoon_links (id, webtoon_id, url, language, position)
           SELECT ?::uuid, ?::uuid, ?, ?,
             (SELECT COALESCE(MAX(position) + 1, 0) FROM webtoon_links WHERE webtoon_id = ?::uuid)
           ON CONFLICT (webtoon_id, url) DO NOTHING`,
          [randomUUID(), webtoonId, url, language, webtoonId]
        )

      for (const { title, mangaupdatesId, wrong, links } of SOURCES) {
        const webtoon = await db
          .from('webtoons')
          .where('normalized_title', title)
          .whereNull('deleted_at')
          .select('id', 'mangaupdates_id')
          .first()
        if (!webtoon) continue
        if (!webtoon.mangaupdates_id || webtoon.mangaupdates_id === wrong) {
          // synced_at NULL : le prochain releve complete la fiche.
          await db
            .from('webtoons')
            .where('id', webtoon.id)
            .update({ mangaupdates_id: mangaupdatesId, synced_at: null })
        }
        for (const [language, url] of links) await addLink(webtoon.id, language, url)
      }

      const doctor = await db
        .from('webtoons')
        .where('mangaupdates_id', WRONG_MANGA)
        .where('normalized_title', 'doctor daughter')
        .whereNull('deleted_at')
        .select('id')
        .first()
      if (!doctor) return
      // Seules les valeurs venues du manga partent : une correction faite a la
      // main entre-temps reste. L'etat "terminee" est juste (40 chapitres).
      await db.rawQuery(
        `UPDATE webtoons SET
           mangaupdates_id = NULL,
           mangadex_id = ?,
           author = CASE WHEN author ILIKE 'youkihi' THEN ? ELSE author END,
           artist = CASE WHEN artist ILIKE 'youkihi' THEN ? ELSE artist END,
           cover_url = CASE WHEN cover_url LIKE '%/i143978.%' THEN NULL ELSE cover_url END,
           description_en = CASE WHEN description_en LIKE '%Shiga Ayano%' THEN NULL
             ELSE description_en END,
           origin_country = CASE WHEN origin_country = 'JP' THEN 'CN' ELSE origin_country END,
           release_start = CASE WHEN release_start = '2008' THEN '2019' ELSE release_start END,
           synced_at = NULL
         WHERE id = ?`,
        [RIGHT_MANHUA, AUTHOR, AUTHOR, doctor.id]
      )
      await db
        .from('webtoon_titles')
        .where('webtoon_id', doctor.id)
        .where((query) =>
          query
            .whereILike('title', '%Ikinue Musume%')
            .orWhereIn('title', [
              'ドクター＆ドーター',
              '猎奇博士的女儿',
              '猟奇博士と生贄娘 ドクター＆ドーター',
            ])
        )
        .delete()
      await db
        .from('webtoon_genres')
        .where('webtoon_id', doctor.id)
        .whereIn('genre_id', db.from('genres').whereIn('slug', WRONG_GENRES).select('id'))
        .delete()
      await addLink(doctor.id, 'zh', 'https://ac.qq.com/Comic/comicInfo/id/648202')
    })
  }

  // Rien a defaire : l'ancienne liaison etait fausse.
  async down() {}
}
