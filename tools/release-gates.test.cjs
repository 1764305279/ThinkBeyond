'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const {mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const Zip = require('jszip')
const {collect} = require('./release.cjs')
const {checkRules, checkDigest, checkAdmin, buildDigest, releaseDigest, sha256} = require('./release-gates.cjs')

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
async function archive({mode = 0o755, content = 'linux', digest = binaries[linux], omit, html, revision, pageDigest} = {}) {
  const zip = new Zip()
  const dir = 'target/release/'
  const files = {[dir+linux]: digest, [dir+windows]: binaries[windows]}
  if (html) {
    zip.file('app/outputs/ThinkBeyond.html', html)
    files['outputs/ThinkBeyond.html'] = pageDigest ?? sha256(html)
  }
  zip.file('app/manifest.json', JSON.stringify({format: 1, sha, revision, files}))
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

const info = {channel: 'main', sha, revision: 123, dirty: false, features: []}
const page = build => '<script type="application/json" id="buildInfo">' + JSON.stringify(build) + '</script>'
const evidence = {exe: '0.4.23', file: '0.4.23.0', product: 'ThinkBeyond'}

async function sourceArchive(build) {
  const source = new Zip()
  source.file('work/version.json', JSON.stringify(build))
  return source.generateAsync({type: 'nodebuffer'})
}

async function candidate(t, desktop = true) {
  const fixture = await transfer(t)
  const {root, output} = fixture
  const dir = join(root, 'outputs')
  const html = page(info)
  writeFileSync(join(dir, 'ThinkBeyond.html'), html)
  writeFileSync(join(dir, 'ThinkBeyond-Source.zip'), await sourceArchive(info))
  writeFileSync(join(dir, 'ThinkBeyond-Admin.zip'), await archive({html, revision: info.revision}))
  const identity = {GITHUB_SHA: sha, GITHUB_RUN_NUMBER: '23'}
  const prepare = {...identity, GITHUB_OUTPUT: output, LINUX_RULES_SHA256: binaries[linux]}
  const config = join(root, 'desktop/src-tauri/tauri.conf.json')
  const setVersion = version => writeFileSync(config, JSON.stringify({version}))
  const bundle = join(root, 'target/release/bundle')
  const exe = join(bundle, 'nsis/ThinkBeyond_0.4.23_x64-setup.exe')
  if (desktop) {
    mkdirSync(join(root, 'desktop/src-tauri'), {recursive: true})
    setVersion('0.4.23')
    mkdirSync(join(bundle, 'nsis'), {recursive: true})
    writeFileSync(exe, 'ThinkBeyond.exe 0.4.23')
    writeFileSync(join(dir, 'ThinkBeyond.exe'), readFileSync(exe))
  }
  return {...fixture, dir, identity, prepare, setVersion, exe}
}

test('inspect is read-only and prepare checks the same web, source and admin build', async t => {
  const {root, output, run, dir, prepare} = await candidate(t, false)
  writeFileSync(output, 'untouched\n')
  const inspected = run('inspect', prepare)
  assert.equal(inspected.status, 0, inspected.stderr)
  assert.equal(readFileSync(output, 'utf8'), 'untouched\n')
  assert.equal(run('inspect', {GITHUB_SHA: sha}).status, 1)
  const built = run('prepare', prepare)
  assert.equal(built.status, 0, built.stderr)
  const handoff = readFileSync(output, 'utf8')
  assert.equal(handoff, 'untouched\nsha256=' + releaseDigest(root, prepare) + '\n')
  const other = {...info, sha: 'b'.repeat(40)}
  for (const [name, stale, reason] of [
    ['ThinkBeyond.html', page(other), /HTML and admin/],
    ['ThinkBeyond.html', page({...info, dirty: true}), /HTML and admin/],
    ['ThinkBeyond-Source.zip', await sourceArchive(other), /Source build identity/],
    ['ThinkBeyond-Admin.zip', await archive({html: page(info), revision: 122}), /HTML and admin/],
    ['ThinkBeyond-Admin.zip', await archive({html: page(other), revision: 123}), /Admin HTML/],
    ['ThinkBeyond-Admin.zip', await archive({html: page(info), revision: 123, pageDigest: sha256('old')}), /Admin HTML/]
  ]) {
    const path = join(dir, name), original = readFileSync(path)
    writeFileSync(path, stale)
    await assert.rejects(buildDigest(root, prepare), reason)
    const result = run('prepare', prepare)
    assert.equal(result.status, 1)
    assert.match(result.stderr, reason)
    assert.equal(readFileSync(output, 'utf8'), handoff)
    writeFileSync(path, original)
  }
})

test('inspect refuses synthetic installers without readable Windows metadata', async t => {
  const {run, prepare} = await candidate(t)
  const result = run('inspect', prepare)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Cannot read Windows installer|Windows is required|EXE version resource/)
})

