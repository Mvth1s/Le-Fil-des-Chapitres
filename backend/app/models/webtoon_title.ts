import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, beforeCreate, beforeSave, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Webtoon from '#models/webtoon'
import { normalizeTitle } from '#services/title_normalizer'

export const WEBTOON_TITLE_LANGUAGES = ['fr', 'en', 'ko', 'ja', 'other'] as const

export type WebtoonTitleLanguage = (typeof WEBTOON_TITLE_LANGUAGES)[number]

/**
 * Titre alternatif d'un webtoon (traduction, titre original, abreviation).
 * Donnee du catalogue, partagee : aucun lien avec un utilisateur (regle
 * d'architecture 1).
 */
export default class WebtoonTitle extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare webtoonId: string

  @column()
  declare title: string

  @column()
  declare language: WebtoonTitleLanguage

  // Detail interne de recherche, jamais expose par l'API.
  @column({ serializeAs: null })
  declare normalizedTitle: string

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @beforeCreate()
  static assignUuid(webtoonTitle: WebtoonTitle) {
    webtoonTitle.id = randomUUID()
  }

  @beforeSave()
  static normalize(webtoonTitle: WebtoonTitle) {
    if (webtoonTitle.$dirty.title !== undefined) {
      webtoonTitle.normalizedTitle = normalizeTitle(webtoonTitle.title)
    }
  }

  @belongsTo(() => Webtoon)
  declare webtoon: BelongsTo<typeof Webtoon>
}
