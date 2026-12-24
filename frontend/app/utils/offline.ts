/*
 * Ecritures hors ligne (roadmap etape 23). L'application ne met aucune
 * ecriture en file d'attente : une progression faite sans reseau est refusee
 * avec un message clair, jamais affichee comme reussie.
 */
export const OFFLINE_WRITE_MESSAGE = "Pas de connexion : la progression n'a pas été enregistrée."

// navigator.onLine === false est fiable (aucune interface reseau) ; true ne
// garantit rien (Wi-Fi sans Internet), d'ou le second test sur l'erreur.
export function isOffline(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine
}

/*
 * Echec reseau d'un $fetch : la requete n'a obtenu aucune reponse HTTP.
 * fetch() leve alors une TypeError ; ofetch l'enveloppe dans une FetchError
 * sans `response` dont `cause` est cette TypeError. Une reponse d'erreur du
 * proxy (502, 504) n'est pas un echec reseau : elle a un statut.
 */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true
  const { response, statusCode, cause } = (error ?? {}) as {
    response?: unknown
    statusCode?: number
    cause?: unknown
  }
  return response === undefined && statusCode === undefined && cause instanceof TypeError
}
