import { createHash, createPublicKey, verify as verifySignature } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { canonical, check, payload } from '../work/src/cloud-protocol.mjs'
import { player, snapshot } from './build.mjs'
import { buildArchive, root, sha256, storage, verify } from './pack.mjs'
import { approvedManifest } from './store.mjs'

// Link only the frozen, trusted modules. Package bytes are inert JSON, never
// executable source. Keep the online catalog, publisher and storage out.
function singleFile(assets, entry) {
  const read = name => assets.get(name).toString().replaceAll('\r\n', '\n')
  const names = ['cloud-protocol.mjs', 'cloud-trust.js', 'cloud-content.js', 'cloud-route.mjs',
    'cloud-offline.js', 'cloud-loader.js', 'cloud-player.js']
  const source = names.map(name => read(name)
    .replace(/^import .* from '\.\/cloud-[\w.-]+'\n/gm, '')
    .replace(/^export /gm, '')).join('\n')
  check(!/<\/script/i.test(source), 'INVALID_PLAYER')
  const hash = createHash('sha256').update(source).digest('base64')
  const policy = "default-src 'none'; script-src 'sha256-" + hash +
    "' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src blob:; base-uri 'none'; form-action 'none'"
  const data = JSON.stringify(entry).replaceAll('<', '\\u003c')
  return read('cloud.html')
    .replaceAll('href="/"', 'href="#play"')
    .replaceAll('云端试玩', '离线游玩')
    .replace('<link rel="stylesheet" href="/cloud.css">', () =>
      `<meta http-equiv="Content-Security-Policy" content="${policy}">\n  <style>${read('cloud.css')}</style>`)
    .replace('<script type="module" src="/cloud-player.js"></script>', () =>
      `<script type="application/json" id="package">${data}</script>\n  <script type="module">${source}</script>`)
}

export function exportRelease(id, { dir = storage, playerDir = player, out = join(root, 'dist/exports') } = {}) {
  check(/^r_[\w-]{1,100}$/.test(id), 'INVALID_RELEASE')
  // Read a single atomically published snapshot. Never load the quarantine ZIP.
  const record = JSON.parse(readFileSync(join(dir, 'index.json'))).releases[id]
  check(record?.info?.releaseId === id && record.info.status === 'approved', 'RELEASE_UNAVAILABLE')
  const { info } = record
  const { packageVersion, manifestHash } = info
  check(approvedManifest(packageVersion) === manifestHash && info.policy?.export === 'offline' &&
    info.policy.play === 'public' && info.storageScope === 'public' &&
    info.visibility === 'public' && info.channel === 'web', 'ACCESS_DENIED')
  const key = createPublicKey(readFileSync(join(dir, 'release.key')))
  const publicKey = key.export({ format: 'jwk' }).x
  const kid = 'preview-' + sha256(publicKey).slice(0, 16)
  const { assets, engineHash } = snapshot(playerDir, { kid, publicKey })
  check(info.buildSetId === engineHash, 'INCOMPATIBLE')
  const signed = payload(info)
  const signature = Buffer.from(record.proof.signature, 'base64url')
  check(record.proof.kid === kid && canonical(record.proof.payload) === canonical(signed) &&
    verifySignature(null, Buffer.from(canonical(signed)), key, signature), 'INVALID_PROOF')
  const proof = { payload: signed, kid, signature: signature.toString('base64url') }
  function object(hash) {
    check(/^[a-f0-9]{64}$/.test(hash), 'INVALID_HASH')
    const bytes = readFileSync(join(dir, 'objects/public', hash))
    check(sha256(bytes) === hash, 'BAD_DIGEST')
    return bytes
  }
  const bytes = object(manifestHash)
  const m = JSON.parse(bytes)
  check(m.policy.play === 'public' && m.policy.export === 'offline' &&
    m.gameId === info.gameId && m.packageVersion === packageVersion, 'ACCESS_DENIED')
  const entry = { releaseId: id, proof, manifest: bytes.toString('base64'), assets: {},
    engine: assets.get('engine.wasm').toString('base64') }
  mkdirSync(out, { recursive: true })
  const temp = mkdtempSync(join(out, '.export-'))
  const stem = 'a03-' + packageVersion
  const archive = stem + '.tbpkg', companion = stem + '.proof.json', page = stem + '.html'
  try {
    const source = join(temp, 'manifest.json')
    writeFileSync(source, bytes)
    for (const file of m.files) {
      check(file.rights === 'platform-demo-v1' && info.rights.includes(file.rights), 'RIGHTS_DENIED')
      check(/^assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.webp$/.test(file.path), 'INVALID_ASSET')
      const data = object(file.sha256)
      check(data.length === file.bytes, 'BAD_DIGEST')
      const path = join(temp, file.path)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, data)
      entry.assets[file.sha256] = data.toString('base64')
    }
    const zip = join(temp, archive)
    buildArchive(source, zip)
    const result = verify(zip)
    check(result.manifestHash === manifestHash, 'MANIFEST_MISMATCH')
    const html = singleFile(assets, entry)
    writeFileSync(join(temp, companion), canonical(proof) + '\n')
    writeFileSync(join(temp, page), html)
    for (const name of [archive, companion, page]) renameSync(join(temp, name), join(out, name))
    return { archive, companion, page, ...result, engineHash, htmlHash: sha256(html) }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  try { console.log(exportRelease(process.argv[2])) }
  catch (error) {
    console.error('导出失败', error.code || 'EXPORT_FAILED')
    process.exitCode = 1
  }
}
