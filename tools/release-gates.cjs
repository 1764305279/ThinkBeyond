'use strict'
const {execFileSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const {appendFileSync, existsSync, readFileSync} = require('node:fs')
const {join} = require('node:path')
const {collect} = require('./release.cjs')

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const linux = 'outputs/native/thinkbeyond-rules'
const windows = 'target/release/thinkbeyond-rules.exe'

function checkDigest(actual, expected) {
  if (!/^[a-f0-9]{64}$/.test(actual) || actual !== expected) throw Error('Release artifact digest mismatch')
}

function checkRules(binary, standalone, run = execFileSync) {
  const options = {encoding: 'utf8', timeout: 15000}
  if (standalone) {
    const headers = run('readelf', ['--wide', '--program-headers', '--dynamic', binary], options)
    if (!/^\s*LOAD\s/m.test(headers) || /^\s*INTERP\s|\(NEEDED\)/m.test(headers)) {
      throw Error('Linux rules must be a standalone executable')
    }
  }
  const input = JSON.stringify({op: 'decodeWater', text: '做一个挖土引水游戏', old: null, forced: false})
  const response = JSON.parse(run(binary, [], {...options, input}))
  if (response?.cfg?.mode !== 'water' || response.error !== '') throw Error('Water decoding failed')
}

// The publish job checks out only the release scripts and the project markers.
// Reuse the publisher's exact file selection and canonical checksum format.
function releaseInputs(root, {GITHUB_SHA: commit, GITHUB_RUN_NUMBER: run} = {}) {
  const config = join(root, 'desktop/src-tauri/tauri.conf.json')
  const desktop = existsSync(config)
  const android = existsSync(join(root, 'android/AndroidManifest.xml'))
  const dir = join(root, 'outputs')
  const assets = collect(dir, desktop, android, true)
  const sums = assets.get('SHA256SUMS.txt')
  const manifest = join(dir, 'SHA256SUMS.txt')
  // The publisher normally generates this file. Never silently replace a conflicting copy.
  if (existsSync(manifest) && !sums.equals(readFileSync(manifest))) {
    throw Error('SHA256SUMS.txt does not match the canonical release manifest')
  }

  // Digest-only tests may omit the revision. Local releases always supply it.
  if (run === undefined) return {assets, sums}
  if (!/^[a-f0-9]{40}$/.test(commit) || !/^[1-9]\d*$/.test(run)) {
    throw Error('Invalid release build identity')
  }
  let installerVersion = null
  if (desktop) {
    const {version} = JSON.parse(readFileSync(config, 'utf8'))
    const match = typeof version === 'string' && /^(\d+\.\d+)\.(\d+)$/.exec(version)
    if (!match || (match[2] !== '0' && match[2] !== run)) throw Error('Windows installer version mismatch')
    installerVersion = match[1] + '.' + run
  }
  return {assets, sums, commit, run, installerVersion}
}

function digestOf({sums, commit, run, installerVersion}) {
  if (run === undefined) return sha256(sums)
  return sha256(JSON.stringify([commit, run, installerVersion, sha256(sums)]))
}

function releaseDigest(root, env) {
  return digestOf(releaseInputs(root, env))
}

// Check the very buffers passed to the uploader, even if a file changed after
// the wrapper's last verification. Never fall back to a digest-only transfer.
function verifiedUpload(root, env) {
  if (!env.GITHUB_RUN_NUMBER || !env.GITHUB_SHA || env.THINKBEYOND_RELEASE_SHA !== env.GITHUB_SHA ||
      !existsSync(join(root, 'outputs/SHA256SUMS.txt'))) throw Error('Missing local release identity or manifest')
  const inputs = releaseInputs(root, env)
  if (inputs.installerVersion && inputs.installerVersion !== env.INSTALLER_VERSION) {
    throw Error('Windows installer version mismatch')
  }
  checkDigest(digestOf(inputs), env.RELEASE_SHA256)
  return {files: inputs.assets, installerVersion: inputs.installerVersion}
}

async function checkAdmin(bytes, commit, binaries) {
  // Only the local inspection step needs JSZip.
  const zip = await require('jszip').loadAsync(bytes, {checkCRC32: true})
  const manifest = JSON.parse(await zip.file('app/manifest.json').async('string'))
  if (manifest.format !== 1 || !commit || manifest.sha !== commit) throw Error('Admin package commit mismatch')
  for (const [name, digest] of Object.entries(binaries)) {
    const file = 'target/release/' + name
    const entry = zip.file('app/' + file)
    if (!entry || !(entry.unixPermissions & 0o111)) throw Error('Missing executable in admin package: ' + name)
    checkDigest(sha256(await entry.async('nodebuffer')), digest)
    checkDigest(manifest.files[file], digest)
  }
  return {zip, manifest}
}

async function checkBuildIdentity({assets, commit}, {zip, manifest}) {
  const html = assets.get('ThinkBeyond.html')
  const info = require('../work/version.cjs').snapshot(html)
  if (info?.channel !== 'main' || info.dirty !== false || info.sha !== commit ||
      !Number.isSafeInteger(info.revision) || info.revision < 1 || info.revision !== manifest.revision) {
    throw Error('HTML and admin build identity mismatch')
  }
  const source = await require('jszip').loadAsync(assets.get('ThinkBeyond-Source.zip'), {checkCRC32: true})
  const snapshot = source.file('work/version.json')
  if (!snapshot || !require('node:util').isDeepStrictEqual(JSON.parse(await snapshot.async('string')), info)) {
    throw Error('Source build identity mismatch')
  }
  const page = 'outputs/ThinkBeyond.html'
  const copy = zip.file('app/' + page)
  if (!copy || !html.equals(await copy.async('nodebuffer')) || manifest.files[page] !== sha256(html)) {
    throw Error('Admin HTML or manifest mismatch')
  }
}

// Inspect the buffers used to construct the handoff. The publish job only needs releaseDigest.
async function buildDigest(root, env, readVersions) {
  const inputs = releaseInputs(root, env)
  const admin = await checkAdmin(inputs.assets.get('ThinkBeyond-Admin.zip'), env.GITHUB_SHA, {
    'thinkbeyond-rules': env.LINUX_RULES_SHA256,
    'thinkbeyond-rules.exe': sha256(readFileSync(join(root, windows)))
  })
  if (inputs.run !== undefined) {
    if (env.THINKBEYOND_RELEASE_SHA !== undefined && env.THINKBEYOND_RELEASE_SHA !== inputs.commit) {
      throw Error('Desktop build commit mismatch')
    }
    await checkBuildIdentity(inputs, admin)
    if (inputs.installerVersion) {
      require('./release-gates-windows.cjs').checkInstallers(root, inputs.assets, inputs.installerVersion, readVersions)
    }
  }
  return digestOf(inputs)
}

function output(digest) {
  appendFileSync(process.env.GITHUB_OUTPUT, 'sha256=' + digest + '\n')
}

async function main(action, program) {
  switch (action) {
    case 'linux':
      checkRules(program, true)
      output(sha256(readFileSync(program)))
      break
    case 'windows':
      checkDigest(sha256(readFileSync(linux)), process.env.LINUX_RULES_SHA256)
      checkRules(windows, false)
      break
    case 'inspect':
      if (!process.env.GITHUB_RUN_NUMBER) throw Error('Inspection requires a release build number')
      await buildDigest(process.cwd(), process.env)
      console.log('Release artifacts verified')
      break
    case 'prepare':
      output(await buildDigest(process.cwd(), process.env))
      break
    case 'verify':
      checkDigest(releaseDigest(process.cwd(), process.env), process.env.RELEASE_SHA256)
      break
    default:
      throw Error('Unknown release check')
  }
}

if (require.main === module) main(process.argv[2], process.argv[3]).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
module.exports = {checkRules, checkDigest, checkAdmin, buildDigest, releaseDigest, verifiedUpload, sha256}
