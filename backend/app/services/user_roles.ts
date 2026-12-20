import type { QueryClientContract } from '@adonisjs/lucid/types/database'

/*
| Roles des comptes (roadmap etape 25).
|
| - user : lit le catalogue partage, y ajoute des webtoons, gere sa propre
|   liste, ses tags, son historique et ses donnees ;
| - admin : en plus, modifie et supprime les fiches du catalogue (titres
|   alternatifs et couvertures compris) et gere la corbeille.
|
| Liste dupliquee dans la contrainte CHECK de la migration
| 1798400000000_add_role_to_users_table (une migration ne doit pas changer
| si ce fichier evolue plus tard).
*/
export const USER_ROLES = ['user', 'admin'] as const
export type UserRole = (typeof USER_ROLES)[number]

export function isUserRole(value: string): value is UserRole {
  return (USER_ROLES as readonly string[]).includes(value)
}

/**
 * Donne le role admin au compte le plus ancien, SEULEMENT si aucun compte
 * n'est deja admin. Appelee par la migration qui ajoute la colonne role.
 *
 * Sure en production :
 * - une seule ligne modifiee au plus (sous-requete LIMIT 1, departage par id
 *   si deux comptes ont la meme date de creation) ;
 * - aucun autre compte n'est touche, quel que soit leur nombre ;
 * - idempotente : rejouee, elle ne fait rien des qu'un admin existe ;
 * - table vide (CI, nouvelle installation) : ne fait rien, c'est alors le
 *   seeder qui cree le compte proprietaire directement en admin.
 *
 * Renvoie le nombre de lignes modifiees (0 ou 1).
 */
export async function promoteOldestUserToAdmin(client: QueryClientContract): Promise<number> {
  const result = await client.rawQuery(
    `UPDATE users SET role = 'admin'
      WHERE id = (SELECT id FROM users ORDER BY created_at ASC, id ASC LIMIT 1)
        AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')`
  )
  return Number((result as { rowCount?: number }).rowCount ?? 0)
}
