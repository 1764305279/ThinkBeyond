import { check } from './cloud-protocol.mjs'
import { request, resolveRelease } from './cloud-catalog.js'
import { decodeFiles, offlineRelease, sha256, validateManifest } from './cloud-content.js'

const database = 'thinkbeyond-cloud-v1'
const objectCache = database + '-objects'
const urlFor = (scope, hash) => location.origin + '/__tb_cache__/' + scope + '/' + hash
const pinName = key => database + '-active-' + key.join('-')
const MiB = 1024 * 1024

function openDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(database, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('installs', { keyPath: ['releaseId', 'manifestHash'] })
      req.result.createObjectStore('progress')
    }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
}

async function transaction(name, mode, op) {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode)
      const result = op(tx.objectStore(name))
      tx.oncomplete = () => resolve(result?.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export function progress(info, result) {
  const key = [info.gameId, info.releaseId, info.manifestHash]
  return transaction('progress', result ? 'readwrite' : 'readonly',
    store => result ? store.put(result, key) : store.get(key))
}

const keyOf = row => [row.releaseId, row.manifestHash]
const installs = () => transaction('installs', 'readonly', store => store.getAll())

async function prune(cache, rows, invalid) {
  const live = new Set(rows.filter(row => !invalid.includes(row)).flatMap(row => row.urls))
  if (invalid.length) await transaction('installs', 'readwrite', store => {
    for (const row of invalid) store.delete(keyOf(row))
  })
  for (const entry of await cache.keys()) if (!live.has(entry.url)) await cache.delete(entry)
}

async function recover(cache) {
  const rows = await installs()
  const present = new Set((await cache.keys()).map(entry => entry.url))
  await prune(cache, rows, rows.filter(row => !Array.isArray(row.urls) || !row.urls.length ||
    row.urls.length !== row.sizes?.length || row.urls.some(url => !present.has(url))))
}

export function cleanup() {
  return navigator.locks.request(database, async () => recover(await caches.open(objectCache)))
}

async function makeRoom(cache, staged) {
  const estimate = await navigator.storage.estimate()
  const rows = (await installs()).sort((a, b) => a.used - b.used)
  const held = new Set((await navigator.locks.query()).held.map(lock => lock.name))
  const entries = new Map(rows.flatMap(row => row.urls.map((url, i) => [url, row.sizes[i]])))
  const total = sizes => [...sizes.values()].reduce((a, b) => a + b, 0)
  const budget = Math.min(128 * MiB, (estimate.quota ?? Infinity) - (estimate.usage ?? 0) + total(entries))
  const needed = new Map([...staged].map(([url, bytes]) => [url, bytes.length]))
  const evict = []
  for (;;) {
    const kept = rows.filter(r => !evict.includes(r))
    const retained = kept.flatMap(r => r.urls.map((url, i) => [url, r.sizes[i]]))
    if (total(new Map([...retained, ...needed])) <= budget) break
    const victim = kept.find(r => !held.has(pinName(keyOf(r))))
    if (!victim) throw Object.assign(new Error('STORAGE_FULL'), { code: 'STORAGE_FULL', required: total(needed) })
    evict.push(victim)
  }
  if (evict.length) await prune(cache, rows, evict)
}

export async function resolveCached(id, signal) {
  return navigator.locks.request(database, { signal }, async () => {
    const cache = await caches.open(objectCache)
    await recover(cache)
    const rows = (await installs()).filter(row => row.releaseId === id)
    check(rows.length === 1 && rows[0].proof, 'OFFLINE_NOT_INSTALLED')
    const { manifestHash, proof } = rows[0]
    const key = urlFor('public', manifestHash)
    check(rows[0].urls.includes(key) && proof.payload?.manifestHash === manifestHash, 'INVALID_PROOF')
    const response = await cache.match(key)
    check(response, 'OFFLINE_NOT_INSTALLED')
    const bytes = new Uint8Array(await response.arrayBuffer())
    try { return await offlineRelease(id, proof, bytes) }
    catch (error) {
      if (error.code === 'BAD_DIGEST') {
        await cache.delete(key)
        await recover(cache)
      }
      throw error
    }
  })
}

// Keep r205 installs and their progress readable, but revoke offline access
// after a definitive online policy refusal.
export async function forgetProof(id) {
  return navigator.locks.request(database, async () => {
    const rows = (await installs()).filter(row => row.releaseId === id && row.proof)
    if (rows.length) await transaction('installs', 'readwrite', store => {
      for (const row of rows) {
        delete row.proof
        store.put(row)
      }
    })
  })
}

// A Web Lock coalesces installs across tabs. Waiters re-read verified objects
// after the leader commits. A cancelled leader never publishes a partial index.
export function install(resolved, signal, verifying) {
  return navigator.locks.request(database, { signal }, async () => {
    const { info } = resolved
    const { releaseId, manifestHash, storageScope } = info
    const cache = await caches.open(objectCache)
    await recover(cache)
    const staged = new Map()
    const url = hash => urlFor(storageScope, hash)
    let grant = resolved.grant, renewed = false
    async function download(hash, limit) {
      check(!resolved.offline, 'OFFLINE_NOT_INSTALLED')
      for (;;) {
        try {
          const path = hash === manifestHash ? grant.manifestUrl : grant.objects[hash]
          check(typeof path === 'string' && path.startsWith('/objects/' + releaseId + '/' + hash + '?'), 'INVALID_OBJECT')
          check(grant.expiresAt > Date.now(), 'URL_EXPIRED')
          return await request(path, signal, limit)
        } catch (error) {
          if (renewed || error.code !== 'URL_EXPIRED') throw error
          renewed = true
          const fresh = await resolveRelease(releaseId, signal)
          check(fresh.info.manifestHash === manifestHash, 'MANIFEST_MISMATCH')
          grant = fresh.grant
        }
      }
    }
    async function obtain(hash, size) {
      const key = url(hash)
      const limit = size ?? 65536
      for (let attempt = 0; attempt < 2; attempt++) {
        signal.throwIfAborted()
        const cached = !attempt && await cache.match(key)
        let bytes
        try {
          bytes = staged.get(key) || (cached ? new Uint8Array(await cached.arrayBuffer()) : await download(hash, limit))
          if (bytes.length <= limit && (size === undefined || bytes.length === size) && await sha256(bytes) === hash) {
            staged.set(key, bytes)
            return bytes
          }
        } catch (error) {
          if (error.code !== 'SIZE_LIMIT') throw error
        }
        signal.throwIfAborted()
        staged.delete(key)
        await cache.delete(key)
        await recover(cache)
        check(!resolved.offline, 'BAD_DIGEST')
      }
      check(false, 'BAD_DIGEST')
    }
    const manifestBytes = await obtain(manifestHash)
    const manifest = validateManifest(manifestBytes, info)
    for (const file of manifest.files) await obtain(file.sha256, file.bytes)
    verifying()
    const decoded = await decodeFiles(manifest, hash => staged.get(url(hash)))
    try {
      signal.throwIfAborted()
      await makeRoom(cache, staged)
      for (const [key, data] of staged) {
        signal.throwIfAborted()
        if (!await cache.match(key)) await cache.put(key, new Response(data))
      }
      signal.throwIfAborted()
      const row = { releaseId, manifestHash, urls: [...staged.keys()],
        sizes: [...staged.values()].map(v => v.length), used: Date.now() }
      if (manifest.policy.export === 'offline') row.proof = resolved.offline ? resolved.proof : grant.proof
      await transaction('installs', 'readwrite', store => store.put(row))
      // Keep live installs outside LRU eviction until the session releases them.
      navigator.locks.request(pinName(keyOf(row)), { mode: 'shared', signal }, () =>
        new Promise(resolve => signal.aborted ? resolve() : signal.addEventListener('abort', resolve, { once: true }))
      ).catch(() => {})
      return { manifest, manifestBytes, ...decoded }
    } catch (error) {
      decoded.cover.close()
      await recover(cache)
      throw error
    }
  })
}
