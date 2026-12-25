import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import {
  BaseModel,
  beforeCreate,
  beforeSave,
  column,
  hasMany,
  manyToMany,
  scope,
} from '@adonisjs/lucid/orm'
import type { HasMany, ManyToMany } from '@adonisjs/lucid/types/relations'
import Genre from '#models/genre'
import WebtoonLink from '#models/webtoon_link'
import WebtoonTitle from '#models/webtoon_title'
import { normalizeTitle } from '#services/title_normalizer'

// Rythme de parution (roadmap etape 17). Listes dupliquees dans la migration
// add_release_schedule_to_webtoons_table et reutilisees par les validators.
export const PUBLICATION_STATUSES = ['ongoing', 'hiatus', 'finished', 'cancelled'] as const
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number]

export const RELEASE_FREQUENCIES = ['weekly', 'biweekly', 'monthly', 'irregular'] as const
export type ReleaseFrequency = (typeof RELEASE_FREQUENCIES)[number]

// Liste dupliquee dans la migration 1798600000000 et dans le frontend.
export const ORIGIN_COUNTRIES = [
  'KR',
  'CN',
  'JP',
  'TW',
  'TH',
  'ID',
  'VN',
  'FR',
  'BE',
  'ES',
  'IT',
  'GB',
  'US',
  'CA',
] as const
export type OriginCountry = (typeof ORIGIN_COUNTRIES)[number]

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

  // Resume par langue ; la fiche affiche le francais s'il existe.
  @column()
  declare descriptionFr: string | null

  // Resume francais redige pour le site, faute de mieux : signale sur la
  // fiche, remplace par webtoons:sync si MangaDex en a un.
  @column()
  declare descriptionFrBySite: boolean

  @column()
  declare descriptionEn: string | null

  // Sources lues par webtoons:sync et citees sur la fiche. NULL = non suivie.
  @column()
  declare mangaupdatesId: string | null

  @column()
  declare mangadexId: string | null

  @column()
  declare coverUrl: string | null

  // NULL = publication en cours, le total de chapitres n'est pas encore connu.
  @column()
  declare chaptersTotal: number | null

  @column()
  declare artist: string | null

  @column()
  declare originCountry: OriginCountry | null

  // "AAAA", "AAAA-MM" ou "AAAA-MM-JJ" (validators/webtoon_details_rules.ts).
  @column()
  declare releaseStart: string | null

  @column()
  declare releaseEnd: string | null

  // Dernier chapitre connu par langue. La progression reste unique.
  @column()
  declare latestChapterFr: number | null

  @column()
  declare latestChapterEn: number | null

  // Dernier passage de webtoons:sync, detail interne.
  @column.dateTime({ serializeAs: null })
  declare syncedAt: DateTime | null

  // Etat de la serie chez l'editeur. Seul "finished" autorise le passage
  // automatique d'une entree de liste en "completed" (models/user_webtoon.ts).
  @column()
  declare publicationStatus: PublicationStatus

  // Jour de parution habituel : 0 = lundi ... 6 = dimanche. NULL = inconnu.
  @column()
  declare releaseDay: number | null

  @column()
  declare releaseFrequency: ReleaseFrequency | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  // Corbeille (roadmap etape 19) : NULL = actif, sinon date de mise en
  // corbeille. Purge definitive apres TRASH_RETENTION_DAYS
  // (services/trash.ts).
  @column.dateTime()
  declare deletedAt: DateTime | null

  // Compte qui a cree la fiche (roadmap etape 25), NULL pour les fiches
  // d'avant l'etape 25 ou si le compte est supprime. Provenance seulement :
  // la fiche reste partagee, aucune lecture n'est filtree par cette colonne
  // (regle 1 de CLAUDE.md). Jamais renvoyee par l'API : l'identifiant d'un
  // compte n'a pas a circuler vers les autres. Sert a la couverture du
  // createur (services/catalogue_permissions.ts).
  @column({ serializeAs: null })
  declare createdBy: string | null

  /*
  | Scopes de la corbeille, a utiliser PARTOUT ou des webtoons sont lus :
  | Webtoon.query().apply((scopes) => scopes.active()). Colonne qualifiee
  | (webtoons.deleted_at) : le scope reste correct dans une requete avec
  | jointure ou dans un whereHas. Les requetes SQL brutes (stats, anti-
  | doublon) repetent la meme condition "deleted_at IS NULL".
  */
  static active = scope((query) => {
    query.whereNull('webtoons.deleted_at')
  })

  static trashed = scope((query) => {
    query.whereNotNull('webtoons.deleted_at')
  })

  @beforeCreate()
  static assignUuid(webtoon: Webtoon) {
    webtoon.id = randomUUID()
    // Meme defaut que la base : l'instance creee le porte aussi (reponse JSON).
    webtoon.publicationStatus ??= 'ongoing'
    webtoon.descriptionFrBySite ??= false
  }

  @beforeSave()
  static normalize(webtoon: Webtoon) {
    // '' : fiche ajoutee par une version anterieure a l'etape 16 pendant un
    // retour arriere (defaut de la colonne) ; reparee a l'enregistrement.
    if (webtoon.$dirty.title !== undefined || webtoon.normalizedTitle === '') {
      webtoon.normalizedTitle = normalizeTitle(webtoon.title)
    }
    // Un resume saisi a la main n'est plus celui du site.
    if (webtoon.$isPersisted && webtoon.$dirty.descriptionFr !== undefined) {
      webtoon.descriptionFrBySite = false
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

  // Liens de lecture : a precharger seulement pour un compte connecte.
  @hasMany(() => WebtoonLink)
  declare links: HasMany<typeof WebtoonLink>
}
