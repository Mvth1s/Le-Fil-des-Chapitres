import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import { READING_LANGUAGES, USER_WEBTOON_STATUSES } from '#models/user_webtoon'
import { PUBLICATION_STATUSES, RELEASE_FREQUENCIES } from '#models/webtoon'
import { WEBTOON_TITLE_LANGUAGES } from '#models/webtoon_title'
import { TAG_NAME_MAX_LENGTH, TAGS_PER_USER_LIMIT } from '#models/tag'
import { HTTP_URL, personalLinkSchema } from '#validators/url_options'
import { coverUrlSchema } from '#validators/cover_url_rule'
import { webtoonDetailsRules } from '#validators/webtoon_details_rules'
import { ratingSchema } from '#validators/rating_rule'
import { MAX_ALTERNATIVE_TITLES } from '#services/catalogue_enrich'

/*
| Format d'echange de l'import / export (roadmap etape 20), version 1.
| Description champ par champ : docs/FORMAT_EXPORT.md. Toute evolution
| incompatible passe par une nouvelle version (le champ version est exige).
|
| Validation stricte : types, longueurs, enums connus. Les regles qui
| dependent de la base (titre deja present, borne des chapitres, limite des
| tags) sont verifiees par le service d'import, entree par entree, pour
| produire un apercu detaille plutot qu'une seule 422.
*/
export const EXPORT_FORMAT_VERSION = 1

// Garde-fous memoire (backend a 256 Mo) : le corps est deja plafonne a 2 Mo
// par le bodyparser (app/middleware/body_parser_middleware.ts).
export const IMPORT_MAX_ENTRIES = 2000
export const IMPORT_MAX_HISTORY_PER_ENTRY = 5000
// Borne haute des compteurs de chapitres : evite un depassement de la
// colonne integer (500) sur une valeur absurde.
export const IMPORT_MAX_CHAPTERS = 1_000_000
// Description et commentaire, a la saisie comme a l'import.
export const IMPORT_MAX_TEXT = 10_000

const ISO_DAY = 'yyyy-MM-dd'

/*
| Dates dans le futur refusees : un fichier modifie a la main ne doit pas
| creer de lecture "demain" (statistiques d'activite, "nouveau chapitre
| probable"). Jours civils compares a aujourd'hui, heure de Paris (fuseau
| de l'utilisateur, comme les statistiques). Horodatages de l'historique :
| tolerance de quelques minutes pour l'ecart d'horloge entre machines.
*/
export const IMPORT_TIMEZONE = 'Europe/Paris'
export const FUTURE_TOLERANCE_MINUTES = 5

/** Jour civil strict YYYY-MM-DD (started_at, finished_at), pas apres aujourd'hui. */
const isoDay = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string') return
  const day = DateTime.fromFormat(value, ISO_DAY, { zone: IMPORT_TIMEZONE })
  if (!day.isValid) {
    field.report('The {{ field }} field must be a valid date (YYYY-MM-DD)', 'isoDay', field)
  } else if (day > DateTime.now().setZone(IMPORT_TIMEZONE).startOf('day')) {
    field.report('The {{ field }} field must not be in the future', 'notFuture', field)
  }
})

/**
 * Horodatage ISO 8601 complet avec fuseau (created_at de l'historique),
 * au plus FUTURE_TOLERANCE_MINUTES dans le futur.
 */
const isoDateTime = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string') return
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value)
  const date = DateTime.fromISO(value, { setZone: true })
  if (!hasZone || !date.isValid) {
    field.report(
      'The {{ field }} field must be an ISO 8601 date-time with a time zone',
      'isoDateTime',
      field
    )
  } else if (date > DateTime.now().plus({ minutes: FUTURE_TOLERANCE_MINUTES })) {
    field.report('The {{ field }} field must not be in the future', 'notFuture', field)
  }
})

const chaptersSchema = () => vine.number().withoutDecimals().min(0).max(IMPORT_MAX_CHAPTERS)

