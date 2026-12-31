#!/usr/bin/env node
'use strict'

// Use only the local, already fetched snapshot. Never change refs or working files.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const {spawnSync} = require('node:child_process')

// Git shell aliases in a linked tree export that tree's repository and index.
// Let every status subprocess discover the index belonging to its own cwd.
const worktreeEnv = {...process.env}
for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX']) {
  delete worktreeEnv[key]
}

function git(args, options = {}) {
  const result = spawnSync('git', ['--no-optional-locks', ...args], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: 120000, ...options
  })
  // A failed Git command may contain a private path or destination.
  if (result.status !== 0) throw Error('Git 检查失败，请核对工作树、完整历史和 Git 版本（' + args[0] + '）')
  return result.stdout.replace(/\n$/, '')
}

function snapshot() {
  const local = new Map()
  const remote = new Map()
  const data = git(['for-each-ref', '--format=%(refname)%09%(objectname)%09%(upstream)%09%(symref)',
    'refs/heads/', 'refs/remotes/origin/'])
  for (const row of data.split('\n')) {
    const [ref, oid, upstream, symbolic] = row.split('\t')
    if (symbolic) continue
    if (ref.startsWith('refs/heads/')) {
      const name = ref.slice('refs/heads/'.length)
      local.set(name, {name, oid, upstream})
    } else if (ref.startsWith('refs/remotes/origin/')) {
      remote.set(ref.slice('refs/remotes/origin/'.length), oid)
    }
  }
  for (const b of local.values()) b.remote = remote.get(b.name)
  return local
}

function tracking(b) {
  const reasons = []
  if (b.upstream && b.upstream !== 'refs/remotes/origin/' + b.name) reasons.push('跟踪错配')
  if (!b.upstream && b.remote) reasons.push('未设置同名上游')
  if (b.upstream && !b.remote) reasons.push('同名远端缺失')
  if (b.remote && b.remote !== b.oid) {
    const [a, d] = git(['rev-list', '--left-right', '--count', b.oid + '...' + b.remote]).split(/\s+/).map(Number)
    reasons.push((a && d ? '分叉' : a ? '本地领先' : '本地落后') + '（本地独有 ' + a + '，远端独有 ' + d + '）')
  }
  return reasons
}

function worktrees() {
  return git(['worktree', 'list', '--porcelain', '-z']).split('\0\0').filter(Boolean).map(record => {
    const fields = record.split('\0')
    const branch = fields.find(f => f.startsWith('branch refs/heads/'))
    return {dir: fields[0].slice('worktree '.length), name: branch?.slice('branch refs/heads/'.length),
      locked: fields.some(f => f === 'locked' || f.startsWith('locked '))}
  })
}

function inspect(w, owners) {
  const flags = []
  if (w.locked) flags.push('工作树已锁定')
  if (!fs.existsSync(w.dir)) return [...flags, '目录缺失']
  try {
    let dir = path.join(w.dir, '.git')
    if (fs.statSync(dir).isFile()) {
      const line = fs.readFileSync(dir, 'utf8').trim()
      if (!line.startsWith('gitdir: ')) return [...flags, '无法定位 Git 目录']
      dir = path.resolve(w.dir, line.slice(8))
    }
    for (const [file, text] of [['MERGE_HEAD', '合并中'], ['rebase-merge', '变基中'], ['rebase-apply', '变基或补丁中'],
      ['CHERRY_PICK_HEAD', '拣选中'], ['REVERT_HEAD', '回退中'], ['sequencer', '序列操作中'], ['index.lock', '索引已锁定']]) {
      if (fs.existsSync(path.join(dir, file))) flags.push(text)
    }
    const changes = git(['status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=normal'],
      {cwd: w.dir, env: worktreeEnv})
    if (changes) flags.push('未提交')
    if (owners) {
      for (const item of changes.split('\0')) {
        if (!item || item.startsWith('?? ')) continue
        const file = item.slice(3)
        if (hidden(file)) continue
        if (!owners.has(file)) owners.set(file, new Set())
        owners.get(file).add(w.name || '分离 HEAD')
      }
    }
  } catch {
    flags.push('无法检查工作树')
  }
  return flags
}

