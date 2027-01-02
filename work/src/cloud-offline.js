// Source adapter for the public file. No origin, database, lock or network.
import { check } from './cloud-protocol.mjs'
import { trust } from './cloud-trust.js'
import { decode64, decodeFiles, offlineRelease, sha256 } from './cloud-content.js'

const embedded = JSON.parse(document.getElementById('package').textContent)
export const embeddedId = embedded.releaseId ?? ''
export const catalog = async () => ({ items: [] })
export const prepareShell = () => {}
export const progress = async () => undefined

export async function resolveGame(id, signal) {
  signal.throwIfAborted()
  const manifestBytes = decode64(embedded.manifest)
  return { ...await offlineRelease(id, embedded.proof, manifestBytes), manifestBytes }
}

export async function install({ manifest, manifestBytes }, signal, verifying) {
  const staged = new Map()
  for (const file of manifest.files) {
    signal.throwIfAborted()
    const data = decode64(embedded.assets[file.sha256])
    check(data.length === file.bytes && await sha256(data) === file.sha256, 'BAD_DIGEST')
    staged.set(file.sha256, data)
  }
  verifying()
  return { manifest, manifestBytes, ...await decodeFiles(manifest, hash => staged.get(hash)) }
}

export async function loadCore(signal) {
  const bytes = decode64(embedded.engine)
  check(await sha256(bytes) === trust.engineHash, 'UNTRUSTED_CORE')
  signal.throwIfAborted()
  return WebAssembly.compile(bytes)
}
