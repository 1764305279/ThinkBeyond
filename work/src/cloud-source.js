import { catalog as list, resolveRelease } from './cloud-catalog.js'
import { cleanup, forgetProof, resolveCached } from './cloud-cache.js'

export { loadCore } from './cloud-catalog.js'
export { install, progress } from './cloud-cache.js'
export const embeddedId = null

export async function catalog(signal) {
  await cleanup()
  return list(signal)
}

export function prepareShell() {
  if ('serviceWorker' in navigator && navigator.onLine) {
    navigator.serviceWorker.register('/cloud-shell.js').catch(() => {})
  }
}

export async function resolveGame(id, signal) {
  if (!navigator.onLine) return resolveCached(id, signal)
  try {
    return await resolveRelease(id, signal)
  } catch (error) {
    // Never treat a server error or an authorization refusal as offline mode.
    if (['ACCESS_DENIED', 'RELEASE_UNAVAILABLE', 'RELEASE_NOT_FOUND', 'INCOMPATIBLE'].includes(error.code)) {
      await forgetProof(id)
    }
    throw error
  }
}
