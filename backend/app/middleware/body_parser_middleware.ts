import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import BaseBodyParserMiddleware from '@adonisjs/core/bodyparser_middleware'
import bodyParserConfig from '#config/bodyparser'

/*
| Bodyparser avec une limite JSON par route (roadmap etape 20).
|
| Le bodyparser d'AdonisJS n'a qu'une configuration globale (100 ko, voir
| config/bodyparser.ts), et il lit le corps avant les middlewares de route :
| impossible de relever la limite pour une seule route autrement. Ce
| middleware remplace celui du framework dans start/kernel.ts et choisit,
| selon le motif de la route, entre deux instances du parser officiel :
| - la configuration globale pour toutes les routes ;
| - la meme avec une limite JSON de 2 Mo pour l'import de donnees.
| Au-dela de la limite, le parser repond 413 (E_REQUEST_ENTITY_TOO_LARGE)
| sans garder le corps en memoire.
*/
export const IMPORT_BODY_LIMIT = '2mb'

const LARGE_BODY_ROUTES = new Set(['/api/user/import'])

const defaultParser = new BaseBodyParserMiddleware(bodyParserConfig)
const largeParser = new BaseBodyParserMiddleware({
  ...bodyParserConfig,
  json: { ...bodyParserConfig.json, limit: IMPORT_BODY_LIMIT },
})

export default class BodyParserMiddleware {
  handle(ctx: HttpContext, next: NextFn) {
    const parser =
      ctx.route && LARGE_BODY_ROUTES.has(ctx.route.pattern) ? largeParser : defaultParser
    return parser.handle(ctx, next)
  }
}
