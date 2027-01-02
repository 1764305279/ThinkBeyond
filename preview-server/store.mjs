import { createHmac, randomUUID, sign, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { canonical, compatible, payload, profile } from '../work/src/cloud-protocol.mjs'
import { sha256, verify } from './pack.mjs'

const JSZip = createRequire(import.meta.url)('jszip')
const game = { gameId: 'g_wood_lights', projectId: 'p_wood_lights', revision: 1 }
const title = '林间微光'
// Human review pins the full content, not an uploader-controlled name or ID.
// Order also determines which approved version wins if an upload arrives late.
const approved = new Map([
  ['1.0.0', '7d35e7e73799aa1a8475712ae6b96ce9277459063051ad13c19462bbe5c015e7'],
  ['1.0.1', '3445cbda27ed5bd2674e558b2ca9158856539625cc40e48d0dde00d0619d1ccd']
])
export const approvedManifest = version => approved.get(version)
const day = 86400000
const scope = 'public'
export const maxArchive = 33 * 1024 * 1024
const hashPattern = /^[a-f0-9]{64}$/

export function requireThat(ok, status, code, field) {
  if (!ok) throw Object.assign(new Error(code), { status, code, field })
}

export function equal(a, b) {
  const left = Buffer.from(a), right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

function atomic(file, bytes) {
  const draft = file + '.tmp'
  writeFileSync(draft, bytes, { mode: 0o600 })
  renameSync(draft, file)
}

export function createStore(dir, keys, engineHash, now) {
  const index = join(dir, 'index.json')
  const objects = join(dir, 'objects', scope)
  const quarantine = join(dir, 'uploads')
  for (const path of [objects, quarantine]) mkdirSync(path, { recursive: true, mode: 0o700 })
  const state = existsSync(index) ? JSON.parse(readFileSync(index)) :
    { requests: {}, releases: {}, uploads: {}, current: null, epoch: 1 }
  const uploadPath = id => join(quarantine, id + '.tbpkg')
  const mac = path => createHmac('sha256', keys.publisher).update(path).digest('base64url')
  const address = (path, expiresAt) => path + '?until=' + expiresAt + '&sig=' + mac(path + ':' + expiresAt)
  const checkUrl = url => {
    const until = url.searchParams.get('until')
    requireThat(equal(url.searchParams.get('sig') || '', mac(url.pathname + ':' + until)), 403, 'ACCESS_DENIED')
    requireThat(Number(until) > now(), 403, 'URL_EXPIRED')
  }

  // One process owns this directory. Serialize mutations, including validation,
  // and publish metadata and the idempotency result in one atomic replacement.
  let tail = Promise.resolve()
  const transaction = fn => {
    const result = tail.then(async () => {
      const draft = structuredClone(state)
      for (const [key, record] of Object.entries(draft.requests)) {
        if (record.created + 7 * day < now()) delete draft.requests[key]
      }
      for (const [id, item] of Object.entries(draft.uploads)) {
        if (item.created + day < now()) delete draft.uploads[id]
      }
      const response = await fn(draft)
      atomic(index, JSON.stringify(draft))
      Object.assign(state, draft)
      return response
    })
    tail = result.catch(() => {})
    return result
  }
  function clean() {
    for (const name of readdirSync(quarantine)) {
      const id = name.split('.')[0]
      const item = state.uploads[id]
      if (/^u_[a-f0-9-]+\.tbpkg$/.test(name) && (!item || item.created + day < now())) {
        unlinkSync(uploadPath(id))
      }
    }
  }
  clean()
  const release = id => {
    const item = state.releases[id]
    requireThat(item?.info, 404, 'RELEASE_NOT_FOUND')
    requireThat(item.info.status === 'approved', 410, 'RELEASE_UNAVAILABLE')
    return item
  }

  function reserve(db, body) {
    requireThat(body.title === title && Object.keys(body).length === 1, 403, 'NOT_ALLOWLISTED')
    db.game = game
    return game
  }

  function upload(db, body) {
    const { bytes, archiveHash } = body
    requireThat(Number.isSafeInteger(bytes) && bytes > 0, 422, 'INVALID_SIZE', 'bytes')
    requireThat(bytes <= maxArchive, 413, 'ARCHIVE_LIMIT', 'bytes')
    requireThat(hashPattern.test(archiveHash), 422, 'INVALID_HASH', 'archiveHash')
    const uploadId = 'u_' + randomUUID()
    const expiresAt = now() + 300000
    db.uploads[uploadId] = { created: now(), bytes, archiveHash, expiresAt, status: 'reserved' }
    return { uploadId, expiresAt, putUrl: address('/uploads/' + uploadId, expiresAt) }
  }

  async function publish(db, body) {
    const { projectId, revision, uploadId, manifestHash, packageVersion, testedHash } = body
    requireThat(projectId === game.projectId && revision === game.revision, 412, 'REVISION_CONFLICT', 'revision')
    const item = db.uploads[uploadId]
    requireThat(item?.status === 'uploaded', 422, 'INVALID_UPLOAD', 'uploadId')
    const path = uploadPath(uploadId)
    let checked
    try { checked = verify(path) } catch { requireThat(false, 422, 'INVALID_PACKAGE', 'uploadId') }
    requireThat(checked.archiveHash === item.archiveHash && checked.manifestHash === manifestHash,
      422, 'BAD_DIGEST', 'manifestHash')
    const zip = await JSZip.loadAsync(readFileSync(path))
    const bytes = await zip.file('manifest.json').async('nodebuffer')
    const m = JSON.parse(bytes)
    requireThat(sha256(bytes) === manifestHash && m.packageVersion === packageVersion,
      422, 'MANIFEST_MISMATCH', 'packageVersion')
    requireThat(m.gameId === game.gameId && m.meta.title === title && !body.grantId, 403, 'NOT_ALLOWLISTED')
    const prior = Object.values(db.releases).find(r => r.info.packageVersion === packageVersion)
    requireThat(!prior || prior.info.manifestHash === manifestHash, 409, 'VERSION_CONFLICT')
    requireThat(approved.get(packageVersion) === manifestHash, 403, 'NOT_ALLOWLISTED')
    requireThat(testedHash === manifestHash, 422, 'TESTED_HASH_MISMATCH', 'testedHash')
    requireThat(compatible(m.requires, profile), 422, 'INCOMPATIBLE')
    if (prior) return { releaseId: prior.info.releaseId, status: prior.info.status }

    const hashes = [manifestHash]
    for (const file of m.files) {
      const data = await zip.file(file.path).async('nodebuffer')
      requireThat(data.length === file.bytes && sha256(data) === file.sha256, 422, 'BAD_DIGEST')
      atomic(join(objects, file.sha256), data)
      hashes.push(file.sha256)
    }
    atomic(join(objects, manifestHash), bytes)
    const releaseId = 'r_' + randomUUID()
    const info = { releaseId, gameId: game.gameId, packageVersion, manifestHash,
      status: 'approved', channel: 'web', buildSetId: engineHash, storageScope: scope,
      title, author: m.meta.author, requires: m.requires, policy: m.policy, visibility: m.policy.play,
      actions: ['launch'], rights: [...new Set(m.files.map(f => f.rights))] }
    const signed = payload(info)
    const proof = { payload: signed, kid: keys.kid,
      signature: sign(null, Buffer.from(canonical(signed)), keys.key).toString('base64url') }
    const card = { gameId: m.gameId, releaseId, title, author: info.author, genre: m.meta.tags[0],
      tags: m.meta.tags, cover: m.files.find(f => f.id === m.meta.cover).sha256,
      canRemix: false, downloadBytes: checked.bytes, compatibility: m.requires }
    db.releases[releaseId] = { info, card, proof, hashes, approvedAt: now() }
    const rank = id => [...approved.keys()].indexOf(db.releases[id].info.packageVersion)
    if (!db.current || rank(releaseId) > rank(db.current)) db.current = releaseId
    item.status = 'published'
    return { releaseId, status: 'approved' }
  }

  function launch(id, body, expiresAt) {
    const { info, proof, hashes } = release(id)
    requireThat(compatible(info.requires, body) && body.clientBuild === engineHash &&
      info.channel === body.channel && info.buildSetId === engineHash, 409, 'INCOMPATIBLE')
    const read = hash => address('/objects/' + id + '/' + hash, expiresAt)
    return { proof, manifestUrl: read(info.manifestHash), expiresAt, policyEpoch: state.epoch,
      buildSet: { id: info.buildSetId, builds: [engineHash] },
      objects: Object.fromEntries(hashes.slice(1).map(hash => [hash, read(hash)])) }
  }

  return {
    clean,
    catalog(query) {
      const limit = Number(query.get('limit') ?? 20)
      requireThat(query.get('channel') === 'web' && Number.isInteger(limit) && limit > 0 &&
        limit <= 50 && !query.has('cursor'), 400, 'INVALID_FILTER')
      const item = state.releases[state.current]
      const show = item?.info.status === 'approved' && item.info.visibility === 'public' &&
        (!query.has('tag') || item.card.tags.includes(query.get('tag')))
      return { items: show ? [item.card] : [], nextCursor: null, asOf: now() }
    },
    detail: id => release(id).info,
    put(url, id, bytes) {
      checkUrl(url)
      return transaction(db => {
        checkUrl(url)
        const item = db.uploads[id]
        requireThat(item?.status === 'reserved', 409, 'UPLOAD_USED')
        requireThat(item.bytes === bytes.length && item.archiveHash === sha256(bytes), 422, 'BAD_DIGEST')
        atomic(uploadPath(id), bytes)
        item.status = 'uploaded'
      })
    },
    read(url, id, hash) {
      checkUrl(url)
      const { info, hashes } = release(id)
      requireThat(hashes.includes(hash), 403, 'ACCESS_DENIED')
      const path = join(objects, hash)
      requireThat(existsSync(path), 404, 'MISSING_OBJECT')
      return { bytes: readFileSync(path), type: hash === info.manifestHash ? 'application/json' : 'image/webp' }
    },
    post(path, key, body) {
      requireThat(typeof key === 'string' && /^[\x21-\x7e]{1,128}$/.test(key), 400, 'IDEMPOTENCY_REQUIRED')
      const start = /^\/releases\/(r_[\w-]+)\/launches$/.exec(path)
      const identity = sha256(JSON.stringify([start ? 'player' : 'publisher', path, key]))
      const digest = sha256(canonical(body))
      return transaction(async db => {
        const previous = db.requests[identity]
        requireThat(!previous || previous.digest === digest, 409, 'IDEMPOTENCY_CONFLICT')
        const created = previous?.created ?? now()
        if (start) {
          // Never replay a grant without checking the current online policy.
          const result = launch(start[1], body, created + 300000)
          db.requests[identity] = { created, digest }
          return result
        }
        if (previous) return previous.result
        let result
        if (path === '/games') result = reserve(db, body)
        else {
          requireThat(db.game && path.startsWith('/games/' + game.gameId + '/'), 403, 'NOT_ALLOWLISTED')
          result = path.endsWith('/uploads') ? upload(db, body) : await publish(db, body)
        }
        db.requests[identity] = { created, digest, result }
        return result
      })
    }
  }
}
