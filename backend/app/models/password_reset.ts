import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, beforeCreate, column } from '@adonisjs/lucid/orm'

/**
 * Lien de reinitialisation du mot de passe (roadmap etape 24), cree par
 * `node ace user:reset-password`. Seul le hash SHA-256 du jeton est stocke
 * (app/services/auth_tokens.ts).
 */
export default class PasswordReset extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column({ serializeAs: null })
  declare tokenHash: string

  @column()
  declare userId: string

  @column.dateTime()
  declare expiresAt: DateTime

  @column.dateTime()
  declare usedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @beforeCreate()
  static assignUuid(reset: PasswordReset) {
    reset.id = randomUUID()
  }
}
