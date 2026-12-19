import { describe, expect, it, vi } from 'vitest'
import { registerServiceWorker, SERVICE_WORKER_URL } from '~/utils/service-worker'

function container(register = vi.fn().mockResolvedValue({})) {
  return { register }
}

describe('registerServiceWorker', () => {
  it('enregistre /sw.js sur toute l app en production', async () => {
    const sw = container()
    expect(await registerServiceWorker({ enabled: true, container: sw })).toBe('registered')
    expect(sw.register).toHaveBeenCalledWith(SERVICE_WORKER_URL, {
      scope: '/',
      updateViaCache: 'none',
    })
    expect(SERVICE_WORKER_URL).toBe('/sw.js')
  })

  it('ne fait rien en dev', async () => {
    const sw = container()
    expect(await registerServiceWorker({ enabled: false, container: sw })).toBe('skipped')
    expect(sw.register).not.toHaveBeenCalled()
  })

  it('navigateur sans service worker : rien a faire', async () => {
    expect(await registerServiceWorker({ enabled: true, container: undefined })).toBe(
      'unsupported'
    )
  })

  it('echec d enregistrement : signale a onError, sans lever', async () => {
    const failure = new Error('SecurityError')
    const onError = vi.fn()
    const sw = container(vi.fn().mockRejectedValue(failure))
    expect(await registerServiceWorker({ enabled: true, container: sw, onError })).toBe('failed')
    expect(onError).toHaveBeenCalledWith(failure)
  })
})
