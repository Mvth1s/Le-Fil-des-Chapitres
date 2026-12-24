import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, beforeCreate, column, manyToMany } from '@adonisjs/lucid/orm'
import type { ManyToMany } from '@adonisjs/lucid/types/relations'
import Webtoon from '#models/webtoon'
import type { UserRole } from '#services/user_roles'

export default class User extends BaseModel {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare username: string

  // Nullable : le compte cree avant l'etape 24 n'en a pas (voir la
  // migration 1798300000000). Stocke en minuscules par l'inscription.
  @column()
  declare email: string | null

  // Jamais serialise en JSON : evite qu'un hash bcrypt/scrypt ne finisse
  // dans une reponse API par erreur.
  @column({ serializeAs: null })
  declare password: string

  // Role (roadmap etape 25) : 'user' par defaut, 'admin' pour modifier et
  // supprimer les fiches du catalogue partage et gerer la corbeille. Change
  // par `node ace user:role`, jamais par l'API.
  @column()
  declare role: UserRole

  // Demande d'inscription pas encore acceptee par l'administrateur
  // (services/signup_requests.ts). null = compte actif.
  @column.dateTime({ serializeAs: null })
  declare pendingSince: DateTime | null

  @column({ serializeAs: null })
  declare signupNote: string | null

  get isAdmin() {
    return this.role === 'admin'
  }

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  /**
   * Genere l'UUID de la ligne avant l'insertion, comme les autres modeles.
   */
  @beforeCreate()
  static assignUuid(user: User) {
    user.id = randomUUID()
    // Meme defaut que la base : l'instance creee le porte aussi (reponse
    // de l'inscription).
    user.role ??= 'user'
  }

  /**
   * Les webtoons de la liste de lecture de cet utilisateur, avec les
   * colonnes de progression accessibles via `$extras` (ex: pivot_status,
   * pivot_chapters_read). Pour manipuler la progression elle-meme
   * (mise a jour, regles metier), preferer des requetes directes sur le
   * modele UserWebtoon plutot que cette relation en lecture seule.
   */
  @manyToMany(() => Webtoon, {
    pivotTable: 'user_webtoons',
    pivotColumns: ['status', 'chapters_read', 'rating', 'comment', 'started_at', 'finished_at'],
    pivotTimestamps: true,
  })
  declare webtoons: ManyToMany<typeof Webtoon>
}
