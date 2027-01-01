'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const {mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const Zip = require('jszip')
const {collect} = require('./release.cjs')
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

test('the universal archive must contain both tested programs from this commit', async () => {
  const correct = await archive()
  await checkAdmin(correct, sha, binaries)
  await assert.rejects(checkAdmin(correct, 'b'.repeat(40), binaries), /commit/)
  await assert.rejects(checkAdmin(await archive({content: 'changed'}), sha, binaries), /digest/)
  await assert.rejects(checkAdmin(await archive({digest: binaries[windows]}), sha, binaries), /digest/)
  await assert.rejects(checkAdmin(await archive({mode: 0o644}), sha, binaries), /executable/)
  await assert.rejects(checkAdmin(await archive({omit: true}), sha, binaries), /executable/)
})

async function transfer(t) {
  const root = mkdtempSync(join(tmpdir(), 'tb-release-transfer-'))
  t.after(() => rmSync(root, {recursive: true, force: true}))
  mkdirSync(join(root, 'outputs'))
  mkdirSync(join(root, 'target/release'), {recursive: true})
  writeFileSync(join(root, 'target/release', windows), 'windows')
  writeFileSync(join(root, 'outputs/ThinkBeyond-Admin.zip'), await archive())
  for (const name of ['ThinkBeyond.html', 'ThinkBeyond-Source.zip', 'ThinkBeyond-Multiplayer.zip']) {
    writeFileSync(join(root, 'outputs', name), name)
  }
  const output = join(root, 'build-output')
  const script = join(__dirname, 'release-gates.cjs')
  const run = (step, env) => spawnSync(process.execPath, [script, step], {cwd: root, env, encoding: 'utf8'})
  return {root, output, run}
}

test('release gates accept a digest-only transfer without a desktop project', async t => {
  const {root, output, run} = await transfer(t)
  const build = run('prepare', {GITHUB_SHA: sha, GITHUB_OUTPUT: output, LINUX_RULES_SHA256: binaries[linux]})
  assert.equal(build.status, 0, build.stderr)
  const line = readFileSync(output, 'utf8')
  assert.match(line, /^sha256=[a-f0-9]{64}\n$/)
  assert.equal(line, 'sha256=' + releaseDigest(root) + '\n')
  const env = {RELEASE_SHA256: line.trim().slice(7)}
  assert.equal(run('verify', env).status, 0)
  assert.equal(run('verify', {}).status, 1)
  writeFileSync(join(root, 'outputs/ThinkBeyond.html'), 'another build')
  const changed = run('verify', env)
  assert.equal(changed.status, 1)
  assert.match(changed.stderr, /digest mismatch/)
})

