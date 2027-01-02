// The build prepends a fixed map of player paths and SHA-256 digests. Neither
// the catalog nor game objects, grants or arbitrary navigations belong here.
const prefix = 'thinkbeyond-preview-shell-'
const cacheName = prefix + shellHash

async function checked(response, path) {
  if (!response?.ok) throw new Error('MISSING_SHELL')
  const hash = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())
  const hex = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
  if (hex !== shell[path]) throw new Error('INVALID_SHELL')
  return response
}

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName)
  await Promise.all(Object.keys(shell).map(async path => {
    const response = await fetch(path, { cache: 'no-store', credentials: 'omit', redirect: 'error' })
    await cache.put(path, await checked(response, path))
  }))
})()))

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name)
  }
  await self.clients.claim()
})()))

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  const path = url.pathname
  const fixed = /^\/play\/r_[\w-]+$/.test(path) ||
    (path === '/' && (url.searchParams.has('release') || url.searchParams.has('releaseId')))
  const key = fixed ? '/cloud.html' : path
  if (!fixed && url.searchParams.has('game')) return
  if (!Object.hasOwn(shell, key)) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    try { return await checked(await cache.match(key), key) }
    catch { return fetch(request) }
  })())
})
