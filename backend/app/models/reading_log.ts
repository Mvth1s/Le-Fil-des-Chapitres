import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, beforeCreate, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import UserWebtoon from '#models/user_webtoon'

/**
 * Une ligne du journal de progression : passage de chaptersBefore a
 * chaptersAfter pour une entree de liste, a la date createdAt.
 * Ecrite uniquement par UserListController, dans la meme transaction que la
 * mise a jour de l'entree. Jamais modifiee ensuite.
 */
export default class ReadingLog extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userWebtoonId: string

  @column()
  declare chaptersBefore: number

  @column()
  declare chaptersAfter: number

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @beforeCreate()
  static assignUuid(readingLog: ReadingLog) {
    readingLog.id = randomUUID()
  }

  @belongsTo(() => UserWebtoon)
  declare userWebtoon: BelongsTo<typeof UserWebtoon>
}
