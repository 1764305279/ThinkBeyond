'use strict'
const {execFileSync} = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
const shaPattern = /^[0-9a-f]{40}$/

// First known deliveries, kept stable even when an old feature branch moves or is deleted.
const milestones = [
  ['离线创作与二创', '14db4de22242'],
  ['经典小游戏', 'ad1fc08'],
  ['场景编辑器', '83e12f2'],
  ['3D 场景试玩', '2f783f857737'],
  ['桌面更新检查', 'b6930fb5c2bc'],
  ['可选服务与管理后台', 'e785311'],
  ['移动端方向与动作键', 'b98ea9e6af45'],
  ['本地双人对战', '91ef8b024'],
  ['模型编辑器', '3ad9a6d1f']
]

function describe() {
  const local = {channel:'local',sha:null,revision:null,features:[]}
  const channel = process.env.THINKBEYOND_CHANNEL || 'local'
  if (!['develop','main','local'].includes(channel)) throw Error('Invalid build channel')
  if (!fs.existsSync(path.join(root,'.git'))) {
    const snapshot = path.join(__dirname,'version.json')
    if (fs.existsSync(snapshot)) return JSON.parse(fs.readFileSync(snapshot,'utf8'))
    if (channel !== 'local') throw Error('Missing build identity')
    return local
  }
  let sha
  try { sha = git('rev-parse','HEAD') } catch {
    if (channel !== 'local') throw Error('Git is required for a shared build')
    return local
  }
  if (!shaPattern.test(sha)) throw Error('Invalid build identity')
  if (channel !== 'local' && (process.env.GITHUB_SHA !== sha || process.env.GITHUB_REF !== 'refs/heads/'+channel)) {
    throw Error('Shared builds must match the checked-out channel head')
  }
  const complete = git('rev-parse','--is-shallow-repository') === 'false'
  if (!complete && channel !== 'local') throw Error('Shared builds require complete Git history')
  const revision = complete ? Number(git('rev-list','--count','HEAD')) : null
  const dirty = !!git('status','--porcelain','--untracked-files=normal')
  if (channel !== 'local' && dirty) throw Error('Uncommitted files in shared build')
  const features = []
  if (complete) {
    const history = git('rev-list','HEAD').split(/\r?\n/)
    for (const [name,commit] of milestones) features.push([name,history.some(id=>id.startsWith(commit))])
  }
  return {channel,sha,revision,dirty,features}
}

// Take the snapshot from the built page, not from a second moving Git checkout.
function snapshot(html) {
  const match = String(html).match(/<script type="application\/json" id="buildInfo">([^<]+)<\/script>/)
  if (!match) throw Error('Missing version data')
  return JSON.parse(match[1])
}
function status() {
  const build = describe()
  const target = git('rev-parse','--verify','refs/remotes/origin/develop')
  const heads = git('for-each-ref','--format=%(refname:strip=3)','refs/remotes/origin').split(/\r?\n/)
  console.log('origin/develop · r'+git('rev-list','--count',target)+' · '+target.slice(0,12))
  console.log('本地 '+build.sha.slice(0,12)+(build.dirty?' · 含未提交修改':''))
  for(const branch of heads.filter(b=>b!=='HEAD' && b!=='develop')){
    const [behind,ahead] = git('rev-list','--left-right','--count',target+'...refs/remotes/origin/'+branch).split(/\s+/).map(Number)
    console.log((ahead?'待集成':'已包含')+'  '+branch+'  待合入 '+ahead+'  缺少体验版提交 '+behind)
  }
}
if (require.main === module) {
  if(process.argv[2]==='status') status()
  else console.log(JSON.stringify(describe(),null,2))
}
module.exports = {describe,snapshot}
