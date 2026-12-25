/**
 * Initiales du rond de profil : premiere lettre des deux premiers morceaux
 * d'un pseudo separe par ".", "_" ou "-" ("lou.martin" : LM), sinon ses deux
 * premiers caracteres ("Mvth1s" : MV).
 */
export function initials(username: string): string {
  const [first = '', second] = username.split(/[._-]+/).filter(Boolean)
  return (second ? first.charAt(0) + second.charAt(0) : first.slice(0, 2)).toUpperCase()
}
