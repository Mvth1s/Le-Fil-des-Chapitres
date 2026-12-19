/*
|--------------------------------------------------------------------------
| Fichiers temporaires des couvertures au demarrage (roadmap etape 21)
|--------------------------------------------------------------------------
|
| Supprime les .*.tmp de COVERS_DIR vieux de plus d'une heure (envoi ou
| ecriture interrompus par un arret du process). Meme principe que
| start/trash_purge.ts : environnement "web" seulement, promesse non
| attendue, echec seulement journalise.
*/

import logger from '@adonisjs/core/services/logger'
import { removeStaleCoverTmpFiles } from '#services/cover_storage'

removeStaleCoverTmpFiles()
  .then((count) => {
    if (count > 0) logger.info({ count }, 'stale cover temporary files removed at startup')
  })
  .catch((error) => {
    logger.error({ err: error }, 'cover temporary files cleanup at startup failed')
  })
