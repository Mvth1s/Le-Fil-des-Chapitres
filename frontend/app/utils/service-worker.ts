/*
 * Enregistrement du service worker (roadmap etape 23), isole du plugin pour
 * etre teste sans navigateur. Le fichier enregistre est public/sw.js, servi
 * tel quel a la racine : sa portee par defaut est donc "/" (toute l'app).
 */
export const SERVICE_WORKER_URL = '/sw.js'

export type RegisterResult = 'registered' | 'unsupported' | 'skipped' | 'failed'

interface RegisterOptions {
  // false en dev : un service worker garderait en cache des modules Vite
  // servis a la volee et casserait le HMR.
  enabled: boolean
  container: Pick<ServiceWorkerContainer, 'register'> | undefined
  onError?: (error: unknown) => void
}

export async function registerServiceWorker({
  enabled,
  container,
  onError,
}: RegisterOptions): Promise<RegisterResult> {
  if (!enabled) return 'skipped'
  if (!container) return 'unsupported'
  try {
    // updateViaCache 'none' : la verification de mise a jour de sw.js ignore
    // le cache HTTP. scope explicite pour la lisibilite (valeur par defaut).
    await container.register(SERVICE_WORKER_URL, { scope: '/', updateViaCache: 'none' })
    return 'registered'
  } catch (error) {
    // Sans service worker, l'app fonctionne normalement (en ligne) : un
    // echec n'est que journalise, jamais montre a l'utilisateur.
    onError?.(error)
    return 'failed'
  }
}