function pending(local, target) {
  const names = git(['for-each-ref', '--no-merged=' + target.oid, '--format=%(refname:strip=2)', 'refs/heads/'])
  return names ? names.split('\n').map(n => local.get(n)) : []
}

function status(local, main) {
  const open = pending(local, main)
  const tips = open.length ? git(['merge-base', '--independent', ...new Set(open.map(b => b.oid))]).split('\n') : []
  const warnings = [...local.values()].map(b => [b.name, tracking(b)]).filter(([, reasons]) => reasons.length)
  const trees = worktrees()
  const owners = new Map()
  const items = trees.map(w => [w.name || '分离 HEAD', inspect(w, owners)]).filter(([, flags]) => flags.length)
  console.log('本地分支 ' + local.size + '，未合入 ' + open.length + '，末端 ' + tips.length +
    '（按提交去重），工作树 ' + trees.length + '，需检查 ' + items.length)
  const count = term => warnings.filter(([, reasons]) => reasons.some(r => r.startsWith(term))).length
  console.log('跟踪错配 ' + count('跟踪错配') + '，分叉 ' + count('分叉'))
  for (const [name, flags] of [...warnings, ...items]) console.log(name + '  ' + flags.join('，'))
  const shared = [...owners].filter(([, names]) => names.size > 1).sort((a, b) => b[1].size - a[1].size)
  console.log('多处正在改动的已跟踪文件 ' + shared.length + '（最多显示 10 项）')
  for (const [file, names] of shared.slice(0, 10)) console.log(file + '  ' + [...names].join('、'))
  if (tips.length) console.log('优先核对 ' + open.filter(b => tips.includes(b.oid)).map(b => b.name).join('、'))
}

function hidden(file) {
  return /(^|\/)(?:\.|credentials|secrets?|logs?|target|outputs|node_modules|HANDOFF\.md)|\.(?:pem|key|sqlite|db|log)$|[\x00-\x1f\x7f]/i.test(file)
}

// Merge only committed trees. Isolate the generated objects, including conflict blobs.
function preview(target, topics) {
  if (!topics.length) return []
  const objects = git(['rev-parse', '--path-format=absolute', '--git-path', 'objects'])
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ThinkBeyond-merge-'))
  try {
    const env = {...process.env, GIT_OBJECT_DIRECTORY: temp,
      GIT_ALTERNATE_OBJECT_DIRECTORIES: [JSON.stringify(objects), process.env.GIT_ALTERNATE_OBJECT_DIRECTORIES]
        .filter(Boolean).join(path.delimiter)}
    const input = topics.map(b => target.oid + ' ' + b.oid + '\n').join('')
    const output = git(['merge-tree', '--write-tree', '--stdin', '--name-only', '--no-messages', '-z'], {input, env})
    const records = output.split('\0\0')
    if (records.pop() !== '' || records.length !== topics.length) throw Error('无法核对合并预演结果')
    return records.map((record, i) => {
      const [ok, tree, ...paths] = record.split('\0')
      if (!['0', '1'].includes(ok) || tree.length !== target.oid.length) throw Error('合并预演结果不完整')
      const files = paths.map(p => hidden(p) ? '（路径已隐藏）' : p)
      return {name: topics[i].name, conflict: ok === '0', files}
    })
  } finally {
    fs.rmSync(temp, {recursive: true, force: true, maxRetries: 3})
  }
}

