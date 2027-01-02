'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {execFileSync, spawnSync} = require('node:child_process')
const {copyFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')

test('offline checks stop before publication on invalid handoff, failed gates or a dirty checkout',
  {skip: process.platform !== 'win32'}, t => {
    const cwd = mkdtempSync(join(tmpdir(), 'tb-local-publish-'))
    t.after(() => rmSync(cwd, {recursive: true, force: true}))
    const env = {PATH: process.env.PATH, PATHEXT: process.env.PATHEXT, SystemRoot: process.env.SystemRoot, TEMP: tmpdir(), TMP: tmpdir()}
    const git = (...args) => execFileSync('git', args, {cwd, env, stdio: 'pipe'})
    const write = (p, data) => writeFileSync(join(cwd, p), data)
    git('init', '-b', 'main')
    mkdirSync(join(cwd, 'tools'))
    mkdirSync(join(cwd, 'outputs/native'), {recursive: true})
    copyFileSync(join(__dirname, 'publish-local.ps1'), join(cwd, 'tools/publish-local.ps1'))
    write('.gitignore', 'outputs/\n')
    write('tools/release-gates.cjs', `
      const action = process.argv[2]
      if (process.env.GITHUB_RUN_NUMBER !== '1' || process.env.RELEASE_SHA256 !== 'a'.repeat(64)) process.exit(1)
      require('node:fs').appendFileSync('outputs/events', action + ' ')
      if (process.env.FAIL_STEP === action) process.exit(1)
    `)
    write('tools/release.cjs', "require('node:fs').appendFileSync('outputs/events', 'publish ')")
    git('add', 'tools', '.gitignore')
    git('-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'fixture')
    write('outputs/native/thinkbeyond-rules', 'fixture')
    write('outputs/SHA256SUMS.txt', 'fixture')
    const hash = 'sha256=' + 'a'.repeat(64) + '\n'
    const run = (ok, expected, extra = {}, args = ['-VerifyOnly']) => {
      write('outputs/events', '')
      const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', 'tools/publish-local.ps1', ...args],
        {cwd, env: {...env, ...extra}, encoding: 'utf8'})
      assert.equal(result.status === 0, ok, result.stderr)
      assert.equal(readFileSync(join(cwd, 'outputs/events'), 'utf8'), expected)
    }
    write('outputs/release.sha256', hash + hash)
    run(false, '')
    write('outputs/release.sha256', hash)
    run(true, 'inspect verify ')
    run(false, 'inspect ', {FAIL_STEP: 'inspect'})
    run(false, 'inspect verify ', {FAIL_STEP: 'verify'})
    run(false, '', {GITHUB_ACTIONS: 'true'})
    write('untracked.txt', 'dirty')
    run(false, '', {}, [])
  })
