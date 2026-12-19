import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, beforeCreate, belongsTo, column, manyToMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, ManyToMany } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import UserWebtoon from '#models/user_webtoon'

// Cles des couleurs de la charte (CLAUDE.md section 8), sans hexadecimal :
// le frontend les traduit en variables CSS. Dupliquee dans la migration.
export const TAG_COLORS = ['primary', 'blue', 'rose', 'beige', 'accent'] as const

export type TagColor = (typeof TAG_COLORS)[number]

export const TAG_NAME_MAX_LENGTH = 40

// Garde-fou contre une liste de tags sans fin (usage personnel).
export const TAGS_PER_USER_LIMIT = 50

/**
 * Tag personnel (roadmap etape 18). Donnee de l'utilisateur, pas du
 * catalogue : il s'attache aux entrees de user_webtoons, jamais aux
 * webtoons (regle d'architecture 1).
 */
export default class Tag extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare name: string

  @column()
  declare color: TagColor

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @beforeCreate()
  static assignUuid(tag: Tag) {
    tag.id = randomUUID()
  }

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @manyToMany(() => UserWebtoon, {
    pivotTable: 'user_webtoon_tags',
    pivotForeignKey: 'tag_id',
    pivotRelatedForeignKey: 'user_webtoon_id',
  })
  declare userWebtoons: ManyToMany<typeof UserWebtoon>
}
