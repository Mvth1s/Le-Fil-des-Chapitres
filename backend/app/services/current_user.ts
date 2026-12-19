import User from '#models/user'

/**
 * Phase 1 : un seul utilisateur en base, aucune authentification (voir
 * CLAUDE.md section 5 et 12). Ce point de resolution unique permet aux
 * controllers de ne jamais dependre directement de la table "users" :
 * remplacer cette fonction par une resolution basee sur la session/JWT
 * suffira a activer le multi-utilisateurs en Phase 3.
 * Tri explicite : sans ORDER BY, PostgreSQL ne garantit pas quelle ligne
 * vient en premier si un autre utilisateur existe (tests d'isolation des
 * tags, etape 18).
 */
export async function getCurrentUser() {
  return User.query().orderBy('createdAt', 'asc').orderBy('id', 'asc').firstOrFail()
}