const webtoonSchema = vine.object({
  title: vine.string().trim().minLength(1).maxLength(255),
  author: vine.string().trim().minLength(1).maxLength(255),
  // Fichiers exportes avant la 0.9.0 : une seule description, sources comprises.
  description: vine.string().trim().maxLength(IMPORT_MAX_TEXT).nullable().optional(),
  // URL https externe, ou chemin d'une couverture envoyee
  // (/api/covers/<uuid>.webp, roadmap etape 21) tel qu'exporte. Le chemin
  // local est accepte pour qu'un export se reimporte, puis ignore par le
  // service d'import (l'image n'est pas dans l'export).
  coverUrl: coverUrlSchema().nullable().optional(),
  // Fichiers exportes avant la 0.4.0 : un seul lien, sans langue.
  link: vine.string().trim().maxLength(500).url(HTTP_URL).nullable().optional(),
  ...webtoonDetailsRules(IMPORT_MAX_CHAPTERS, { anySite: true }),
  chaptersTotal: vine
    .number()
    .withoutDecimals()
    .min(1)
    .max(IMPORT_MAX_CHAPTERS)
    .nullable()
    .optional(),
  // Genres par slug : un slug inconnu n'est pas une erreur (ignore et
  // signale par le service), mais sa forme est controlee.
  genres: vine
    .array(
      vine
        .string()
        .trim()
        .maxLength(100)
        .regex(/^[a-z0-9-]+$/)
    )
    .maxLength(50)
    .optional(),
  alternativeTitles: vine
    .array(
      vine.object({
        title: vine.string().trim().minLength(1).maxLength(255),
        language: vine.enum(WEBTOON_TITLE_LANGUAGES),
      })
    )
    .maxLength(MAX_ALTERNATIVE_TITLES)
    .optional(),
  publicationStatus: vine.enum(PUBLICATION_STATUSES).optional(),
  releaseDay: vine.number().withoutDecimals().range([0, 6]).nullable().optional(),
  releaseFrequency: vine.enum(RELEASE_FREQUENCIES).nullable().optional(),
})

const tagNameSchema = () => vine.string().trim().minLength(1).maxLength(TAG_NAME_MAX_LENGTH)

const entrySchema = vine.object({
  webtoon: webtoonSchema,
  status: vine.enum(USER_WEBTOON_STATUSES),
  chaptersRead: chaptersSchema(),
  readingLanguage: vine.enum(READING_LANGUAGES).optional(),
  rating: ratingSchema().nullable().optional(),
  comment: vine.string().trim().maxLength(IMPORT_MAX_TEXT).nullable().optional(),
  personalLink: personalLinkSchema().nullable().optional(),
  startedAt: vine.string().trim().use(isoDay()).nullable().optional(),
  finishedAt: vine.string().trim().use(isoDay()).nullable().optional(),
  tags: vine.array(tagNameSchema()).maxLength(TAGS_PER_USER_LIMIT).optional(),
  history: vine
    .array(
      vine.object({
        before: chaptersSchema(),
        after: chaptersSchema(),
        createdAt: vine.string().trim().use(isoDateTime()),
      })
    )
    .maxLength(IMPORT_MAX_HISTORY_PER_ENTRY)
    .optional(),
})

/**
 * Corps de POST /api/user/import. Les tags de premier niveau portent la
 * couleur : une couleur hors charte n'est pas une erreur (repli sur
 * "primary", decision de l'etape 20), d'ou une simple chaine courte.
 */
export const importDataValidator = vine.compile(
  vine.object({
    version: vine.literal(EXPORT_FORMAT_VERSION),
    exportedAt: vine.string().trim().maxLength(64).optional(),
    entries: vine.array(entrySchema).maxLength(IMPORT_MAX_ENTRIES),
    tags: vine
      .array(
        vine.object({
          name: tagNameSchema(),
          color: vine.string().trim().maxLength(20).nullable().optional(),
        })
      )
      // Plus large que la limite par utilisateur : le depassement est
      // signale par le service avec un message clair (tags deja existants
      // compris), pas par une 422 de validation.
      .maxLength(TAGS_PER_USER_LIMIT * 4)
      .optional(),
  })
)

/** Query de POST /api/user/import : preview (defaut) ou apply. */
export const importModeValidator = vine.compile(
  vine.object({
    mode: vine.enum(['preview', 'apply'] as const).optional(),
  })
)

/** Query de GET /api/user/export : json (defaut) ou csv. */
export const exportFormatValidator = vine.compile(
  vine.object({
    format: vine.enum(['json', 'csv'] as const).optional(),
  })
)
