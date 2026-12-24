import { randomUUID } from 'node:crypto'
import { BaseModel, beforeCreate, column, manyToMany } from '@adonisjs/lucid/orm'
import type { ManyToMany } from '@adonisjs/lucid/types/relations'
import type { RelationQueryBuilderContract } from '@adonisjs/lucid/types/relations'
import Webtoon from '#models/webtoon'

export const GENRE_KINDS = ['genre', 'public', 'theme'] as const
export type GenreKind = (typeof GENRE_KINDS)[number]

/** Ordre d'affichage : les genres d'abord, puis le public et les themes. */
export function orderGenres(query: RelationQueryBuilderContract<typeof Genre, any>) {
  query.orderBy('genres.kind', 'asc').orderBy('genres.name', 'asc')
}

export default class Genre extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare name: string

  @column()
  declare slug: string

  // genre : famille (Action), theme : sujet (Murim), public : lectorat (Shonen).
  @column()
  declare kind: GenreKind

  // Pas de created_at/updated_at : table de reference statique (seeder),
  // voir la migration create_genres_table.

  @beforeCreate()
  static assignUuid(genre: Genre) {
    genre.id = randomUUID()
  }

  @manyToMany(() => Webtoon, {
    pivotTable: 'webtoon_genres',
  })
  declare webtoons: ManyToMany<typeof Webtoon>
}
