import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import {
  BaseModel,
  beforeCreate,
  beforeSave,
  column,
  hasMany,
  manyToMany,
} from '@adonisjs/lucid/orm'
import type { HasMany, ManyToMany } from '@adonisjs/lucid/types/relations'
import Genre from '#models/genre'
import WebtoonTitle from '#models/webtoon_title'
import { normalizeTitle } from '#services/title_normalizer'

export default class Webtoon extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare title: string

  // Forme canonique du titre (voir services/title_normalizer.ts), remplie
  // par le hook normalize. Detail interne de recherche, jamais expose.
  @column({ serializeAs: null })
  declare normalizedTitle: string

  @column()
  declare author: string

  @column()
  declare description: string | null

  @column()
  declare coverUrl: string | null

  // NULL = publication en cours, le total de chapitres n'est pas encore connu.
  @column()
  declare chaptersTotal: number | null

  @column()
  declare link: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @beforeCreate()
  static assignUuid(webtoon: Webtoon) {
    webtoon.id = randomUUID()
  }

  @beforeSave()
  static normalize(webtoon: Webtoon) {
    if (webtoon.$dirty.title !== undefined) {
      webtoon.normalizedTitle = normalizeTitle(webtoon.title)
    }
  }

  @manyToMany(() => Genre, {
    pivotTable: 'webtoon_genres',
  })
  declare genres: ManyToMany<typeof Genre>

  // Titres alternatifs (roadmap etape 16), supprimes en cascade avec le
  // webtoon (FK ON DELETE CASCADE).
  @hasMany(() => WebtoonTitle)
  declare alternativeTitles: HasMany<typeof WebtoonTitle>
}
