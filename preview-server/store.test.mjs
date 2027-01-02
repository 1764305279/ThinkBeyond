import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPublicKey, verify as verifySignature, randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { canonical, profile } from '../work/src/cloud-protocol.mjs'
import { packages, root, sha256 } from './pack.mjs'
import { provision } from './build.mjs'
import { createStore } from './store.mjs'

test('quarantine, pinned review, tamper rejection, signature and durable idempotency', async t => {
  mkdirSync(join(root, 'dist'), { recursive: true })
  const dir = mkdtempSync(join(root, 'dist/store-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const keys = provision(dir)
  let time = Date.now()
  const open = () => createStore(dir, keys, 'build', () => time)
  const store = open()
  const reserve = '/games'
  const title = { title: '林间微光' }
  await assert.rejects(store.post(reserve, 'x', { title: '别的游戏' }), { code: 'NOT_ALLOWLISTED' })
  const { gameId, projectId, revision } = await store.post(reserve, 'reserve', title)
  const path = reserve + '/' + gameId
  const bytes = readFileSync(join(packages, 'a03-1.0.0.tbpkg'))
  const [{ manifestHash }] = JSON.parse(readFileSync(join(packages, 'hashes.json')))
  async function upload(data) {
    const result = await store.post(path + '/uploads', randomUUID(), { bytes: data.length, archiveHash: sha256(data) })
    const url = new URL(result.putUrl, 'https://localhost')
    const put = () => store.put(url, result.uploadId, data)
    await put()
    await assert.rejects(put(), { code: 'UPLOAD_USED' })
    return result.uploadId
  }
  const release = { projectId, revision, packageVersion: '1.0.0', manifestHash, testedHash: manifestHash }
  const create = body => store.post(path + '/releases', randomUUID(), body)
  const bad = Buffer.from(bytes)
  bad[1024] ^= 1
  await assert.rejects(create({ ...release, uploadId: await upload(bad) }), { code: 'INVALID_PACKAGE' })
  const candidate = { ...release, uploadId: await upload(bytes) }
  await assert.rejects(create({ ...candidate, testedHash: 'wrong' }), { code: 'TESTED_HASH_MISMATCH' })
  await assert.rejects(create({ ...candidate, manifestHash: 'wrong' }), { code: 'BAD_DIGEST' })
  const accepted = await store.post(path + '/releases', 'publish', candidate)
  assert.deepEqual(await open().post(path + '/releases', 'publish', candidate), accepted)
  const start = '/releases/' + accepted.releaseId + '/launches'
  const body = { ...profile, clientBuild: 'build' }
  await assert.rejects(store.post(start, 'bad', { ...body, features: [] }), { code: 'INCOMPATIBLE' })
  const { proof, manifestUrl } = await store.post(start, 'launch', body)
  const signed = Buffer.from(proof.signature, 'base64url')
  const valid = data => verifySignature(null, Buffer.from(canonical(data)), createPublicKey(keys.key), signed)
  assert.ok(valid(proof.payload))
  assert.ok(!valid({ ...proof.payload, channel: 'other' }))
  const read = address => store.read(new URL(address, 'https://localhost'), accepted.releaseId, manifestHash)
  assert.equal(sha256(read(manifestUrl).bytes), manifestHash)
  assert.throws(() => read(manifestUrl + 'x'), { code: 'ACCESS_DENIED' })
  time += 300001
  assert.throws(() => read(manifestUrl), { code: 'URL_EXPIRED' })
})
