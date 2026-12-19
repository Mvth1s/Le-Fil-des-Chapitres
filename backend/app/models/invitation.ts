import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, beforeCreate, column } from '@adonisjs/lucid/orm'

/**
 * Invitation a l'inscription (roadmap etape 24), creee par
 * `node ace user:invite`. Seul le hash SHA-256 du jeton est stocke
 * (app/services/auth_tokens.ts).
 */
export default class Invitation extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column({ serializeAs: null })
  declare tokenHash: string

  @column()
  declare email: string | null

  @column.dateTime()
  declare expiresAt: DateTime

  @column.dateTime()
  declare usedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @beforeCreate()
  static assignUuid(invitation: Invitation) {
    invitation.id = randomUUID()
  }
}
