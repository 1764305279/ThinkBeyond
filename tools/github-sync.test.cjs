'use strict'

const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const test = require('node:test')

// All tests use disposable repositories. Disable network transports, user hooks and credentials.
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ThinkBeyond sync '))
  t.after(() => fs.rmSync(root, {recursive: true, force: true, maxRetries: 3}))
  const env = {...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(root, 'empty.gitconfig'),
    GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0'}
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT']) {
    delete env[key]
  }
  const repo = path.join(root, 'project')
  const remote = path.join(root, 'remote.git')
  const url = pathToFileURL(remote).href
  const tool = path.join(root, 'sync.cjs')
  const source = fs.readFileSync(path.join(__dirname, 'github-sync.cjs'), 'utf8')
  fs.writeFileSync(tool, source.replace('https://github.com/1764305279/ThinkBeyond.git', url))
  function run(cmd, args, cwd = repo, status = 0) {
    const r = spawnSync(cmd, args, {cwd, env, encoding: 'utf8', windowsHide: true})
    assert.equal(r.status, status, r.stderr)
    return (r.stdout + r.stderr).trim()
  }
  const git = (...args) => run('git', args)
  const sync = (cmd, status) => run(process.execPath, [tool, cmd], repo, status)
  const commit = (name, contents, ...options) => {
    fs.writeFileSync(path.join(repo, name), contents)
    git('add', '--', name)
    return git(...options, 'commit', '-qm', 'test fixture')
  }
  run('git', ['init', '-q', '--bare', '-b', 'main', remote], root)
  run('git', ['init', '-q', '-b', 'main', repo], root)
  git('config', 'user.name', 'Fixture')
  git('config', 'user.email', 'fixture@example.invalid')
  git('remote', 'add', 'origin', url)
  return {repo, root, remote, git, sync, commit, run}
}

test('new branches, linked worktrees, fast-forward merges and unstaged edits', t => {
  const {repo, root, remote, git, sync, commit, run} = fixture(t)
  sync('install')
  sync('install')
  fs.writeFileSync(path.join(repo, 'draft.txt'), 'unfinished')
  assert.match(commit('file.txt', 'one'), /GitHub.*main/)
  assert.equal(git('rev-parse', 'HEAD'), git('-C', remote, 'rev-parse', 'main'))
  assert.equal(git('status', '--porcelain'), '?? draft.txt')
  assert.equal(git('rev-parse', '--abbrev-ref', '@{u}'), 'origin/main')
  const tree = path.join(root, 'feature')
  git('worktree', 'add', '-q', '-b', 'feat/check', tree)
  fs.writeFileSync(path.join(tree, 'file.txt'), 'two')
  assert.match(run('git', ['commit', '-qam', 'linked tree'], tree), /GitHub.*feat\/check/)
  assert.equal(git('-C', tree, 'rev-parse', '--abbrev-ref', '@{u}'), 'origin/feat/check')
  assert.notEqual(git('-C', remote, 'rev-parse', 'main'), git('rev-parse', 'feat/check'))
  git('merge', '--ff-only', 'feat/check')
  assert.equal(git('-C', remote, 'rev-parse', 'main'), git('rev-parse', 'feat/check'))
})

test('one-off opt-out, changed destination, retry and detached HEAD', t => {
  const {remote, git, sync, commit} = fixture(t)
  sync('install')
  commit('file.txt', 'one', '-c', 'thinkbeyond.autoPush=false')
  assert.equal(git('-C', remote, 'branch', '--list'), '')
  git('remote', 'set-url', '--add', '--push', 'origin', 'file:///unapproved.git')
  assert.match(commit('file.txt', 'two'), /origin 地址/)
  assert.equal(git('-C', remote, 'branch', '--list'), '')
  git('config', '--unset-all', 'remote.origin.pushurl')
  sync('push')
  const tip = git('rev-parse', 'HEAD')
  assert.equal(git('-C', remote, 'rev-parse', 'main'), tip)
  git('switch', '-q', '--detach')
  assert.match(commit('file.txt', 'three'), /未检出/)
  assert.equal(git('-C', remote, 'rev-parse', 'main'), tip)
})

test('offline commits are recovered by retry or by the next commit on the same branch', t => {
  const {remote, git, sync, commit} = fixture(t)
  sync('install')
  const offline = remote + '.offline'
  fs.renameSync(remote, offline)
  assert.match(commit('file.txt', 'one'), /本地提交保留/)
  fs.renameSync(offline, remote)
  git('hook', 'run', 'post-commit')
  assert.equal(git('-C', remote, 'rev-parse', 'main'), git('rev-parse', 'HEAD'))
  fs.renameSync(remote, offline)
  assert.match(commit('file.txt', 'two'), /本地提交保留/)
  fs.renameSync(offline, remote)
  commit('file.txt', 'three')
  assert.equal(git('-C', remote, 'rev-list', '--count', 'main'), '3')
})

test('sensitive history, removed files and generated output stay local', t => {
  const {git, sync, commit, remote} = fixture(t)
  sync('install')
  commit('base.txt', 'base')
  const tip = git('rev-parse', 'HEAD')
  assert.match(commit('HANDOFF.md', 'not for upload'), /本机文件/)
  git('rm', '-q', 'HANDOFF.md')
  assert.match(git('commit', '-qm', 'remove handoff'), /本机文件/)
  assert.equal(git('-C', remote, 'rev-parse', 'main'), tip)
  git('switch', '-qc', 'other', tip)
  const placeholder = 'ghp_' + 'X'.repeat(36)
  const output = commit('example.txt', placeholder)
  assert.match(output, /疑似密钥/)
  assert.ok(!output.includes(placeholder))
  assert.equal(git('-C', remote, 'branch', '--list', 'other'), '')
  git('switch', '-qc', 'generated', tip)
  assert.match(commit('.env.local', 'fixture'), /本机文件/)
  assert.equal(git('-C', remote, 'branch', '--list', 'generated'), '')
})

test('existing hooks are preserved and divergent updates cannot overwrite remote history', t => {
  const {repo, git, sync, commit, remote} = fixture(t)
  const hook = path.join(repo, '.git/hooks/post-merge')
  fs.mkdirSync(path.dirname(hook), {recursive: true})
  fs.writeFileSync(hook, 'existing')
  assert.match(sync('install', 1), /post-merge/)
  assert.equal(fs.readFileSync(hook, 'utf8'), 'existing')
  assert.equal(fs.existsSync(path.join(repo, '.git/hooks/post-commit')), false)
  fs.unlinkSync(hook)
  sync('install')
  commit('base.txt', 'base')
  const base = git('rev-parse', 'HEAD')
  commit('base.txt', 'advanced')
  const tip = git('rev-parse', 'HEAD')
  git('switch', '-q', '-c', 'diverged', base)
  git('branch', '-m', 'main', 'original')
  git('branch', '-m', 'main')
  assert.match(commit('base.txt', 'different'), /拒绝更新/)
  assert.equal(git('-C', remote, 'rev-parse', 'main'), tip)
  assert.notEqual(git('rev-parse', 'HEAD'), tip)
})
