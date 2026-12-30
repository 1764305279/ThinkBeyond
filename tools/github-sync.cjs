#!/usr/bin/env node
// ThinkBeyond GitHub sync hook v1
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')

const destination = 'https://github.com/1764305279/ThinkBeyond.git'
const events = ['post-commit', 'post-merge']
const setting = 'thinkbeyond.autoPush'
const hook = path.basename(__filename)
const env = {...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never'}

function git(args, input, optional = false) {
  const result = spawnSync('git', args, {
    env, input, encoding: 'utf8', windowsHide: true,
    maxBuffer: 64 * 1024 * 1024, timeout: 90000
  })
  if (optional && result.status === 1) return ''
  if (result.status !== 0) {
    // Git errors can include remote URLs and credentials. Report only the category.
    const message = result.stderr || ''
    if (/non-fast-forward|fetch first|stale info|rejected/i.test(message)) {
      throw Error('远端拒绝更新，请抓取并核对分支差异，禁止强推')
    }
    if (/authentication|credential|could not read username|permission denied|repository not found|403/i.test(message)) {
      throw Error('请检查 GitHub 登录状态和仓库权限')
    }
    throw Error('git ' + args[0] + ' 失败，请检查网络、Git 版本和仓库状态')
  }
  return result.stdout.trimEnd()
}

function checkDestination() {
  const read = git(['remote', 'get-url', '--all', 'origin'])
  const write = git(['remote', 'get-url', '--push', '--all', 'origin'])
  const mirror = git(['config', '--bool', '--get', 'remote.origin.mirror'], undefined, true)
  if (read !== destination || write !== destination || mirror === 'true') {
    throw Error('origin 地址、推送目标或镜像设置不符合本项目配置')
  }
}

function install() {
  checkDestination()
  if (git(['config', '--get', 'core.hooksPath'], undefined, true)) {
    throw Error('已设置自定义 hooksPath，请先核对已有钩子')
  }
  const dir = git(['rev-parse', '--path-format=absolute', '--git-path', 'hooks'])
  const files = events.map(name => path.join(dir, name))
  const source = fs.readFileSync(__filename)
  // Never overwrite a different hook or depend on code from the checked-out branch.
  for (const file of files) {
    if (fs.existsSync(file) && !fs.readFileSync(file).equals(source)) {
      throw Error('已有不同的 ' + path.basename(file) + '，已停止安装')
    }
  }
  fs.mkdirSync(dir, {recursive: true})
  for (const file of files) {
    if (!fs.existsSync(file)) fs.writeFileSync(file, source, {mode: 0o755, flag: 'wx'})
  }
  git(['config', '--local', setting, 'true'])
  console.log('ThinkBeyond 已启用本仓库及关联工作树的 GitHub 同步')
}

function checkOutgoing(oid) {
  // Check all outgoing commits, including files later removed or renamed.
  const range = [oid, '--not', '--remotes=origin']
  const names = git(['log', '--format=', '--name-only', '--root', '-m', '--no-renames', '-z', ...range])
  const local = /(^|\/)(?:\.env(?:\..*)?|\.npmrc|\.netrc|\.ssh|\.aws|\.git-credentials|\.pypirc|\.codex|id_(?:rsa|ed25519|ecdsa|dsa)|credentials(?:\..*)?|secrets?(?:\..*)?|HANDOFF\.md|outputs|\.worktrees|var|target|dist|node_modules|__pycache__|\.venv|\.cache|coverage|logs?)(?:$|\/)|\.(?:key|pfx|pem|p12|kdbx|log|sqlite\d*|db|bundle)(?:$|-)/i
  const generated = /^(?:desktop\/src-tauri\/(?:icons\/icon\.ico|gen\/)|work\/(?:tmp\/|shots\/|verified-unpack\/|print-images\/|ThinkBeyond\.html$))/
  if (names.split('\0').some(file => local.test(file) || generated.test(file))) {
    throw Error('待推送历史包含本机文件、凭据文件或生成物，请核对提交范围')
  }

  const ids = git(['rev-list', '--objects', '--no-object-names', ...range])
  if (!ids) return
  const data = git(['cat-file', '--batch'], ids + '\n')
  const secret = /-----BEGIN (?:[A-Z0-9 -]+ )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{32,}|github_pat_[A-Za-z0-9_]{30,}|sk-[\w-]{20,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{30,}|xox[baprs]-[\w-]{14,}|eyJ[\w-]{8,}\.[\w-]{12,}\.[\w-]{10,})/
  const embedded = /\b(?:https?|ssh|git|postgres|mongodb|mysql|rediss?):\/\/[^/\s:@]+:[^/\s@]{3,}@|\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token)["']?\s*[:=]\s*["'][\w./+=-]{16,}["']|\bBearer\s+[\w=-]{20,}/i
  if (secret.test(data) || embedded.test(data)) {
    throw Error('待推送历史含疑似密钥，请先检查，勿输出原文')
  }
}

function push() {
  const ref = git(['symbolic-ref', '-q', 'HEAD'], undefined, true)
  if (!ref.startsWith('refs/heads/')) throw Error('当前未检出本地分支')
  checkDestination()
  const oid = git(['rev-parse', '--verify', ref])
  checkOutgoing(oid)
  // Pin the checked commit even if another Git process advances the branch.
  git(['push', '--porcelain', '--no-follow-tags', '--recurse-submodules=no', 'origin', oid + ':' + ref])
  const remote = git(['ls-remote', '--refs', 'origin', ref])
  if (remote !== oid + '\t' + ref) throw Error('远端提交号与本次提交不一致')
  const branch = ref.slice('refs/heads/'.length)
  const upstream = git(['for-each-ref', '--format=%(upstream)', ref])
  if (!upstream) git(['branch', '--set-upstream-to=origin/' + branch, '--', branch])
  console.log('ThinkBeyond 已确认 GitHub 同步 ' + branch + ' ' + oid.slice(0, 8))
}

try {
  if (events.includes(hook)) {
    const enabled = git(['config', '--bool', '--get', setting], undefined, true)
    if (enabled === 'true' && !(hook === 'post-merge' && process.argv[2] === '1')) push()
  } else if (process.argv[2] === 'install') {
    install()
  } else if (process.argv[2] === 'push') {
    push()
  } else {
    throw Error('用法：node tools/github-sync.cjs install 或 node tools/github-sync.cjs push')
  }
} catch (error) {
  const reason = error.code ? '无法读写本地钩子文件' : error.message
  console.error('ThinkBeyond 同步未确认，' + reason + '。本地提交保留。')
  process.exitCode = 1
}
