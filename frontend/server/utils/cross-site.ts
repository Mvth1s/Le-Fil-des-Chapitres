/**
 * Ecriture envoyee par une page d'un autre site (#121) : formulaire piege,
 * par exemple. Sec-Fetch-Site est pose par le navigateur, une page ne peut
 * pas le falsifier. Absent (vieux navigateur, curl) : on laisse passer, le
 * cookie SameSite=Lax ne part de toute facon pas avec ces requetes.
 * vercel.app est un suffixe public : un autre projet y est "cross-site".
 */
export function isCrossSiteWrite(method: string, secFetchSite: string | undefined): boolean {
  return !['GET', 'HEAD', 'OPTIONS'].includes(method) && secFetchSite === 'cross-site'
}
