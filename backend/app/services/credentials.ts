import hash from '@adonisjs/core/services/hash'
import User from '#models/user'

/**
 * Recherche d'un compte par e-mail ou par pseudo, sans tenir compte de la
 * casse (index lower(...) de la migration 1798300000000). Un pseudo ne
 * contient jamais "@" (validator register) : la presence d'un "@" suffit a
 * savoir quelle colonne interroger.
 */
export function findUserByIdentifier(identifier: string) {
  const value = identifier.trim().toLowerCase()
  const column = value.includes('@') ? 'email' : 'username'
  return User.query().whereRaw(`lower(${column}) = ?`, [value]).first()
}

/*
| Hash factice, calcule une fois avec le hasher configure (scrypt,
| config/hash.ts) : quand le compte n'existe pas, on verifie quand meme le
| mot de passe contre ce hash. La reponse prend alors le meme temps que pour
| un compte existant avec un mauvais mot de passe, et la duree ne revele
| pas si l'identifiant existe.
*/
let dummyHash: Promise<string> | undefined
function getDummyHash() {
  // En cas d'echec du hachage, la promesse rejetee n'est pas gardee : le
  // prochain appel retente au lieu d'echouer pour toujours.
  dummyHash ??= hash.make('lfdc-dummy-password-for-constant-time').catch((error: unknown) => {
    dummyHash = undefined
    throw error
  })
  return dummyHash
}

/**
 * Verifie un couple identifiant / mot de passe. Renvoie l'utilisateur, ou
 * null dans tous les cas d'echec (compte inconnu ou mauvais mot de passe) :
 * l'appelant ne peut pas les distinguer, le message d'erreur reste unique.
 */
export async function verifyCredentials(identifier: string, password: string) {
  const user = await findUserByIdentifier(identifier)
  if (!user) {
    await hash.verify(await getDummyHash(), password)
    return null
  }
  return (await hash.verify(user.password, password)) ? user : null
}
