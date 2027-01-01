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
function releaseDigest(root) {
  const desktop = existsSync(join(root, 'desktop/src-tauri/tauri.conf.json'))
  const android = existsSync(join(root, 'android/AndroidManifest.xml'))
  const files = collect(join(root, 'outputs'), desktop, android, true)
  return sha256(files.get('SHA256SUMS.txt'))
}

async function checkAdmin(bytes, commit, binaries) {
  // Only the build job installs JSZip. Never load it in the privileged job.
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
    case 'prepare':
      await checkAdmin(readFileSync('outputs/ThinkBeyond-Admin.zip'), process.env.GITHUB_SHA, {
        'thinkbeyond-rules': process.env.LINUX_RULES_SHA256,
        'thinkbeyond-rules.exe': sha256(readFileSync(windows))
      })
      output(releaseDigest(process.cwd()))
      break
    case 'verify':
      checkDigest(releaseDigest(process.cwd()), process.env.RELEASE_SHA256)
      break
    default:
      throw Error('Unknown release check')
  }
}

if (require.main === module) main(process.argv[2], process.argv[3]).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
module.exports = {checkRules, checkDigest, checkAdmin, releaseDigest, sha256}