test('EXE metadata must agree with the original, staged bytes and build identity', async t => {
  const {root, exe, dir, prepare, run, output} = await candidate(t)
  const check = reader => buildDigest(root, prepare, reader)
  const valid = originalExe => {
    assert.equal(originalExe, exe)
    return evidence
  }
  assert.equal(await check(valid), releaseDigest(root, prepare))
  for (const bad of [{exe: '0.4.22'}, {exe: ''}, {file: '0.4.23.1'}, {product: 'Other'}]) {
    await assert.rejects(check(() => ({...evidence, ...bad})), /EXE version|EXE product/)
  }
  await assert.rejects(check(() => { throw Error('reader unavailable') }), /reader unavailable/)
  await assert.rejects(buildDigest(root, {...prepare, THINKBEYOND_RELEASE_SHA: 'c'.repeat(40)}, valid), /Desktop build commit/)
  for (const path of [exe, join(dir, 'ThinkBeyond.exe')]) {
    const original = readFileSync(path)
    writeFileSync(path, 'old')
    await assert.rejects(check(valid), /installer mismatch/)
    rmSync(path)
    await assert.rejects(check(valid), /ENOENT|exactly one original/)
    writeFileSync(path, original)
    await assert.rejects(check(() => {
      writeFileSync(path, 'replaced during inspection')
      return evidence
    }), /installer mismatch/)
    writeFileSync(path, original)
  }
  const oldName = exe.replace('0.4.23', '0.4.22')
  writeFileSync(oldName, readFileSync(exe))
  await assert.rejects(check(valid), /exactly one original/)
  rmSync(exe)
  await assert.rejects(check(valid), /name\/version mismatch/)
  writeFileSync(exe, readFileSync(oldName))
  rmSync(oldName)
  writeFileSync(output, 'untouched\n')
  writeFileSync(join(dir, 'ThinkBeyond.exe'), 'older exe')
  for (const action of ['inspect', 'prepare']) {
    const result = run(action, prepare)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /installer mismatch: ThinkBeyond\.exe/)
    assert.equal(readFileSync(output, 'utf8'), 'untouched\n')
  }
})

test('release gates bind the Windows handoff to its commit, build and canonical manifest', async t => {
  const {root, output, run, dir, identity, prepare, setVersion} = await candidate(t)
  const manifest = join(dir, 'SHA256SUMS.txt')
  const sums = collect(dir, true, false, true).get('SHA256SUMS.txt')
  writeFileSync(manifest, sums)
  const digest = await buildDigest(root, prepare, () => evidence)
  const handoff = 'sha256=' + digest + '\n'
  writeFileSync(output, handoff)
  const verify = {...identity, RELEASE_SHA256: digest}
  const {verifiedUpload} = require('./release-gates.cjs')
  const local = {...verify, THINKBEYOND_RELEASE_SHA: sha, INSTALLER_VERSION: '0.4.23'}
  const upload = verifiedUpload(root, local)
  assert.equal(upload.installerVersion, '0.4.23')
  assert.deepEqual(upload.files.get('SHA256SUMS.txt'), sums)
  for (const version of [undefined, '', '  ', '0.5.23', '0.4.22']) {
    assert.throws(() => verifiedUpload(root, {...local, INSTALLER_VERSION: version}), /installer version/)
  }
  assert.throws(() => verifiedUpload(root, {...local, RELEASE_SHA256: '0'.repeat(64)}), /digest mismatch/)
  assert.throws(() => verifiedUpload(root, {...local, GITHUB_RUN_NUMBER: undefined}), /local release/)
  // The publish checkout has the source version, without the build job's patch number.
  setVersion('0.4.0')
  rmSync(manifest)
  assert.throws(() => verifiedUpload(root, local), /manifest/)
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
  const full = releaseDigest(root)
  writeFileSync(join(dir, 'ThinkBeyond.msi'), 'left over from an older build')
  assert.notEqual(basic, full)
  checkDigest(releaseDigest(root), full)
  for (const name of ['ThinkBeyond.html', 'ThinkBeyond-Source.zip', 'ThinkBeyond-Admin.zip', 'ThinkBeyond-Multiplayer.zip',
    'ThinkBeyond.exe', 'ThinkBeyond-Player-debug.apk']) {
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
