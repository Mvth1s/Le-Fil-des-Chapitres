import { defineConfig } from '@adonisjs/core/bodyparser'

const bodyParserConfig = defineConfig({
  /**
   * The bodyparser middleware will parse the request body
   * for the following HTTP methods.
   */
  allowedMethods: ['POST', 'PUT', 'PATCH', 'DELETE'],

  /**
   * Config for the "application/x-www-form-urlencoded"
   * content-type parser
   */
  form: {
    convertEmptyStringsToNull: true,
    limit: '100kb',
    types: ['application/x-www-form-urlencoded'],
  },

  /**
   * Config for the JSON parser
   */
  json: {
    convertEmptyStringsToNull: true,
    // A webtoon with its description stays far below this limit.
    limit: '100kb',
    types: [
      'application/json',
      'application/json-patch+json',
      'application/vnd.api+json',
      'application/csp-report',
    ],
  },

  /**
   * Multipart disabled here: an empty "types" list means no request is
   * treated as multipart, so nothing is written to the tmp folder. The
   * only upload route (POST /api/webtoons/:id/cover, roadmap step 21) gets
   * its own parser with multipart enabled and a 5 MB limit, see
   * app/middleware/body_parser_middleware.ts.
   */
  multipart: {
    autoProcess: false,
    convertEmptyStringsToNull: true,
    processManually: [],
    limit: '100kb',
    types: [],
  },
})

export default bodyParserConfig
