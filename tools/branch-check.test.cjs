'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {spawnSync} = require('node:child_process')

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ThinkBeyond branches '))
  t.after(() => fs.rmSync(cwd, {recursive: true, force: true, maxRetries: 3}))
  const env = {...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(cwd, 'empty.config'),
    GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0'}
  for (const k of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_CONFIG_PARAMETERS',
    'GIT_WORK_TREE', 'GIT_CONFIG_COUNT', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES']) delete env[k]
  function run(command, args, status = 0) {
    const r = spawnSync(command, args, {cwd, env, encoding: 'utf8', windowsHide: true})
    assert.equal(r.status, status, r.stdout + r.stderr)
    return (r.stdout + r.stderr).trim()
  }
  const git = (...args) => run('git', args)
  const cli = (code, ...args) => run(process.execPath, [path.join(__dirname, 'branch-check.cjs'), ...args], code)
  const write = (name, data) => fs.writeFileSync(path.join(cwd, name), data)
  const commit = (name, value) => {
    write(name, value)
    git('add', '--', name)
    git('commit', '-qm', 'fixture')
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Fixture')
  git('config', 'user.email', 'fixture@example.invalid')
  git('remote', 'add', 'origin', '../unused.git')
  commit('shared.js', 'initial\n')
  git('update-ref', 'refs/remotes/origin/main', 'main')
  git('branch', '-u', 'origin/main', 'main')
  return {git, cli, write, commit, cwd}
}

test('distinguish an incorrect upstream from true divergence and group ancestors', t => {
  const {git, cli, commit} = fixture(t)
  git('switch', '-qc', 'feat/one', '--track', 'origin/main')
  commit('topic.js', 'one')
  git('update-ref', 'refs/remotes/origin/feat/one', 'HEAD')
  git('switch', '-qc', 'feat/two')
  commit('topic.js', 'two')
  git('switch', '-q', 'main')
  commit('base.js', 'new')
  git('update-ref', 'refs/remotes/origin/main', 'main')
  git('update-ref', 'refs/remotes/origin/feat/two', 'main')
  git('branch', '-u', 'origin/feat/two', 'feat/two')
  const status = cli(0, 'status')
  assert.match(status, /跟踪错配 1/)
  assert.match(status, /分叉 1/)
  assert.match(status, /未合入 2.*末端 1/)
  assert.match(status, /feat\/two.*本地独有 2.*远端独有 1/)
  assert.match(cli(1, 'check', 'main', 'feat/one'), /跟踪错配/)
  assert.match(cli(1, 'check', 'main', 'feat/two'), /分叉/)
  assert.equal(git('rev-parse', '--abbrev-ref', 'feat/one@{u}'), 'origin/main')
})

test('scan previews actual conflicts without touching indexes, refs or object store', t => {
  const {git, cli, commit, cwd} = fixture(t)
  git('switch', '-qc', 'feat/left')
  commit('shared.js', 'left\n')
  git('switch', '-q', 'main')
  commit('shared.js', 'right\n')
  git('update-ref', 'refs/remotes/origin/main', 'main')
  git('switch', '-qc', 'feat/add')
  commit('added.js', 'other')
  const snapshot = () => [git('show-ref'), git('ls-files', '-s'),
    fs.readdirSync(path.join(cwd, '.git/objects'), {recursive: true}).sort()]
  const before = snapshot()
  const report = cli(0, 'scan')
  assert.match(report, /冲突 1.*可自动合并 1/)
  assert.match(report, /shared\.js/)
  assert.match(cli(1, 'check', 'main', 'feat/left'), /冲突.*shared\.js/)
  assert.match(cli(0, 'check', 'main', 'feat/add'), /预检通过/)
  assert.deepEqual(snapshot(), before)
  assert.equal(git('status', '--porcelain'), '')
})

test('do not bless unfinished merges, even with all conflicts resolved, or leak untracked names', t => {
  const {git, cli, commit, write} = fixture(t)
  git('switch', '-qc', 'feat/add')
  commit('added.js', 'other')
  git('switch', '-q', 'main')
  git('worktree', 'add', '-qb', 'integration/test', 'linked tree', 'main')
  git('-C', 'linked tree', 'merge', '--no-commit', '--no-ff', 'feat/add')
  write('private-fixture.tmp', 'fictional draft')
  write('shared.js', 'first edit')
  write('linked tree/shared.js', 'second edit')
  const report = cli(0)
  assert.match(report, /integration\/test.*合并中/)
  assert.match(report, /shared\.js.*main.*integration\/test/)
  assert.doesNotMatch(report, /private-fixture|fictional draft/)
  assert.match(cli(1, 'check', 'integration/test', 'feat/add'), /合并中/)
  assert.match(cli(1, 'check', 'main', 'feat/add'), /未提交/)
  assert.equal(git('-C', 'linked tree', 'rev-parse', 'MERGE_HEAD'), git('rev-parse', 'feat/add'))
})

test('reject nonexistent or ambiguous inputs and stale targets', t => {
  const {git, cli, commit} = fixture(t)
  git('branch', 'integration/old')
  git('branch', 'feat/old')
  commit('later.js', 'later')
  assert.match(cli(1, 'check', 'main', 'feat/old'), /主线未同步/)
  git('update-ref', 'refs/remotes/origin/main', 'main')
  assert.match(cli(1, 'check', 'integration/old', 'feat/old'), /未包含最新主线/)
  assert.match(cli(1, 'check', 'main', 'feat/old'), /已包含/)
  assert.match(cli(2, 'check', 'main', '--help'), /本地分支/)
  assert.match(cli(2, 'check', 'main', 'main'), /不同/)
  assert.match(cli(2, 'unknown'), /用法/)
})

test('installation serves every worktree, preserves existing aliases and refuses changed copies', t => {
  const {git, cli, write, commit} = fixture(t)
  git('config', 'alias.tb-branches', 'status')
  assert.match(cli(2, 'install'), /同名别名/)
  assert.equal(git('config', '--get', 'alias.tb-branches'), 'status')
  git('config', '--unset', 'alias.tb-branches')
  cli(0, 'install')
  cli(0, 'install')
  commit('new.js', 'main has an additional file')
  git('update-ref', 'refs/remotes/origin/main', 'main')
  write('.git/info/exclude', '/linked tree/\n')
  git('worktree', 'add', '-qb', 'feat/check', 'linked tree', 'main')
  write('linked tree/shared.js', 'linked topic edited only')
  git('-C', 'linked tree', 'commit', '-qam', 'linked edit')
  assert.match(git('-C', 'linked tree', 'tb-branches', 'status'), /工作树 2/)
  assert.match(git('-C', 'linked tree', 'tb-branches', 'check', 'main', 'feat/check'), /预检通过/)
  write('.git/thinkbeyond/branch-check.cjs', 'fixture')
  assert.match(cli(2, 'install'), /保留原文件/)
})
