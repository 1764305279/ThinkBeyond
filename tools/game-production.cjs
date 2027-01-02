'use strict'
// Development evidence only. Never load this file or a review into a player build.
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')

const stages = ['G0', 'G1', 'G2', 'G3', 'G4', 'G5']
const formats = ['template', 'scene2d', 'scene3d']
const options = ['story', 'service', 'touch', 'phone', 'windows', 'character']

function requireFields(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) {
    throw new Error(label + ' 的字段应为 ' + keys.join(', '))
  }
}

function scopeOf(input) {
  const keys = ['project', 'revision', 'engine', 'assets', 'goal', 'format', 'features', 'remix']
  requireFields(input, keys, '制作单')
  for (const key of ['project', 'engine', 'assets', 'goal']) {
    if (typeof input[key] !== 'string' || !input[key].trim()) throw new Error('请填写 ' + key)
  }
  if (!Number.isSafeInteger(input.revision) || input.revision < 1) throw new Error('revision 应为正整数')
  if (typeof input.remix !== 'boolean') throw new Error('请明确 remix 是否允许二创')
  if (!formats.includes(input.format)) throw new Error('未知 format，支持 ' + formats.join(', '))
  const f = input.features
  if (!Array.isArray(f) || f.some(x => !options.includes(x)) || new Set(f).size !== f.length) {
    throw new Error('features 应为不重复的选项，支持 ' + options.join(', '))
  }
  if (f.includes('character') && input.format !== 'scene3d') {
    throw new Error('三维角色检查 character 仅适用于 scene3d')
  }
  return Object.fromEntries(keys.map(k => [k, k === 'features' ? [...f].sort() : input[k]]))
}

function plan(input) {
  const scope = scopeOf(input)
  const has = feature => scope.features.includes(feature)
  const checks = {}
  function add(stage, role, id, expect) {
    checks[id] = {stage, skill: 'tb-' + role, expect, status: 'pending', evidence: ''}
  }
  add('G0', 'production', 'scope', '核对交付目标、工作树能力、版本、目标设备、风险和回退点')
  add('G0', 'brief', 'intent', '显式、继承、推荐、冲突和不支持项已逐项核对')
  add('G1', 'gameplay', 'loop', '事件表覆盖一次选择、成功、失败、恢复和终局锁定')
  add('G1', 'level', 'route', '最短合法路线与误操作路线可复现，无必败开局或软锁')
  add('G1', 'balance', 'budget', '目标与时限通过 Rust 边界验证，列出典型失误的时间余量')
  if (has('story')) add('G1', 'narrative', 'story', '任务文本、触发条件和结局与实际状态一致')
  add('G2', 'spec', 'draft', '有效修改只改指定项，失败、取消、过期和重复请求不损坏旧稿')
  add('G2', 'engine', 'replay', '同种子与输入复现胜负，复验暂停、截止步与重开释放')
  if (scope.format !== 'template') {
    add('G2', 'engine', 'interaction', '按稳定实例 ID 去重，提前触发无效，达到门槛与最终交互分开验证')
  }
  if (scope.format === 'scene3d') {
    if (has('character')) add('G2', 'character', 'characterShape', '角色参考来源与推定项、参数表、固定机位正侧背轮廓对照及修正记录')
    add('G2', 'models', 'models', 'Three.js 源码重建、GLB 回读、Rust 实载与损坏资源回退')
    add('G2', 'level', 'spatial', '隔墙、超距不可拾取，绕行、检查点和终局均可复现')
  }
  if (has('service')) add('G2', 'generation', 'service', '模拟任务失败不扣点，重试不重复扣点，旧响应不覆盖新稿')
  add('G3', 'art', 'readability', '首屏和密集帧目标、危险可辨认，轮廓与命中一致')
  if (has('character')) add('G3', 'character', 'characterViews', '同版本角色在实际镜头下的转面、眼睛、发衣穿插与脚底接触复验，注明动画实测或静态范围')
  add('G3', 'audio', 'feedback', '命中与受伤反馈准确，静音仍能理解和完成游戏')
  add('G3', 'ux', 'controls', '实际完成开局、操作、失焦恢复、调整和重试')
  if (has('touch') || has('phone')) add('G3', 'ux', 'touch', '窄屏触控、旋转、松指和控件遮挡已核对')
  add('G4', 'playtest', 'observation', '真人试玩，记录样本分母、首次操作、失误理解、自愿重开与改进结论')
  add('G4', 'qa', 'regression', '同一候选通过 Rust、WASM、浏览器与旧作回归，阻断缺陷清零')
  add('G4', 'qa', 'performance', '列出设备、包大小、首帧、帧时与重开内存，对照约定预算')
  if (has('phone')) add('G4', 'qa', 'phone', '实体手机离线打开并完成一局，记录机型与实际表现')
  if (has('windows')) add('G4', 'qa', 'windows', '桌面实际启动，旧工程打开另存、版本与署名不变')
  add('G5', 'publish', 'rights', '本修订已试玩，确认分发权限、内容、名称与二创授权范围')
  add('G5', 'publish', 'isolation', '独立环境断网游玩选定版本，导出无私有标记、草稿或无关模型')
  if (scope.remix) {
    add('G5', 'publish', 'remix', '从允许版本建副本，修改后再发布，分别重开核对原作、目标和来源署名')
  } else {
    add('G5', 'publish', 'playOnly', '仅游玩版可开局且无二创入口')
  }
  // Keep the original header digest so older records get an actionable row error.
  const binding = createHash('sha256').update(JSON.stringify({scope, checks})).digest('hex')
  for (const [id, item] of Object.entries(checks)) {
    item.binding = createHash('sha256').update(binding + ':' + id).digest('hex')
  }
  return {scope, binding, checks}
}

