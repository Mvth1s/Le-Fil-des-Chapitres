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
const CatalogueController = () => import('#controllers/catalogue_controller')
const GenresController = () => import('#controllers/genres_controller')
const UserListController = () => import('#controllers/user_list_controller')
const StatsController = () => import('#controllers/stats_controller')
const TagsController = () => import('#controllers/tags_controller')
const TrashController = () => import('#controllers/trash_controller')
const UserDataController = () => import('#controllers/user_data_controller')
const CoversController = () => import('#controllers/covers_controller')
const CatalogueLookupController = () => import('#controllers/catalogue_lookup_controller')
const ReadingSitesController = () => import('#controllers/reading_sites_controller')
const AccountController = () => import('#controllers/account_controller')
const CatalogueIssuesController = () => import('#controllers/catalogue_issues_controller')
const ChapterReportsController = () => import('#controllers/chapter_reports_controller')
const SignupRequestsController = () => import('#controllers/signup_requests_controller')
const AuthController = () => import('#controllers/auth_controller')

// A non-UUID :id matches no route (404) instead of reaching PostgreSQL (500).
// Strict hex regex: router.matchers.uuid() uses [0-9a-zA-F], which lets 'zzzzzzzz-...' through.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
| Authentification (roadmap etape 24), accessible sans session : connexion,
| inscription (invitation, ou demande a valider), reinitialisation du mot de
| passe par lien. X-Api-Key reste exige en production, comme partout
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
| Lecture publique du catalogue : fiches, couvertures et genres. Les liens de
| lecture ne sont renvoyes qu'avec une session (WebtoonsController).
*/
router
  .group(() => {
    router.get('/catalogue', [CatalogueController, 'index'])
    router.get('/catalogue/preview', [CatalogueController, 'preview'])
    router.get('/webtoons/:id', [WebtoonsController, 'show'])
    router.get('/webtoons/:id/similar', [WebtoonsController, 'similar'])
    router.get('/genres', [GenresController, 'index'])
    // Nom contraint a <uuid>.webp : tout autre nom (traversee comprise) ne
    // correspond a aucune route (404) et n'atteint jamais le disque.
    router
      .get('/covers/:file', [CoversController, 'show'])
      .where('file', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/)
  })
  .prefix('/api')
  .use(middleware.apiKey())
  .where('id', UUID)

/*
| Tout le reste de /api exige une session (middleware "auth", 401 JSON
| sans session). Ordre : la cle du proxy d'abord, puis la session.
*/
router
  .group(() => {
    router.post('/auth/logout', [AuthController, 'logout'])
    router.get('/auth/me', [AuthController, 'me'])

    router.get('/webtoons/check-duplicate', [WebtoonsController, 'checkDuplicate'])
    // Droits sur le catalogue partage (roadmap etape 25,
    // services/catalogue_permissions.ts) : tout compte connecte cree une
    // fiche ; modifier (titres alternatifs compris), mettre en corbeille,
    // restaurer et retirer une couverture sont reserves a l'admin
    // (middleware "admin", 403 JSON, pose apres "auth").
    router.post('/webtoons', [WebtoonsController, 'store'])
    // Recherche a l'ajout : preremplit le formulaire depuis MangaUpdates et
    // MangaDex (services/catalogue_lookup.ts).
    router.get('/catalogue-lookup', [CatalogueLookupController, 'index'])
    router
      .get('/catalogue-lookup/:sourceId', [CatalogueLookupController, 'show'])
      .where('sourceId', /^[0-9a-z]{1,12}$/)
    // Sites des liens personnels du compte : changement de domaine d'un coup.
    router.get('/reading-sites', [ReadingSitesController, 'index'])
    router.put('/reading-sites', [ReadingSitesController, 'update'])

    router.put('/webtoons/:id', [WebtoonsController, 'update']).use(middleware.admin())
    router.delete('/webtoons/:id', [WebtoonsController, 'destroy']).use(middleware.admin())
    router.post('/webtoons/:id/restore', [WebtoonsController, 'restore']).use(middleware.admin())

    // Couvertures envoyees (roadmap etape 21). L'envoi est la seule route
    // multipart, 4 Mo au plus (app/middleware/body_parser_middleware.ts).
    // Envoi : admin, ou createur de la fiche dans les 15 minutes qui suivent
    // sa creation (verifie par le controller, la regle depend de la fiche).
    router.post('/webtoons/:id/cover', [CoversController, 'store'])
    router.delete('/webtoons/:id/cover', [CoversController, 'destroy']).use(middleware.admin())

    // Corbeille (roadmap etape 19), reservee a l'admin (etape 25).
    router.get('/trash', [TrashController, 'index']).use(middleware.admin())
    router.delete('/trash/:id', [TrashController, 'destroy']).use(middleware.admin())

    // Fiches a completer, page /a-verifier.
    router.get('/catalogue-issues', [CatalogueIssuesController, 'index']).use(middleware.admin())

    // Chapitres lus au-dela des chapitres connus, page /a-verifier.
    router.get('/chapter-reports', [ChapterReportsController, 'index']).use(middleware.admin())
    router
      .post('/chapter-reports/approve', [ChapterReportsController, 'approve'])
      .use(middleware.admin())
    router
      .post('/chapter-reports/dismiss', [ChapterReportsController, 'dismiss'])
      .use(middleware.admin())

    // Demandes d'inscription, reservees a l'admin.
    router.get('/signup-requests', [SignupRequestsController, 'index']).use(middleware.admin())
    router
      .post('/signup-requests/:id/approve', [SignupRequestsController, 'approve'])
      .use(middleware.admin())
    router
      .delete('/signup-requests/:id', [SignupRequestsController, 'destroy'])
      .use(middleware.admin())

    // Compte connecte (roadmap etape 26).
    router.put('/user/password', [AccountController, 'updatePassword'])
    router.delete('/user/sessions', [AccountController, 'closeOtherSessions'])
    router.delete('/user/account', [AccountController, 'destroy'])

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
  .where('id', UUID)
