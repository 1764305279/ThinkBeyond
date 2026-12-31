import { canonical, check, compatible, profile } from './cloud-protocol.mjs'
import { request, resolveRelease, sha256 } from './cloud-catalog.js'

const database = 'thinkbeyond-cloud-v1'
const objectCache = database + '-objects'
const decoder = new TextDecoder('utf-8', { fatal: true })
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
  await prune(cache, rows, rows.filter(row => row.urls.some(url => !present.has(url))))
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

function validateManifest(bytes, info) {
  const text = decoder.decode(bytes)
  const m = JSON.parse(text)
  check(text === canonical(m) && m.format === 'ThinkBeyond.Package' && m.formatVersion === 1 &&
    m.gameId === info.gameId && m.packageVersion === info.packageVersion &&
    m.meta.title === info.title && canonical(m.meta.author) === canonical(info.author), 'MANIFEST_MISMATCH')
  check(m.logic.kind === 'rules.v1' && compatible(m.requires, profile) &&
    canonical(m.requires) === canonical(info.requires), 'INCOMPATIBLE')
  check(m.policy.play === 'public' && canonical(m.policy) === canonical(info.policy), 'ACCESS_DENIED')
  const ids = new Set(), paths = new Set()
  let total = 0
  check(Array.isArray(m.files) && m.files.length <= 256, 'FILE_LIMIT')
  for (const f of m.files) {
    check(!ids.has(f.id) && !paths.has(f.path) && f.path.length <= 120 &&
      /^assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.webp$/.test(f.path) &&
      /^[a-f0-9]{64}$/.test(f.sha256) && f.mime === 'image/webp', 'INVALID_ASSET')
    check(info.rights.includes(f.rights) && f.rights === 'platform-demo-v1', 'RIGHTS_DENIED')
    total += f.bytes
    check(Number.isSafeInteger(f.bytes) && f.bytes > 0 && f.bytes <= 8 * MiB && total <= 32 * MiB, 'SIZE_LIMIT')
    ids.add(f.id)
    paths.add(f.path)
  }
  check(m.files.some(f => f.id === m.meta.cover && f.purpose === 'cover'), 'MISSING_ASSET')
  return m
}

function dimensions(bytes) {
  // Inspect the coded dimensions before asking the browser to allocate pixels.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const tag = i => String.fromCharCode(...bytes.subarray(i, i + 4))
  check(bytes.length >= 30 && tag(0) === 'RIFF' && tag(8) === 'WEBP' &&
    view.getUint32(4, true) === bytes.length - 8, 'INVALID_ASSET')
  if (tag(12) === 'VP8 ') return [view.getUint16(26, true) & 16383, view.getUint16(28, true) & 16383]
  if (tag(12) === 'VP8L') {
    const bits = view.getUint32(21, true)
    return [(bits & 16383) + 1, ((bits >>> 14) & 16383) + 1]
  }
  check(tag(12) === 'VP8X' && !(bytes[20] & 2), 'ASSET_UNSUPPORTED')
  const u24 = i => view.getUint16(i, true) + (bytes[i + 2] << 16)
  return [u24(24) + 1, u24(27) + 1]
}

async function decodeFiles(manifest, get) {
  let pixels = 0
  const assets = []
  let cover
  try {
    for (const f of manifest.files) {
      const data = get(f.sha256)
      const [width, height] = dimensions(data)
      pixels += width * height
      check(width && width <= 2048 && height && height <= 2048 && pixels * 4 <= 32 * MiB, 'DECODE_LIMIT')
      const image = await createImageBitmap(new Blob([data], { type: f.mime }))
      if (image.width !== width || image.height !== height) {
        image.close()
        check(false, 'INVALID_ASSET')
      }
      if (f.id === manifest.meta.cover) cover = image
      else image.close()
      assets.push({ id: f.id, type: f.mime, width, height, handle: assets.length + 1 })
    }
    return { assets, cover }
  } catch (error) {
    cover?.close()
    throw error
  }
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
        staged.delete(key)
        await cache.delete(key)
        await recover(cache)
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
