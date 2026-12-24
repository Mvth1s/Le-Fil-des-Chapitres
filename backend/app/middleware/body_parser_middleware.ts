import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import BaseBodyParserMiddleware from '@adonisjs/core/bodyparser_middleware'
import bodyParserConfig from '#config/bodyparser'
import {
  COVER_MAX_INPUT_BYTES,
  removeRequestTmpFiles,
  uploadTmpPath,
} from '#services/cover_storage'

/*
| Bodyparser avec une limite par route (roadmap etapes 20 et 21).
|
| Le bodyparser d'AdonisJS n'a qu'une configuration globale (100 ko, voir
| config/bodyparser.ts), et il lit le corps avant les middlewares de route :
| impossible de relever la limite pour une seule route autrement. Ce
| middleware remplace celui du framework dans start/kernel.ts et choisit,
| selon le motif de la route, entre deux instances du parser officiel :
| - la configuration globale pour toutes les routes ;
| - la meme avec une limite JSON de 2 Mo pour l'import de donnees ;
| - la meme avec le multipart ACTIVE pour l'envoi d'une couverture, seule
|   route multipart de l'API (desactive partout ailleurs).
| Au-dela de la limite, le parser repond 413 (E_REQUEST_ENTITY_TOO_LARGE)
| sans garder le corps en memoire.
*/
export const IMPORT_BODY_LIMIT = '2mb'

const LARGE_BODY_ROUTES = new Set(['/api/user/import'])
const COVER_UPLOAD_ROUTE = '/api/webtoons/:id/cover'

// Corps multipart : le fichier (4 Mo, controle exact dans
// CoversController#store) plus une marge pour les en-tetes des parties.
// Au-dela, 413 pendant la lecture : le reste du flux n'est jamais ecrit.
export const COVER_UPLOAD_BODY_LIMIT = COVER_MAX_INPUT_BYTES + 64 * 1024

const defaultParser = new BaseBodyParserMiddleware(bodyParserConfig)
const largeParser = new BaseBodyParserMiddleware({
  ...bodyParserConfig,
  json: { ...bodyParserConfig.json, limit: IMPORT_BODY_LIMIT },
})

// Fichiers temporaires ecrits dans COVERS_DIR (.upload-<uuid>.tmp, voir
// uploadTmpPath) et tous supprimes apres la reponse (handle ci-dessous).
// Champs texte limites (aucun n'est attendu).
const coverParser = new BaseBodyParserMiddleware({
  ...bodyParserConfig,
  multipart: {
    ...bodyParserConfig.multipart,
    autoProcess: true,
    types: ['multipart/form-data'],
    limit: COVER_UPLOAD_BODY_LIMIT,
    tmpFileName: uploadTmpPath,
    fieldsLimit: '16kb',
    maxFields: 10,
  },
})

export default class BodyParserMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const pattern = ctx.route?.pattern
    if (pattern === COVER_UPLOAD_ROUTE && ctx.request.method() === 'POST') {
      // Englobe le parser ET le controleur : les fichiers temporaires de
      // toutes les parties sont supprimes dans tous les cas (succes, 404,
      // 422, 413 coupe en cours de flux, erreur inattendue). AdonisJS ne
      // les supprime pas lui-meme.
      try {
        return await coverParser.handle(ctx, next)
      } finally {
        await removeRequestTmpFiles(ctx.request)
      }
    }
    const parser = pattern && LARGE_BODY_ROUTES.has(pattern) ? largeParser : defaultParser
    return parser.handle(ctx, next)
  }
}