test('release gates bind the Windows handoff to its commit, build and canonical manifest', async t => {
  const {root, output, run} = await transfer(t)
  const dir = join(root, 'outputs')
  const config = join(root, 'desktop/src-tauri/tauri.conf.json')
  mkdirSync(join(root, 'desktop/src-tauri'), {recursive: true})
  const setVersion = version => writeFileSync(config, JSON.stringify({version}))
  setVersion('0.4.23')
  for (const name of ['ThinkBeyond.exe', 'ThinkBeyond.msi']) writeFileSync(join(dir, name), name + ' 0.4.23')
  const manifest = join(dir, 'SHA256SUMS.txt')
  const sums = collect(dir, true, false, true).get('SHA256SUMS.txt')
  writeFileSync(manifest, sums)
  const identity = {GITHUB_SHA: sha, GITHUB_RUN_NUMBER: '23'}
  const prepare = {...identity, GITHUB_OUTPUT: output, LINUX_RULES_SHA256: binaries[linux]}
  const build = run('prepare', prepare)
  assert.equal(build.status, 0, build.stderr)
  const handoff = readFileSync(output, 'utf8')
  assert.match(handoff, /^sha256=[a-f0-9]{64}\n$/)
  const verify = {...identity, RELEASE_SHA256: handoff.trim().slice(7)}
  // The publish checkout has the source version, without the build job's patch number.
  setVersion('0.4.0')
  rmSync(manifest)
  const accepted = run('verify', verify)
  assert.equal(accepted.status, 0, accepted.stderr)
  function rejected(step, env, message) {
    const result = run(step, env)
    assert.equal(result.status, 1, step)
    assert.match(result.stderr, message)
    assert.equal(readFileSync(output, 'utf8'), handoff)
  }
  const other = 'b'.repeat(40)
  rejected('prepare', {...prepare, GITHUB_SHA: other}, /commit mismatch/)
  rejected('verify', {...verify, GITHUB_SHA: other}, /digest mismatch/)
  rejected('verify', {...verify, GITHUB_RUN_NUMBER: '24'}, /digest mismatch/)
  rejected('verify', {RELEASE_SHA256: verify.RELEASE_SHA256}, /digest mismatch/)
  rejected('verify', {...verify, GITHUB_SHA: ''}, /Invalid release build identity/)
  rejected('prepare', {...prepare, GITHUB_RUN_NUMBER: '0'}, /Invalid release build identity/)
  setVersion('0.4.22')
  rejected('prepare', prepare, /installer version mismatch/)
  setVersion('0.5.0')
  rejected('verify', verify, /digest mismatch/)
  setVersion('0.4.0')

  const duplicate = sums.toString().split('\n').find(line => line.endsWith('  ThinkBeyond.exe'))
  assert.ok(duplicate)
  writeFileSync(manifest, sums + duplicate + '\n')
  rejected('prepare', prepare, /SHA256SUMS\.txt/)
  rejected('verify', verify, /SHA256SUMS\.txt/)
  writeFileSync(manifest, sums)
  rmSync(join(dir, 'ThinkBeyond.exe'))
  rejected('verify', verify, /ThinkBeyond\.exe/)
  writeFileSync(join(dir, 'ThinkBeyond.exe'), 'ThinkBeyond.exe 0.4.22')
  writeFileSync(manifest, collect(dir, true, false, true).get('SHA256SUMS.txt'))
  rejected('verify', verify, /digest mismatch/)
})

test('a supplied checksum manifest must match every canonical byte', async t => {
  const {root} = await transfer(t)
  const dir = join(root, 'outputs')
  const canonical = collect(dir, false, false, true).get('SHA256SUMS.txt').toString()
  const digest = releaseDigest(root)
  assert.equal(digest, sha256(canonical))
  const path = join(dir, 'SHA256SUMS.txt')
  writeFileSync(path, canonical)
  assert.equal(releaseDigest(root), digest)
  const lines = canonical.trimEnd().split('\n')
  for (const invalid of [
    '', lines.slice(1).join('\n') + '\n', canonical + lines[0] + '\n',
    canonical + lines[0].replace(/^[a-f0-9]{64}/, '0'.repeat(64)) + '\n',
    canonical.replace('ThinkBeyond.html', './ThinkBeyond.html'),
    canonical.replace('ThinkBeyond-Admin.zip', 'thinkbeyond-admin.zip'),
    canonical.replace(/^[a-f0-9]{64}/, '0'.repeat(64))
  ]) {
    writeFileSync(path, invalid)
    assert.throws(() => releaseDigest(root), /SHA256SUMS\.txt/)
  }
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
  for (const name of ['ThinkBeyond.html', 'ThinkBeyond-Source.zip', 'ThinkBeyond-Admin.zip', 'ThinkBeyond-Multiplayer.zip',
    'ThinkBeyond.exe', 'ThinkBeyond.msi', 'ThinkBeyond-Player-debug.apk']) {
    const path = join(dir, name), original = readFileSync(path)
    rmSync(path)
    assert.throws(() => releaseDigest(root), error => error.code === 'ENOENT' && error.path === path)
    writeFileSync(path, '')
    assert.throws(() => releaseDigest(root), /Empty release asset/)
    writeFileSync(path, Buffer.alloc(original.length, 1))
    assert.throws(() => checkDigest(releaseDigest(root), full), /digest/)
    writeFileSync(path, original)
  }
})
