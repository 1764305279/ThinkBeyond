'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {spawnSync} = require('node:child_process')

const script = join(__dirname, 'package-local.ps1')
const source = readFileSync(script, 'utf8')
test('local release builds bind both clients to main and require every gate before handoff', () => {
  const steps = ['Assert-Checkout $commit', 'git rev-list --count HEAD', '$env:GITHUB_RUN_NUMBER = $revision',
    'install --frozen-lockfile', 'pnpm.cmd test', 'node work/android.cjs', 'apksigner.bat" verify',
    'zipalign.exe" -c', 'aapt.exe" dump badging', 'run test:browser', 'run test:multiplayer', 'run test:service',
    'run test:team', 'run test:desktop', 'run package', 'release-gates.cjs windows',
    'server/php/package.cjs --universal', 'run desktop:build', 'bundle/nsis/ThinkBeyond_', 'assets.get',
    'release-gates.cjs prepare', 'release-gates.cjs verify', 'Assert-Checkout $commit', '-Destination $receipt']
  let previous = -1
  for (const step of steps) {
    const index = source.indexOf(step, previous + 1)
    assert.ok(index > previous, step)
    previous = index
  }
  assert.doesNotMatch(source, /upload-release|\.msi\b|gh release|workflow_dispatch/i)
  const snippets = [...source.matchAll(/node -e @'\r?\n([\s\S]*?)\r?\n'@/g)]
  assert.equal(snippets.length, 2)
  for (const [,snippet] of snippets) assert.doesNotThrow(() => new Function(snippet))
})

test('local packaging rejects a hosted run before touching any artifacts', {skip:process.platform !== 'win32'}, () => {
  const result = spawnSync('pwsh', ['-NoProfile','-NonInteractive','-File',script], {
    env:{...process.env, GITHUB_ACTIONS:'true'}, encoding:'utf8', timeout:15000
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Build locally on Windows x64/)
})