function scan(local, target) {
  const results = preview(target, pending(local, target))
  const conflicts = results.filter(r => r.conflict)
  console.log('逐条对比已提交版本 ' + target.name + '，冲突 ' + conflicts.length + '，可自动合并 ' + (results.length - conflicts.length))
  const counts = new Map()
  for (const row of conflicts) {
    console.log(row.name + '  冲突文件 ' + row.files.length)
    for (const file of row.files) counts.set(file, (counts.get(file) || 0) + 1)
  }
  for (const [file, n] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(n + '  ' + file)
}

function check(main, target, topic) {
  const reasons = []
  if (!main.remote || main.oid !== main.remote) reasons.push('主线未同步，请先核对 origin/main')
  const trees = worktrees()
  for (const b of new Set([main, target, topic])) {
    const issues = tracking(b)
    if (b === target || b === topic) {
      for (const w of trees.filter(w => w.name === b.name)) issues.push(...inspect(w))
    }
    if (issues.length) reasons.push(b.name + ' ' + issues.join('，'))
  }
  if (git(['rev-list', '--max-count=1', target.oid + '..' + main.oid])) reasons.push('目标未包含最新主线')
  if (!git(['rev-list', '--max-count=1', target.oid + '..' + topic.oid])) reasons.push('目标已包含该提交')
  if (!reasons.length) {
    const [result] = preview(target, [topic])
    if (result.conflict) reasons.push('合并冲突 ' + result.files.join('、'))
  }
  const now = snapshot()
  for (const b of new Set([main, target, topic])) {
    const current = now.get(b.name)
    if (!current || current.oid !== b.oid || current.remote !== b.remote || current.upstream !== b.upstream) {
      reasons.push('检查期间引用已变动，请重新检查')
      break
    }
  }
  if (reasons.length) {
    console.log(reasons.join('\n'))
    process.exitCode = 1
    return
  }
  console.log('预检通过 ' + topic.name + ' ' + topic.oid.slice(0, 12) + ' → ' + target.name + ' ' + target.oid.slice(0, 12))
}

// Pin one inspected copy outside the worktrees, as the sync hooks do.
function install() {
  const key = 'alias.tb-branches'
  const command = '!node "$(git rev-parse --path-format=absolute --git-common-dir)/thinkbeyond/branch-check.cjs"'
  const existing = spawnSync('git', ['config', '--get-all', key], {encoding: 'utf8', windowsHide: true})
  if (existing.status !== 1 && (existing.status !== 0 || existing.stdout.trimEnd() !== command)) {
    throw Error('已有其他同名别名或配置不可读，已停止安装')
  }
  const dir = path.join(git(['rev-parse', '--path-format=absolute', '--git-common-dir']), 'thinkbeyond')
  const file = path.join(dir, 'branch-check.cjs')
  const source = fs.readFileSync(__filename)
  fs.mkdirSync(dir, {recursive: true})
  if (fs.lstatSync(dir).isSymbolicLink()) throw Error('安装目录是链接，已停止安装')
  if (fs.existsSync(file)) {
    if (fs.lstatSync(file).isSymbolicLink() || !fs.readFileSync(file).equals(source)) {
      throw Error('已安装版本不同，保留原文件，请核对后再升级')
    }
  } else fs.writeFileSync(file, source, {flag: 'wx'})
  if (existing.status === 1) git(['config', '--local', key, command])
  console.log('已安装 git tb-branches，仅作用于本仓库及关联工作树')
}

function run([command = 'status', ...args]) {
  if (command === 'install' && !args.length) return install()
  if (!((command === 'status' && !args.length) || (command === 'scan' && args.length <= 1) ||
    (command === 'check' && args.length === 2))) throw Error('用法 node tools/branch-check.cjs status | scan [目标] | check 目标 来源 | install')
  if (git(['rev-parse', '--is-shallow-repository']) !== 'false') throw Error('请先补全仓库历史')
  const local = snapshot()
  const main = local.get('main')
  const target = local.get(args[0] || 'main')
  const topic = local.get(args[1])
  if (!main || !target || (command === 'check' && !topic)) throw Error('请指定存在的本地分支，必须有 main')
  if (target === topic) throw Error('来源与目标必须不同')
  console.log('本地快照 main ' + main.oid.slice(0, 12) + '，远端以最近一次 fetch 为准')
  if (command === 'status') status(local, main)
  if (command === 'scan') scan(local, target)
  if (command === 'check') check(main, target, topic)
}

try {
  run(process.argv.slice(2))
} catch (e) {
  console.error(e.code || e instanceof TypeError ? '检查未完成，请核对工作树和临时目录' : e.message)
  process.exitCode = 2
}
