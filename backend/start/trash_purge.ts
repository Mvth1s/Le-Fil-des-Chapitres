/*
|--------------------------------------------------------------------------
| Purge de la corbeille au demarrage (roadmap etape 19)
|--------------------------------------------------------------------------
|
| Preload limite a l'environnement "web" (adonisrc.ts) : ni les commandes
| ace (migrations) ni les tests ne la declenchent. La promesse n'est pas
| attendue : la purge ne retarde pas le demarrage du serveur HTTP, et un
| echec (base indisponible au reveil) est seulement journalise. La purge
| est de toute facon rejouee a chaque GET /api/trash.
*/

import logger from '@adonisjs/core/services/logger'
import { purgeExpiredTrash } from '#services/trash'

purgeExpiredTrash()
  .then((count) => {
    if (count > 0) logger.info({ count }, 'trash purge at startup: expired webtoons deleted')
  })
  .catch((error) => {
    logger.error({ err: error }, 'trash purge at startup failed')
  })
