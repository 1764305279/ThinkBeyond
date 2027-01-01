'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const {mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {checkRules, checkDigest, checkAdmin, releaseDigest, sha256} = require('./release-gates.cjs')

const valid = JSON.stringify({cfg: {mode: 'water'}, error: ''})
const elf = 'Program Headers:\n  LOAD 0x0000\n  DYNAMIC 0x0030\n'

test('Linux rules must be standalone and decode the water game successfully', () => {
  const run = (program, args, options) => {
    if (program === 'readelf') {
      assert.ok(args.includes('--dynamic') && args.includes('--program-headers'))
      assert.equal(args.at(-1), 'rules')
      return elf
    }
    assert.equal(program, 'rules')
    const request = JSON.parse(options.input)
    assert.equal(request.op, 'decodeWater')
    assert.equal(request.forced, false)
    return valid
  }
  checkRules('rules', true, run)
  for (const headers of ['', elf+'  INTERP   0x0010', elf+' 0x01 (NEEDED) Shared library: [libc.so]']) {
    assert.throws(() => checkRules('rules', true, () => headers), /standalone/)
  }
  assert.throws(() => checkRules('rules', true, () => { throw Error('readelf failed') }), /readelf failed/)
})

test('a matching substring cannot hide invalid JSON, a different mode or a rule error', () => {
  checkRules('rules.exe', false, () => valid)
  for (const response of [
    '', valid+'\ninvalid', '{"mode":"water"}', '{"cfg":{"mode":"flight"},"error":""}',
    '{"cfg":{"mode":"water"},"error":"failed"}', '{"cfg":{"mode":"water"}}'
  ]) assert.throws(() => checkRules('rules.exe', false, () => response))
  assert.throws(() => checkRules('rules.exe', false, () => { throw Error('nonzero exit') }), /nonzero exit/)
})

test('a missing or changed Linux artifact fails before packaging', () => {
  const actual = sha256(Buffer.from('program'))
  checkDigest(actual, actual)
  for (const other of [undefined, '', 'invalid', sha256(Buffer.from('changed'))]) {
    assert.throws(() => checkDigest(actual, other), /digest/)
  }
})

test('the universal archive must contain both tested programs from this commit', async t => {
  const Zip = require('jszip')
  const sha = 'a'.repeat(40)
  const linux = 'thinkbeyond-rules', windows = linux+'.exe'
  const binaries = {[linux]: sha256('linux'), [windows]: sha256('windows')}
  async function archive({mode = 0o755, content = 'linux', digest = binaries[linux], omit} = {}) {
    const zip = new Zip()
    const dir = 'target/release/'
    const files = {[dir+linux]: digest, [dir+windows]: binaries[windows]}
    zip.file('app/manifest.json', JSON.stringify({format: 1, sha, files}))
    zip.file('app/'+dir+linux, content, {unixPermissions: mode})
    if (!omit) zip.file('app/'+dir+windows, 'windows', {unixPermissions: 0o755})
    return zip.generateAsync({type: 'nodebuffer', platform: 'UNIX'})
  }
  const correct = await archive()
  await checkAdmin(correct, sha, binaries)
  await assert.rejects(checkAdmin(correct, 'b'.repeat(40), binaries), /commit/)
  await assert.rejects(checkAdmin(await archive({content: 'changed'}), sha, binaries), /digest/)
  await assert.rejects(checkAdmin(await archive({digest: binaries[windows]}), sha, binaries), /digest/)
  await assert.rejects(checkAdmin(await archive({mode: 0o644}), sha, binaries), /executable/)
  await assert.rejects(checkAdmin(await archive({omit: true}), sha, binaries), /executable/)

  const root = mkdtempSync(join(tmpdir(), 'tb-release-transfer-'))
  t.after(() => rmSync(root, {recursive: true, force: true}))
  mkdirSync(join(root, 'outputs'))
  mkdirSync(join(root, 'target/release'), {recursive: true})
  writeFileSync(join(root, 'target/release', windows), 'windows')
  writeFileSync(join(root, 'outputs/ThinkBeyond-Admin.zip'), correct)
  for (const name of ['ThinkBeyond.html', 'ThinkBeyond-Source.zip', 'ThinkBeyond-Multiplayer.zip']) {
    writeFileSync(join(root, 'outputs', name), name)
  }
  const output = join(root, 'build-output')
  const script = join(__dirname, 'release-gates.cjs')
  const run = (step, env) => spawnSync(process.execPath, [script, step], {cwd: root, env, encoding: 'utf8'})
  const build = run('prepare', {GITHUB_SHA: sha, GITHUB_OUTPUT: output, LINUX_RULES_SHA256: binaries[linux]})
  assert.equal(build.status, 0, build.stderr)
  const line = readFileSync(output, 'utf8')
  assert.match(line, /^sha256=[a-f0-9]{64}\n$/)
  const env = {RELEASE_SHA256: line.trim().slice(7)}
  assert.equal(run('verify', env).status, 0)
  assert.equal(run('verify', {}).status, 1)
  writeFileSync(join(root, 'outputs/ThinkBeyond.html'), 'another build')
  const changed = run('verify', env)
  assert.equal(changed.status, 1)
  assert.match(changed.stderr, /digest mismatch/)
})

test('the build and publish jobs must agree on all assets and project markers', t => {
  const root = mkdtempSync(join(tmpdir(), 'tb-gates-'))
  t.after(() => rmSync(root, {recursive: true, force: true}))
  const dir = join(root, 'outputs')
  mkdirSync(dir)
  for (const name of ['ThinkBeyond.html', 'ThinkBeyond-Source.zip', 'ThinkBeyond-Admin.zip', 'ThinkBeyond-Multiplayer.zip']) {
    writeFileSync(join(dir, name), name)
  }
  const basic = releaseDigest(root)
  mkdirSync(join(root, 'android'))
  writeFileSync(join(root, 'android/AndroidManifest.xml'), 'android')
  assert.throws(() => releaseDigest(root), /Player-debug\.apk/)
  writeFileSync(join(dir, 'ThinkBeyond-Player-debug.apk'), 'apk')
  mkdirSync(join(root, 'desktop/src-tauri'), {recursive: true})
  writeFileSync(join(root, 'desktop/src-tauri/tauri.conf.json'), '{}')
  assert.throws(() => releaseDigest(root), /ThinkBeyond\.exe/)
  writeFileSync(join(dir, 'ThinkBeyond.exe'), 'exe')
  assert.throws(() => releaseDigest(root), /ThinkBeyond\.msi/)
  writeFileSync(join(dir, 'ThinkBeyond.msi'), 'msi')
  const full = releaseDigest(root)
  assert.notEqual(basic, full)
  checkDigest(releaseDigest(root), full)
  for (const name of ['ThinkBeyond-Multiplayer.zip', 'ThinkBeyond-Admin.zip', 'ThinkBeyond-Player-debug.apk', 'ThinkBeyond.msi']) {
    const path = join(dir, name), original = readFileSync(path)
    writeFileSync(path, Buffer.alloc(original.length, 1))
    assert.throws(() => checkDigest(releaseDigest(root), full), /digest/)
    writeFileSync(path, original)
  }
})
