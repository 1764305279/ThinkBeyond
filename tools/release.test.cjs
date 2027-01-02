'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {mkdtempSync, readFileSync, writeFileSync, rmSync, truncateSync} = require('node:fs')
const {spawnSync} = require('node:child_process')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {collect, publish} = require('./release.cjs')

const sha = 'a'.repeat(40)
const tag = 'main-' + sha.slice(0, 12)
const html = 'ThinkBeyond.html'
const zip = 'ThinkBeyond-Source.zip'
const admin = 'ThinkBeyond-Admin.zip'
const apk = 'ThinkBeyond-Player-debug.apk'
const sums = 'SHA256SUMS.txt'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'thinkbeyond-release-'))
  t.after(() => rmSync(dir, {force: true, recursive: true}))
  for (const name of [html, zip, admin, 'unrelated.txt']) writeFileSync(join(dir, name), 'test ' + name)
  const state = {dir, main: sha, tag: null, writes: [], files: collect(dir, false)}
  const api = async (path, method = 'GET', data) => {
    if (method !== 'GET') state.writes.push([method, path])
    if (path === '/git/ref/tags/' + tag) return state.tag && {object: {sha: state.tag}}
    if (path === '/git/ref/heads/main') return {object: {sha: state.main}}
    if (path === '/releases?per_page=100&page=1') return state.release ? [state.release] : []
    if (path === '/releases' && method === 'POST') {
      assert.equal(data.tag_name, tag)
      assert.equal(data.target_commitish, sha)
      assert.equal(data.draft, true)
      state.release = {...data, id: 1, assets: [], html_url: 'https://example.invalid/release'}
      return state.release
    }
    const item = state.release
    if (method === 'GET' && (path === '/releases/1' || path === '/releases/tags/' + tag)) return item
    if (method === 'DELETE' && path.startsWith('/releases/assets/')) {
      assert.equal(item.draft, true)
      item.assets = item.assets.filter(a => '/releases/assets/' + a.id !== path)
      return
    }
    if (method === 'POST' && path.startsWith('/releases/1/assets?name=')) {
      assert.equal(item.draft, true)
      const name = path.split('=')[1]
      const digest = 'sha256:' + createHash('sha256').update(data).digest('hex')
      item.assets.push({id: state.writes.length, name, digest, size: data.length,
        state: name === state.interrupted ? 'starter' : 'uploaded'})
      if (name === state.interrupted) throw Error('Interrupted')
      if (name === state.corrupt) item.assets.at(-1).digest = 'sha256:' + '0'.repeat(64)
      return
    }
    if (method === 'PATCH' && path === '/releases/1') {
      assert.equal(item.assets.length, state.files.size)
      assert.equal(data.draft, false)
      state.latest = data.make_latest
      state.tag = item.target_commitish
      return Object.assign(item, data)
    }
    assert.fail(method + ' ' + path)
  }
  state.run = () => publish({api, repo: 'example/demo', run: '12', sha, files: state.files, installerVersion: state.installerVersion})
  return state
}

test('the release CLI rejects CI before reading any local release inputs', () => {
  for (const env of [{CI:'true'}, {GITHUB_ACTIONS:'true'}]) {
    const result = spawnSync(process.execPath, [join(__dirname, 'release.cjs')], {env, encoding:'utf8'})
    assert.equal(result.status, 1)
    assert.match(result.stderr, /outside CI/)
  }
})

test('collect checks the entire admin download against the updater limit', t => {
  const {dir} = fixture(t)
  const file = join(dir, admin)
  for (const size of [33_600_000, 64 * 1024 ** 2 + 1, 96 * 1024 ** 2]) {
    truncateSync(file, size)
    const assets = collect(dir, false)
    assert.equal(assets.get(admin).length, size)
    const hash = createHash('sha256').update(assets.get(admin)).digest('hex')
    assert.ok(assets.get(sums).toString().includes(hash + '  ' + admin + '\n'))
  }
  truncateSync(file, 96 * 1024 ** 2 + 1)
  assert.throws(() => collect(dir, false), /Admin archive too large/)
})

test('desktop builds target NSIS alone', () => {
  const config = JSON.parse(readFileSync(join(__dirname, '../desktop/src-tauri/tauri.conf.json'), 'utf8'))
  assert.deepEqual(config.bundle.targets, ['nsis'])
})

test('desktop releases require EXE alone and ignore stale installers', t => {
  const {dir, files} = fixture(t)
  assert.deepEqual([...files.keys()], [html, zip, admin, sums])
  assert.match(files.get(sums).toString(), /^[a-f0-9]{64}  ThinkBeyond\.html\n[a-f0-9]{64}  ThinkBeyond-Source\.zip\n[a-f0-9]{64}  ThinkBeyond-Admin\.zip\n$/)
  writeFileSync(join(dir, admin), '')
  assert.throws(() => collect(dir, false), /Empty release asset/)
  writeFileSync(join(dir, admin), 'test admin')
  assert.throws(() => collect(dir, true), /ENOENT.*ThinkBeyond\.exe/)
  writeFileSync(join(dir, 'ThinkBeyond.exe'), 'test installer')
  const expected = collect(dir, true)
  assert.deepEqual([...expected.keys()], [html, zip, admin, 'ThinkBeyond.exe', sums])
  writeFileSync(join(dir, 'ThinkBeyond.msi'), 'stale installer')
  assert.deepEqual(collect(dir, true), expected)
  assert.doesNotMatch(expected.get(sums).toString(), /\.msi/i)
  writeFileSync(join(dir, zip), '')
  assert.throws(() => collect(dir, false), /Empty release asset/)
})

