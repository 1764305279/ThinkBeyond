import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../', import.meta.url))
export const storage = join(root, 'preview-storage')
export const packages = join(root, 'dist/packages')
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
export const tbpack = join(root, 'target/debug', process.platform === 'win32' ? 'tbpack.exe' : 'tbpack')
export const mediaType = 'application/vnd.thinkbeyond.package+zip'

function run(...args) {
  return execFileSync(tbpack, args, { encoding: 'utf8', windowsHide: true, stdio: 'pipe' })
}

export function buildArchive(manifest, out) {
  run('build', '--manifest', manifest, '--out', out)
}

export function verify(path) {
  const result = run('verify', path, '--offline')
  const [, manifestHash] = /^OK manifestHash=([a-f0-9]{64}) files=verified/m.exec(result)
  const bytes = readFileSync(path)
  return { manifestHash, archiveHash: sha256(bytes), bytes: bytes.length }
}

// The update is another independently signed package. Never modify the source
// of an already published version, the fixture or the frozen player.
export function pack() {
  const source = join(root, 'content/a03-wood-lights')
  mkdirSync(packages, { recursive: true })
  const temp = mkdtempSync(join(packages, '.build-'))
  try {
    cpSync(source, temp, { recursive: true })
    const path = join(temp, 'manifest.json')
    const manifest = JSON.parse(readFileSync(path))
    const build = dir => {
      const version = manifest.packageVersion
      const out = join(temp, randomUUID() + '.tbpkg')
      buildArchive(join(dir, 'manifest.json'), out)
      const result = { version, ...verify(out) }
      renameSync(out, join(packages, 'a03-' + version + '.tbpkg'))
      return result
    }
    const first = build(source)
    manifest.packageVersion = '1.0.1'
    manifest.params.values.target = 8
    writeFileSync(path, JSON.stringify(manifest))
    const records = [first, build(temp)]
    writeFileSync(join(packages, 'hashes.json'), JSON.stringify(records, null, 2) + '\n')
    return records
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

if (import.meta.main) console.table(pack())
