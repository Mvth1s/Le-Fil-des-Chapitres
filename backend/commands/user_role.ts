import { BaseCommand, args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import { isUserRole, USER_ROLES, type UserRole } from '#services/user_roles'

type RoleChange =
  | { status: 'unknown-user' }
  | { status: 'unchanged'; username: string }
  | { status: 'last-admin'; username: string }
  | { status: 'changed'; username: string }

/**
 * node ace user:role <pseudo> <admin|user>
 *
 * Change le role d'un compte (roadmap etape 25). Reserve a l'administrateur
 * de l'instance (acces SSH en production) : aucun endpoint de l'API ne
 * change un role.
 *
 * - pseudo sans casse (meme regle que l'index users_lower_username_unique) ;
 * - role deja en place : rien n'est ecrit, la commande reussit ;
 * - le dernier admin ne peut pas etre retrograde : l'instance garderait
 *   un catalogue que plus personne ne peut corriger. Les comptes admin sont
 *   verrouilles (FOR UPDATE) pendant la verification : deux retrogradations
 *   simultanees ne peuvent pas laisser l'instance sans admin.
 * Code de sortie 1 en cas d'echec (compte inconnu, role invalide, dernier
 * admin).
 */
export default class UserRoleCommand extends BaseCommand {
  static commandName = 'user:role'
  static description = 'Set the role of an account (admin or user)'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Username of the account' })
  declare username: string

  @args.string({ description: `New role: ${USER_ROLES.join(' or ')}` })
  declare role: string

  async run() {
    if (!isUserRole(this.role)) {
      this.logger.error(`Unknown role "${this.role}": expected ${USER_ROLES.join(' or ')}`)
      this.exitCode = 1
      return
    }

    const result = await changeRole(this.username, this.role)
    switch (result.status) {
      case 'unknown-user':
        this.logger.error('No account matches this username')
        this.exitCode = 1
        return
      case 'last-admin':
        this.logger.error(`${result.username} is the last admin: promote another account first`)
        this.exitCode = 1
        return
      case 'unchanged':
        this.logger.info(`${result.username} already has the role ${this.role}`)
        return
      case 'changed':
        this.logger.success(`${result.username} now has the role ${this.role}`)
    }
  }
}

async function changeRole(username: string, role: UserRole): Promise<RoleChange> {
  return db.transaction(async (trx) => {
    // Verrou sur tous les admins (ordre stable) avant de relire le compte vise.
    const admins = await User.query({ client: trx })
      .where('role', 'admin')
      .orderBy('id')
      .forUpdate()
    const user = await User.query({ client: trx })
      .whereRaw('lower(username) = ?', [username.toLowerCase()])
      .forUpdate()
      .first()
    if (!user) return { status: 'unknown-user' }
    if (user.role === role) return { status: 'unchanged', username: user.username }
    if (user.role === 'admin' && admins.length <= 1) {
      return { status: 'last-admin', username: user.username }
    }
    user.role = role
    await user.useTransaction(trx).save()
    return { status: 'changed', username: user.username }
  })
}
