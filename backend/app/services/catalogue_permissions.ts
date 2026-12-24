import { DateTime, Duration } from 'luxon'
import type User from '#models/user'
import type Webtoon from '#models/webtoon'
import ForbiddenException from '#exceptions/forbidden_exception'

/*
| Droits sur le catalogue partage (roadmap etape 25). Point de decision
| unique, sans dependance (@adonisjs/bouncer n'est pas installe) :
|
| - tout compte connecte lit le catalogue et cree des fiches
|   (POST /api/webtoons, import) ;
| - modifier une fiche (titres alternatifs compris, ils passent par le PUT),
|   la mettre en corbeille, la restaurer, retirer sa couverture et gerer la
|   corbeille : admin seulement. Ces routes portent le middleware nomme
|   "admin" (start/routes.ts, app/middleware/admin_middleware.ts) ;
| - envoyer une couverture : admin, OU createur de la fiche dans les
|   CREATOR_COVER_WINDOW qui suivent la creation (le formulaire de creation
|   fait POST /api/webtoons puis POST /api/webtoons/:id/cover). Seule regle
|   qui depend de la fiche : verifiee dans CoversController#store.
|
| Refus : 403 (ForbiddenException). Le catalogue est lisible par tous, un
| 403 ne revele donc rien qu'un GET ne montre deja.
*/

export const CREATOR_COVER_WINDOW = Duration.fromObject({ minutes: 15 })

export function canManageCatalogue(user: Pick<User, 'role'>) {
  return user.role === 'admin'
}

export function canUploadCover(
  user: Pick<User, 'id' | 'role'>,
  webtoon: Pick<Webtoon, 'createdBy' | 'createdAt'>,
  now: DateTime = DateTime.now()
) {
  if (canManageCatalogue(user)) return true
  return (
    webtoon.createdBy !== null &&
    webtoon.createdBy === user.id &&
    webtoon.createdAt > now.minus(CREATOR_COVER_WINDOW)
  )
}

export function assertCanUploadCover(
  user: Pick<User, 'id' | 'role'>,
  webtoon: Pick<Webtoon, 'createdBy' | 'createdAt'>
) {
  if (!canUploadCover(user, webtoon)) throw new ForbiddenException()
}
