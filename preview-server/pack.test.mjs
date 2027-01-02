import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pack, packages, root, sha256, verify } from './pack.mjs'

test('deterministic data-v1 archives from independent source match the A03 interop vector', () => {
  const records = pack()
  assert.deepEqual(records, pack())
  const [old, next] = records
  assert.equal(old.manifestHash, '7d35e7e73799aa1a8475712ae6b96ce9277459063051ad13c19462bbe5c015e7')
  assert.equal(old.archiveHash, '93e0d588fa1e91f316b2866d26228dec1892058642c8b8b95dbcd216013119be')
  assert.notEqual(next.manifestHash, old.manifestHash)
  const cover = readFileSync(join(root, 'content/a03-wood-lights/assets/cover.webp'))
  for (const { version, ...hashes } of records) {
    const path = join(packages, 'a03-' + version + '.tbpkg')
    assert.deepEqual(verify(path), hashes)
    assert.ok(readFileSync(path).includes(cover))
    assert.ok(readFileSync(path).includes(Buffer.from(sha256(cover))))
  }
})