test('the single Windows release reports the verified installer version', async t => {
  const state = fixture(t)
  writeFileSync(join(state.dir, 'ThinkBeyond.exe'), 'fixture')
  state.files = collect(state.dir, true)
  for (const version of [undefined, null, '', '  ', '0.3', '0.3.0', '0.3.1-preview', '0.3.11', ['0.3.12']]) {
    state.installerVersion = version
    await assert.rejects(state.run(), /Invalid installer version/)
  }
  assert.deepEqual(state.writes, [])
  state.installerVersion = '0.3.12'
  await state.run()
  assert.match(state.release.body, /Windows 版 0\.3\.12/)
  assert.doesNotMatch(state.release.body, /actions\/runs/)
  assert.doesNotMatch(state.release.body, /\.apk|MSI/i)
})

test('an Android project requires its test APK alongside the Windows EXE', async t => {
  const state = fixture(t)
  writeFileSync(join(state.dir, 'ThinkBeyond.exe'), 'installer')
  state.installerVersion = '0.3.12'
  const file = join(state.dir, apk)
  assert.throws(() => collect(state.dir, true, true), /ENOENT.*ThinkBeyond-Player-debug\.apk/)
  writeFileSync(file, '')
  assert.throws(() => collect(state.dir, true, true), /Empty release asset: ThinkBeyond-Player-debug\.apk/)
  writeFileSync(file, 'test build')
  state.files = collect(state.dir, true, true)
  assert.deepEqual([...state.files.keys()], [html, zip, admin, 'ThinkBeyond.exe', apk, sums])
  const digest = createHash('sha256').update('test build').digest('hex')
  assert.ok(state.files.get(sums).toString().endsWith(digest + '  ' + apk + '\n'))
  state.corrupt = apk
  await assert.rejects(state.run(), /Upload mismatch: ThinkBeyond-Player-debug\.apk/)
  assert.equal(state.release.draft, true)
  state.corrupt = null
  await state.run()
  assert.equal(state.release.draft, false)
  assert.match(state.release.body, /ThinkBeyond-Player-debug\.apk.*测试版.*不能覆盖安装/)
  assert.equal(state.release.assets.find(asset => asset.name === apk).digest, 'sha256:' + digest)
  // A rebuild uses a fresh test signature. The published APK and its checksums stay together.
  state.writes = []
  writeFileSync(file, 'rebuilt with a new test signature')
  state.files = collect(state.dir, true, true)
  await state.run()
  assert.deepEqual(state.writes, [])
})

test('publishes once and verifies the original checksums on reruns', async t => {
  const state = fixture(t)
  assert.equal(await state.run(), 'https://example.invalid/release')
  assert.equal(state.latest, 'true')
  assert.equal(state.tag, sha)
  state.writes = []
  writeFileSync(join(state.dir, zip), 'different archive timestamps')
  state.files = collect(state.dir, false)
  await state.run()
  state.release.assets[0].digest = 'sha256:' + '1'.repeat(64)
  await assert.rejects(state.run(), /Invalid published checksums/)
  assert.deepEqual(state.writes, [])
})

test('a slower or retried build cannot replace the newest main release', async t => {
  const state = fixture(t)
  state.main = 'b'.repeat(40)
  await state.run()
  assert.equal(state.latest, 'false')
  assert.equal(state.tag, sha)
})

test('upload interruption leaves a draft and retries only incomplete files', async t => {
  const state = fixture(t)
  state.interrupted = zip
  await assert.rejects(state.run(), /Interrupted/)
  assert.equal(state.release.draft, true)
  state.interrupted = null
  await state.run()
  assert.equal(state.release.draft, false)
  assert.equal(state.writes.filter(([, path]) => path.endsWith('=' + html)).length, 1)
  assert.equal(state.writes.filter(([method]) => method === 'DELETE').length, 1)
})

test('invalid uploads and unrelated drafts cannot be published', async t => {
  const state = fixture(t)
  state.corrupt = html
  await assert.rejects(state.run(), /Upload mismatch/)
  assert.equal(state.release.draft, true)
  state.release.name = 'Unrelated draft'
  state.writes = []
  await assert.rejects(state.run(), /metadata conflict/)
  assert.deepEqual(state.writes, [])
})

test('a conflicting tag is never moved', async t => {
  const state = fixture(t)
  state.tag = 'b'.repeat(40)
  await assert.rejects(state.run(), /another commit/)
  assert.deepEqual(state.writes, [])
})

test('friends release requires the portable multiplayer server and verifies its digest', async t => {
  const state = fixture(t)
  const name = 'ThinkBeyond-Multiplayer.zip'
  const path = join(state.dir, name)
  assert.throws(() => collect(state.dir, false, false, true), /ENOENT.*ThinkBeyond-Multiplayer/)
  writeFileSync(path, '')
  assert.throws(() => collect(state.dir, false, false, true), /Empty release asset/)
  writeFileSync(path, 'fixture multiplayer server')
  state.files = collect(state.dir, false, false, true)
  const digest = createHash('sha256').update(state.files.get(name)).digest('hex')
  assert.ok(state.files.get(sums).toString().includes(digest + '  ' + name))
  await state.run()
  assert.match(state.release.body, /ThinkBeyond-Multiplayer\.zip/)
})
