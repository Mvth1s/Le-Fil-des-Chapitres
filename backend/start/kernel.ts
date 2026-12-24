/*
|--------------------------------------------------------------------------
| HTTP kernel file
|--------------------------------------------------------------------------
|
| The HTTP kernel file is used to register the middleware with the server
| or the router.
|
*/

import router from '@adonisjs/core/services/router'
import server from '@adonisjs/core/services/server'

/**
 * The error handler is used to convert an exception
 * to an HTTP response.
 */
server.errorHandler(() => import('#exceptions/handler'))

/**
 * The server middleware stack runs middleware on all the HTTP
 * requests, even if there is no route registered for
 * the request URL.
 */
server.use([
  () => import('#middleware/container_bindings_middleware'),
  () => import('#middleware/force_json_response_middleware'),
  () => import('@adonisjs/cors/cors_middleware'),
])

/**
 * The router middleware stack runs middleware on all the HTTP
 * requests with a registered route.
 */
// Bodyparser du framework, enveloppe pour une limite JSON propre a l'import
// de donnees (roadmap etape 20, voir app/middleware/body_parser_middleware.ts).
router.use([
  () => import('#middleware/body_parser_middleware'),
  // Session par cookie puis initialisation de ctx.auth (roadmap etape 24).
  // Aucune route n'est protegee ici : voir le middleware nomme "auth".
  () => import('@adonisjs/session/session_middleware'),
  () => import('@adonisjs/auth/initialize_auth_middleware'),
])

/**
 * Named middleware collection must be explicitly assigned to
 * the routes or the routes group.
 */
export const middleware = router.named({
  apiKey: () => import('#middleware/api_key_middleware'),
  auth: () => import('#middleware/auth_middleware'),
  // Ecritures reservees du catalogue partage et corbeille (roadmap etape 25).
  admin: () => import('#middleware/admin_middleware'),
})