function issueFor({status, evidence}) {
  if (status === 'fail') return '退回'
  if (status === 'pending') return '未测'
  const text = evidence.normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}/gu, '').trim()
  if (!text) return '缺少证据'
  // Match only whole placeholder responses. A report may describe untested devices.
  const label = text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  if (!label || /^(?:未测试?|未验证|未完成|待测(?:试)?|待验证|待补(?:充)?|待定|暂无|无(?:证据)?|不适用|占位|通过|已通过|todo|tbd|na|none|null|pending|pass|ok|untested|nottested)+$/.test(label)) {
    return '证据为占位内容'
  }
  return ''
}

function review(input, record, through = 'G5') {
  if (!stages.includes(through)) throw new Error('阶段应为 G0 至 G5')
  const expected = plan(input)
  requireFields(record, ['scope', 'binding', 'checks'], '验收记录')
  if (record.binding !== expected.binding || plan(record.scope).binding !== expected.binding) {
    throw new Error('修订、引擎、资产、范围或检查项已变化，请另建记录并复验')
  }
  requireFields(record.checks, Object.keys(expected.checks), '岗位检查')
  const issues = []
  for (const [id, check] of Object.entries(expected.checks)) {
    const item = record.checks[id]
    if (item?.binding !== check.binding) {
      const reason = item && Object.hasOwn(item, 'binding') ? '与本次修订或检查项不符' : '缺少逐项绑定'
      throw new Error(id + ' $' + check.skill + ' ' + reason + '，请用 init 另建记录并复验')
    }
    requireFields(item, Object.keys(check), id)
    if (['stage', 'skill', 'expect'].some(key => item[key] !== check[key])) {
      throw new Error(id + ' 的阶段、岗位或标准与制作单不符')
    }
    if (typeof item.evidence !== 'string' || !['pending', 'pass', 'fail'].includes(item.status)) {
      throw new Error(id + ' 的结果需要文本证据与 pending、pass 或 fail 状态')
    }
    if (check.stage > through) continue
    const reason = issueFor(item)
    if (reason) issues.push({id, stage: check.stage, skill: check.skill, reason})
  }
  return issues
}

function main([action, inputPath, recordPath, through, ...extra]) {
  if (!['init', 'check'].includes(action) || !inputPath || !recordPath ||
      extra.length || (action === 'init' && through !== undefined)) {
    throw new Error('用法 node tools/game-production.cjs init|check 制作单.json 验收记录.json [G0…G5]')
  }
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  const input = read(inputPath)
  if (action === 'init') {
    const record = plan(input)
    fs.mkdirSync(path.dirname(recordPath), {recursive: true})
    fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n', {flag: 'wx'})
    console.log('已生成 ' + Object.keys(record.checks).length + ' 项待验证记录。仅填写 status 和 evidence。')
    return 0
  }
  const issues = review(input, read(recordPath), through)
  if (!issues.length) {
    console.log('截至 ' + (through ?? 'G5') + ' 的岗位记录齐全。须另核实证据与实际构建，不会自动发布。')
    return 0
  }
  const first = issues[0].stage
  console.error('尚有 ' + issues.length + ' 项未通过，先处理 ' + first)
  for (const item of issues.filter(i => i.stage === first)) {
    console.error(item.reason + '  ' + item.id + '  $' + item.skill)
  }
  return 1
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    if (error instanceof SyntaxError) console.error('请检查 JSON 格式')
    else if (error.code === 'EEXIST') console.error('记录已存在，禁止覆盖，请选新路径')
    else console.error(error.code || error.message)
    process.exitCode = 2
  }
}
module.exports = {plan, review}
