import { randomUUID } from 'node:crypto'
import { BaseModel, beforeCreate, column } from '@adonisjs/lucid/orm'

export const LINK_LANGUAGES = ['fr', 'en', 'ko', 'ja', 'zh', 'other'] as const
export type LinkLanguage = (typeof LINK_LANGUAGES)[number]

/**
 * Adresse de lecture d'un webtoon. Donnee du catalogue, montree aux seuls
 * comptes connectes (WebtoonsController). position 0 = lien principal.
 */
export default class WebtoonLink extends BaseModel {
  @column({ isPrimary: true, serializeAs: null })
  declare id: string

  @column({ serializeAs: null })
  declare webtoonId: string

  @column()
  declare url: string

  @column()
  declare language: LinkLanguage

  @column({ serializeAs: null })
  declare position: number

  @beforeCreate()
  static assignUuid(link: WebtoonLink) {
    link.id = randomUUID()
  }
}
