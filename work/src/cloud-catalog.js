import { canonical, check, compatible, payload, profile } from './cloud-protocol.mjs'
import { trust } from './cloud-trust.js'

const decoder = new TextDecoder('utf-8', { fatal: true })
const encoder = new TextEncoder()
const decode64 = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))

export async function sha256(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

async function bounded(response, limit) {
  check(!(Number(response.headers.get('content-length')) > limit), 'SIZE_LIMIT')
  const reader = response.body.getReader()
  const chunks = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      check(size <= limit, 'SIZE_LIMIT')
      chunks.push(value)
    }
  } finally { await reader.cancel().catch(() => {}) }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop)
      resolve()
    }, ms)
    signal.addEventListener('abort', stop, { once: true })
    if (signal.aborted) stop()
  })
}

export async function request(url, signal, limit, body) {
  const target = new URL(url, location.origin)
  check(target.origin === location.origin && target.protocol === 'https:', 'INVALID_ORIGIN')
  const options = body ? { method: 'POST', body: JSON.stringify(body), headers: {
    'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID()
  } } : {}
  for (let attempt = 0; ; attempt++) {
    let wait = (150 + Math.random() * 100) * 2 ** attempt
    try {
      const response = await fetch(target, { ...options, credentials: 'omit', cache: 'no-store', redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) })
      if (response.ok) return await bounded(response, limit)
      if (response.status === 429) {
        const retry = response.headers.get('Retry-After')
        if (retry !== null) wait = Math.max(0, Number(retry) * 1000 || Date.parse(retry) - Date.now() || wait)
      }
      let code
      try { code = JSON.parse(decoder.decode(await bounded(response, 8192))).code } catch {}
      throw Object.assign(new Error('HTTP'), { code: code || 'HTTP_' + response.status,
        retry: response.status === 429 || response.status >= 500 })
    } catch (error) {
      signal.throwIfAborted()
      if (attempt >= 2 || !(error.retry || error instanceof TypeError || error.name === 'TimeoutError')) throw error
      await delay(wait, signal)
    }
  }
}

async function api(path, signal, body) {
  return JSON.parse(decoder.decode(await request('/api/v1' + path, signal, 65536, body)))
}

export const catalog = signal => api('/catalog?channel=web', signal)

export async function resolveRelease(id, signal) {
  check(/^r_[a-zA-Z0-9_-]{1,100}$/.test(id), 'INVALID_RELEASE')
  const path = '/releases/' + id
  const info = await api(path, signal)
  check(info.releaseId === id && info.status === 'approved' && info.channel === 'web' &&
    info.visibility === 'public' && info.storageScope === 'public' && info.actions.includes('launch'), 'ACCESS_DENIED')
  check(compatible(info.requires, profile) && info.buildSetId === trust.engineHash, 'INCOMPATIBLE')
  check(/^[0-9a-f]{64}$/.test(info.manifestHash), 'INVALID_HASH')
  const grant = await api(path + '/launches', signal, { ...profile, clientBuild: trust.engineHash })
  const { proof, buildSet } = grant
  check(buildSet.id === info.buildSetId && buildSet.builds.includes(trust.engineHash), 'INCOMPATIBLE')
  check(Object.hasOwn(trust.keys, proof.kid) && canonical(proof.payload) === canonical(payload(info)), 'INVALID_PROOF')
  const key = await crypto.subtle.importKey('raw', decode64(trust.keys[proof.kid]), 'Ed25519', false, ['verify'])
  check(await crypto.subtle.verify('Ed25519', key, decode64(proof.signature), encoder.encode(canonical(proof.payload))),
    'INVALID_PROOF')
  return { info, grant }
}

let compiled
export async function loadCore(signal) {
  if (compiled) return compiled
  const bytes = await request('/engine.wasm', signal, 16 * 1024 * 1024)
  check(await sha256(bytes) === trust.engineHash, 'UNTRUSTED_CORE')
  compiled = await WebAssembly.compile(bytes)
  return compiled
}
