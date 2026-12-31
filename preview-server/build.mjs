import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, X509Certificate } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root, sha256, storage } from './pack.mjs'

export const player = join(root, 'dist/preview')
const files = ['cloud.html', 'cloud.css', 'cloud-player.js', 'cloud-catalog.js', 'cloud-protocol.mjs',
  'cloud-loader.js', 'cloud-cache.js', 'cloud-worker.js', 'cloud-content.js', 'cloud-source.js', 'cloud-shell.js',
  'cloud-route.mjs', 'cloud-offline.js']
const served = [...files, 'cloud-trust.js', 'engine.wasm']

export function provision(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const secret = (name, make) => {
    const path = join(dir, name)
    if (!existsSync(path)) writeFileSync(path, make(), { flag: 'wx', mode: 0o600 })
    return readFileSync(path)
  }
  const key = createPrivateKey(secret('release.key', () =>
    generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' })))
  const publicKey = createPublicKey(key).export({ format: 'jwk' }).x
  const kid = 'preview-' + sha256(publicKey).slice(0, 16)
  const publisher = secret('publisher.key', () => randomBytes(32).toString('hex')).toString()
  const cert = join(dir, 'tls.pem')
  const tlsKey = join(dir, 'tls.key')
  if (!existsSync(cert) || !existsSync(tlsKey) || Date.parse(new X509Certificate(readFileSync(cert)).validTo) < Date.now() + 60000) {
    const options = { windowsHide: true, stdio: 'ignore' }
    try {
      execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30',
        '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1',
        '-keyout', tlsKey, '-out', cert], options)
    } catch {
      execFileSync('pwsh', ['-NoProfile', '-NonInteractive', '-File',
        join(root, 'preview-server/certificate.ps1'), '-Directory', dir], options)
    }
  }
  return { key, publisher, kid, publicKey, tls: { key: readFileSync(tlsKey), cert: readFileSync(cert) } }
}

function fingerprint(assets) {
  return sha256(JSON.stringify(served.map(name => [name, sha256(assets.get(name))])))
}

function trust(keys, engineHash) {
  return Buffer.from('export const trust = ' + JSON.stringify({
    keys: { [keys.kid]: keys.publicKey }, engineHash
  }) + '\n')
}

export function build(dir = player, keys = provision(storage)) {
  mkdirSync(dir, { recursive: true })
  const assets = new Map(files.map(name => [name, readFileSync(join(root, 'work/src', name))]))
  const wasm = readFileSync(join(root, 'target/wasm32-unknown-unknown/release/weft_wasm.wasm'))
  assets.set('engine.wasm', wasm)
  assets.set('cloud-trust.js', trust(keys, sha256(wasm)))
  const worker = assets.get('cloud-worker.js').toString().replace("import { check } from './cloud-protocol.mjs'",
    () => assets.get('cloud-protocol.mjs').toString().replace(/^export /gm, ''))
  const loader = assets.get('cloud-loader.js').toString()
  assets.set('cloud-loader.js', Buffer.from(loader.replace('/*__WORKER__*/', () => JSON.stringify(worker))))
  const shell = Object.fromEntries([...assets].filter(([name]) =>
    !['cloud-shell.js', 'cloud-worker.js', 'cloud-offline.js'].includes(name))
    .map(([name, bytes]) => ['/' + name, sha256(bytes)]))
  const map = JSON.stringify(shell)
  assets.set('cloud-shell.js', Buffer.from(`const shell = ${map}, shellHash = '${sha256(map)}'\n` + assets.get('cloud-shell.js')))
  for (const [name, bytes] of assets) writeFileSync(join(dir, name), bytes)
  const hash = fingerprint(assets)
  writeFileSync(join(dir, 'platform.sha256'), hash + '\n')
  return hash
}

// Serve only this snapshot. Publishing may never rebuild or edit it.
export function snapshot(dir, keys) {
  const assets = new Map(served.map(name => [name, readFileSync(join(dir, name))]))
  const hash = fingerprint(assets)
  const engineHash = sha256(assets.get('engine.wasm'))
  if (readFileSync(join(dir, 'platform.sha256'), 'utf8').trim() !== hash ||
      !assets.get('cloud-trust.js').equals(trust(keys, engineHash))) throw new Error('REBUILD_PREVIEW')
  return { assets, hash, engineHash }
}

if (import.meta.main) console.log('platformHash', build())
