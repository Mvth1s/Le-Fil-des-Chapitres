/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import router from '@adonisjs/core/services/router'
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import { middleware } from '#start/kernel'
const WebtoonsController = () => import('#controllers/webtoons_controller')
const GenresController = () => import('#controllers/genres_controller')
const UserListController = () => import('#controllers/user_list_controller')
const StatsController = () => import('#controllers/stats_controller')
const TagsController = () => import('#controllers/tags_controller')
const TrashController = () => import('#controllers/trash_controller')
const UserDataController = () => import('#controllers/user_data_controller')
const CoversController = () => import('#controllers/covers_controller')
const AuthController = () => import('#controllers/auth_controller')

/*
| Public health check (UptimeRobot, alwaysdata), outside /api so it needs
| no X-Api-Key. Reports only up/down: no version, no error detail.
| Checks the connection AND SELECT access to the genres table (an empty
| table is fine), not just that the database answers.
*/
router.get('/health', async ({ response }) => {
  try {
    await db.rawQuery('SELECT 1 FROM genres LIMIT 1')
    return { status: 'ok' }
  } catch (error) {
    logger.error({ err: error }, 'health check: database or schema unavailable')
    return response.serviceUnavailable({ status: 'error' })
  }
})

/*
| Authentification (roadmap etape 24). Seules routes /api accessibles sans
| session : connexion, inscription sur invitation, reinitialisation du mot
| de passe par lien. X-Api-Key reste exige en production, comme partout
| sous /api.
*/
router
  .group(() => {
    router.post('/auth/register', [AuthController, 'register'])
    router.post('/auth/login', [AuthController, 'login'])
    router.post('/auth/reset-password', [AuthController, 'resetPassword'])
  })
  .prefix('/api')
  .use(middleware.apiKey())

/*
| Tout le reste de /api exige une session (middleware "auth", 401 JSON
| sans session), catalogue et couvertures compris. Ordre : la cle du proxy
| d'abord, puis la session.
*/
router
  .group(() => {
    router.post('/auth/logout', [AuthController, 'logout'])
    router.get('/auth/me', [AuthController, 'me'])

    router.get('/webtoons', [WebtoonsController, 'index'])
    // Avant /webtoons/:id par lisibilite (:id n'accepte de toute facon que des UUID).
    router.get('/webtoons/check-duplicate', [WebtoonsController, 'checkDuplicate'])
    router.get('/webtoons/:id', [WebtoonsController, 'show'])
    router.post('/webtoons', [WebtoonsController, 'store'])
    router.put('/webtoons/:id', [WebtoonsController, 'update'])
    router.delete('/webtoons/:id', [WebtoonsController, 'destroy'])
    router.post('/webtoons/:id/restore', [WebtoonsController, 'restore'])

    // Couvertures envoyees (roadmap etape 21). L'envoi est la seule route
    // multipart, 4 Mo au plus (app/middleware/body_parser_middleware.ts).
    router.post('/webtoons/:id/cover', [CoversController, 'store'])
    router.delete('/webtoons/:id/cover', [CoversController, 'destroy'])
    // Nom contraint a <uuid>.webp : tout autre nom (traversee comprise) ne
    // correspond a aucune route (404) et n'atteint jamais le disque.
    router
      .get('/covers/:file', [CoversController, 'show'])
      .where('file', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/)

    // Corbeille (roadmap etape 19).
    router.get('/trash', [TrashController, 'index'])
    router.delete('/trash/:id', [TrashController, 'destroy'])

    router.get('/genres', [GenresController, 'index'])

    router.get('/user/list', [UserListController, 'index'])
    router.post('/user/list', [UserListController, 'store'])
    router.get('/user/list/to-read-this-week', [UserListController, 'toReadThisWeek'])
    router.put('/user/list/:id', [UserListController, 'update'])
    router.patch('/user/list/:id/progress', [UserListController, 'updateProgress'])
    router.get('/user/list/:id/history', [UserListController, 'history'])
    router.delete('/user/list/:id', [UserListController, 'destroy'])

    router.get('/user/tags', [TagsController, 'index'])
    router.post('/user/tags', [TagsController, 'store'])
    router.put('/user/tags/:id', [TagsController, 'update'])
    router.delete('/user/tags/:id', [TagsController, 'destroy'])

    // Import / export (roadmap etape 20). Le corps de l'import peut aller
    // jusqu'a 2 Mo (app/middleware/body_parser_middleware.ts).
    router.get('/user/export', [UserDataController, 'export'])
    router.post('/user/import', [UserDataController, 'import'])

    router.get('/stats', [StatsController, 'index'])
    router.get('/stats/activity', [StatsController, 'activity'])
  })
  .prefix('/api')
  .use([middleware.apiKey(), middleware.auth()])
  // A non-UUID :id matches no route (404) instead of reaching PostgreSQL (500).
  // Strict hex regex: router.matchers.uuid() uses [0-9a-zA-F], which lets 'zzzzzzzz-...' through.
  .where('id', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
