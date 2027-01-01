const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { spawnSync } = require('node:child_process')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const workflow = readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8')
const script = readFileSync(path.join(__dirname, 'package-local.ps1'), 'utf8')
const job = name => {
  const start = workflow.indexOf('\n  ' + name + ':')
  assert.ok(start >= 0, 'missing job ' + name)
  return workflow.slice(start + 1).split(/\n  [\w-]+:/)[0]
}

test('main pushes use the dedicated runner and only manual runs select hosted Windows', () => {
  assert.match(workflow, /push:\s+branches: \[main\]/)
  assert.match(workflow, /^  workflow_dispatch:/m)
  assert.doesNotMatch(workflow, /^  pull_request(_target)?:/m)
  const build = job('build')
  assert.match(build, /github\.repository == '1764305279\/ThinkBeyond' && github\.ref == 'refs\/heads\/main' && !github\.event\.deleted/)
  assert.match(build, /runs-on: .*github\.event_name == 'workflow_dispatch' && 'windows-2025' \|\| 'thinkbeyond-windows-x64'/)
  assert.match(build, /run: .\/tools\/package-local\.ps1 -Release/)
  assert.doesNotMatch(build, /contents: write/)
  assert.match(build, /installer-version: .*steps\.desktop\.outputs\.version/)
})

test('hosted builds prepare PHP and both runners locate MySQL before service tests', () => {
  const build = job('build')
  const setup = build.indexOf('uses: shivammathur/setup-php@')
  const mysql = build.indexOf('Get-Command mysqld')
  const pack = build.indexOf('run: ./tools/package-local.ps1 -Release')
  assert.ok(setup >= 0 && setup < mysql && mysql < pack)
  assert.match(build, /if: github\.event_name == 'workflow_dispatch'\s+uses: shivammathur\/setup-php@/)
  assert.match(build.slice(setup, mysql), /php-version: '8\.6'\s+extensions: pdo_mysql, pdo_sqlite/)
  assert.match(script, /pnpm run test:service/)
})

test('Linux runs the packaged rules and publication waits for that exact artifact', () => {
  const linux = job('linux-rules')
  assert.match(linux, /needs: build/)
  assert.match(linux, /unzip -p ThinkBeyond-Admin\.zip app\/target\/release\/thinkbeyond-rules/)
  assert.match(linux, /readelf -l/)
  assert.match(linux, /decodeWater/)
  assert.doesNotMatch(linux, /cargo build/)
  const publish = job('publish')
  assert.match(publish, /needs: \[build, linux-rules\]/)
  for (const task of [publish, linux]) assert.match(task, /artifact-ids: .*needs\.build\.outputs\.artifact/)
  assert.match(publish, /contents: write/)
  const assets = [...job('build').matchAll(/^ +outputs\/(ThinkBeyond[^\s]+)$/gm)].map(m => m[1])
  assert.deepEqual(assets.sort(), [
    'ThinkBeyond-Admin.zip', 'ThinkBeyond-Multiplayer.zip', 'ThinkBeyond-Player-debug.apk',
    'ThinkBeyond-Source.zip', 'ThinkBeyond.exe', 'ThinkBeyond.html', 'ThinkBeyond.msi'
  ])
})

test('release mode requires validation and the verified MSI version', () => {
  assert.match(script, /\$Verify = \$true/)
  for (const task of ['test:browser', 'test:multiplayer', 'test:service', 'test:team', 'test:desktop', 'package']) {
    assert.ok(script.includes('pnpm run ' + task), task)
  }
  assert.match(script, /--target x86_64-unknown-linux-musl/)
  assert.match(script, /package\.cjs --universal/)
  assert.match(script, /\$productVersion -ne \$version/)
  assert.match(script, /version=\$productVersion/)
})

test('an ordinary local process cannot stamp a release', {skip: process.platform !== 'win32'}, () => {
  const result = spawnSync('pwsh', ['-NoProfile', '-File', 'tools/package-local.ps1', '-Release'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: 'false' }
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Release builds require/)
})
