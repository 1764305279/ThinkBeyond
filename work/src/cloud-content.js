import { canonical, check, compatible, payload, profile } from './cloud-protocol.mjs'
import { trust } from './cloud-trust.js'

const MiB = 1024 * 1024
const decoder = new TextDecoder('utf-8', { fatal: true })
const encoder = new TextEncoder()
export const decode64 = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))

export async function sha256(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

export async function verifyProof(info, proof) {
  check(info.channel === 'web' && info.buildSetId === trust.engineHash, 'INCOMPATIBLE')
  check(proof && /^[a-f0-9]{64}$/.test(info.manifestHash), 'INVALID_PROOF')
  check(Object.hasOwn(trust.keys, proof.kid) && canonical(proof.payload) === canonical(payload(info)), 'INVALID_PROOF')
  const key = await crypto.subtle.importKey('raw', decode64(trust.keys[proof.kid]), 'Ed25519', false, ['verify'])
  check(await crypto.subtle.verify('Ed25519', key, decode64(proof.signature), encoder.encode(canonical(proof.payload))),
    'INVALID_PROOF')
}

// Only signed identity fields and public, digest-bound manifest data cross
// the offline boundary. A launch URL or an IDB flag is never an offline grant.
export async function offlineRelease(id, proof, bytes) {
  const signed = proof?.payload
  check(signed?.releaseId === id && /^r_[\w-]{1,100}$/.test(id), 'INVALID_PROOF')
  await verifyProof(signed, proof)
  check(bytes.length <= 65536 && await sha256(bytes) === signed.manifestHash, 'BAD_DIGEST')
  const { meta, policy, requires } = JSON.parse(decoder.decode(bytes))
  check(policy.export === 'offline' && policy.play === 'public', 'ACCESS_DENIED')
  const info = { ...signed, storageScope: 'public', title: meta.title, author: meta.author,
    policy, requires, rights: ['platform-demo-v1'] }
  const manifest = validateManifest(bytes, info)
  return { info, manifest, proof, offline: true }
}

export function validateManifest(bytes, info) {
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

export async function decodeFiles(manifest, get) {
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
