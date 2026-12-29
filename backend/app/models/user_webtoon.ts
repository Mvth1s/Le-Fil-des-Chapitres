import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import {
  BaseModel,
  beforeCreate,
  beforeSave,
  belongsTo,
  column,
  hasMany,
  manyToMany,
  scope,
} from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany, ManyToMany } from '@adonisjs/lucid/types/relations'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import User from '#models/user'
import Webtoon from '#models/webtoon'
import ReadingLog from '#models/reading_log'
import Tag from '#models/tag'
import { todayInParis } from '#validators/reading_date_rule'

export const USER_WEBTOON_STATUSES = [
  'reading',
  'completed',
  'on_hold',
  'dropped',
  'plan_to_read',
] as const

export type UserWebtoonStatus = (typeof USER_WEBTOON_STATUSES)[number]

export const READING_LANGUAGES = ['fr', 'en'] as const
export type ReadingLanguage = (typeof READING_LANGUAGES)[number]

/**
 * Ligne de progression de lecture d'un utilisateur pour un webtoon donne.
 * Toute donnee de suivi (statut, chapitres lus, note, dates) vit ici et
 * uniquement ici, jamais sur le modele Webtoon.
 */
export default class UserWebtoon extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare webtoonId: string

  // Contrainte CHECK enforcee en base par la migration (voir
  // USER_WEBTOON_STATUSES ci-dessus pour la liste des valeurs valides,
  // reutilisee par les validators VineJS).
  @column()
  declare status: UserWebtoonStatus

  @column()
  declare chaptersRead: number

  // Le driver pg renvoie les DECIMAL sous forme de string (evite les pertes
  // de precision flottante) : on reconvertit en number pour que l'API
  // renvoie un vrai nombre JSON plutot que "9.5".
  @column({
    consume: (value: string | null) => (value === null ? null : Number(value)),
  })
  declare rating: number | null

  @column()
  declare comment: string | null

  // Lien de lecture note par le membre pour lui seul (jamais dans le catalogue).
  @column()
  declare personalLink: string | null

  // Langue de lecture : la progression reste unique. Francais par defaut.
  @column()
  declare readingLanguage: ReadingLanguage

  // Nombre de chapitres lus refuse par l'administrateur (services/chapter_reports.ts).
  @column({ serializeAs: null })
  declare dismissedChapter: number | null

  @column.date()
  declare startedAt: DateTime | null

  @column.date()
  declare finishedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @beforeCreate()
  static assignUuid(userWebtoon: UserWebtoon) {
    userWebtoon.id = randomUUID()
    userWebtoon.readingLanguage ??= 'fr'
  }

  /**
   * Regles metier CLAUDE.md section 5, centralisees ici plutot que dupliquees
   * dans chaque controller qui modifie une entree (store/update/progress) :
   * - le statut passe automatiquement a "completed" quand chapters_read
   *   atteint chapters_total (si ce dernier est defini), uniquement si la
   *   serie est terminee (publication_status = "finished", roadmap etape
   *   17) : pour une serie en cours, en pause ou annulee, etre a jour ne
   *   veut pas dire avoir fini. La regle ne joue que quand chapters_read
   *   change : un webtoon qui passe ensuite de "ongoing" a "finished" ne
   *   termine pas retroactivement les lecteurs deja a jour (ils passent
   *   le statut a la main, ou au prochain changement de chapitres) ;
   * - started_at/finished_at se renseignent automatiquement au passage dans
   *   le statut correspondant, si pas deja fournis explicitement. Seul un
   *   changement de statut dans cette sauvegarde les declenche : une date
   *   effacee volontairement (null) sur une entree deja "completed" ou
   *   "reading" reste effacee.
   */
  @beforeSave()
  static async applyProgressRules(userWebtoon: UserWebtoon) {
    // Un refus porte sur une langue : il ne vaut plus dans l'autre.
    if (userWebtoon.$dirty.readingLanguage !== undefined) userWebtoon.dismissedChapter = null

    if (userWebtoon.$dirty.chaptersRead !== undefined) {
      const webtoon = await Webtoon.find(userWebtoon.webtoonId)
      if (
        webtoon &&
        webtoon.publicationStatus === 'finished' &&
        webtoon.chaptersTotal !== null &&
        userWebtoon.chaptersRead >= webtoon.chaptersTotal
      ) {
        userWebtoon.status = 'completed'
      }
    }

    if (userWebtoon.$dirty.status === 'reading' && !userWebtoon.startedAt) {
      userWebtoon.startedAt = todayInParis()
    }
    if (userWebtoon.$dirty.status === 'completed' && !userWebtoon.finishedAt) {
      userWebtoon.finishedAt = todayInParis()
    }
  }

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @belongsTo(() => Webtoon)
  declare webtoon: BelongsTo<typeof Webtoon>

  // Journal de progression (etape 14), supprime en cascade avec l'entree.
  @hasMany(() => ReadingLog)
  declare readingLogs: HasMany<typeof ReadingLog>

  // Tags personnels (etape 18). Associations supprimees en cascade avec
  // l'entree ou avec le tag.
  @manyToMany(() => Tag, {
    pivotTable: 'user_webtoon_tags',
    pivotForeignKey: 'user_webtoon_id',
    pivotRelatedForeignKey: 'tag_id',
  })
  declare tags: ManyToMany<typeof Tag>

  /**
   * Corbeille (roadmap etape 19) : entrees dont le webtoon n'est PAS en
   * corbeille. Une entree d'un webtoon supprime reste en base (restauration
   * a l'identique) mais doit etre masquee partout : liste, statistiques,
   * comptage des tags, acces direct par id (404).
   */
  static visible = scope((query: ModelQueryBuilderContract<typeof UserWebtoon>) => {
    query.whereHas('webtoon', (webtoonQuery) => {
      webtoonQuery.whereNull('webtoons.deleted_at')
    })
  })
}
