'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {plan, review} = require('./game-production.cjs')
const input = require('../docs/examples/fireflies.json')

function completed(scope = input) {
  const record = plan(scope)
  for (const [id, item] of Object.entries(record.checks)) {
    item.status = 'pass'
    item.evidence = '虚构的单元测试证据 ' + id
  }
  return record
}

test('route only relevant roles, distinguish touch simulation, physical phone and play-only', () => {
  const basic = plan(input).checks
  assert.equal(basic.touch.skill, 'tb-ux')
  assert.equal(basic.remix.skill, 'tb-publish')
  for (const key of ['story', 'interaction', 'models', 'service', 'phone', 'windows', 'playOnly']) {
    assert.ok(!Object.hasOwn(basic, key))
  }
  const scene = plan({...input, format: 'scene2d', features: [], remix: false}).checks
  assert.equal(scene.interaction.skill, 'tb-engine')
  assert.ok(scene.playOnly && !scene.remix && !scene.models && !scene.touch)
  const full = plan({...input, format: 'scene3d', features: ['phone', 'windows', 'story', 'service', 'character']}).checks
  assert.ok(full.phone && full.touch && full.windows && full.spatial && full.models)
  const roles = new Set(Object.values(full).map(check => check.skill))
  const root = path.resolve(__dirname, '../.agents/skills')
  assert.deepEqual(roles, new Set(fs.readdirSync(root).filter(name => name.startsWith('tb-'))))
  for (const role of roles) assert.ok(fs.statSync(path.join(root, role, 'SKILL.md')).isFile())
})

test('character work routes through shape, model loading and real views only for explicit 3D requests', () => {
  const scope = require('../docs/examples/character.json')
  const scene = {...scope, features: []}
  assert.ok(!Object.values(plan(scene).checks).some(item => item.skill === 'tb-character'))
  for (const format of ['template', 'scene2d']) {
    assert.throws(() => plan({...scope, format}), /character.*scene3d/)
  }
  const record = completed(scope)
  const {characterShape, characterViews, models} = record.checks
  assert.equal(models.skill, 'tb-models')
  assert.deepEqual(review(scope, record), [])
  assert.throws(() => review(scene, record))
  characterShape.evidence = ''
  characterViews.status = 'fail'
  assert.deepEqual(review(scope, record, 'G2'), [
    {id:'characterShape', stage:'G2', skill:'tb-character', reason:'缺少证据'}
  ])
  characterShape.evidence = '正侧背叠图与参数表，虚构测试'
  assert.deepEqual(review(scope, record, 'G3'), [
    {id:'characterViews', stage:'G3', skill:'tb-character', reason:'退回'}
  ])
})

test('a stage needs all earlier evidence, later failures remain visible at delivery', () => {
  const record = completed()
  assert.deepEqual(review(input, record), [])
  record.checks.isolation.status = 'fail'
  assert.deepEqual(review(input, record, 'G4'), [])
  record.checks.observation.status = 'pending'
  record.checks.draft.evidence = '  '
  assert.deepEqual(review(input, record, 'G1'), [])
  assert.deepEqual(review(input, record), [
    {id: 'draft', stage: 'G2', skill: 'tb-spec', reason: '缺少证据'},
    {id: 'observation', stage: 'G4', skill: 'tb-playtest', reason: '未测'},
    {id: 'isolation', stage: 'G5', skill: 'tb-publish', reason: '退回'}
  ])
  assert.throws(() => review(input, record, 'G9'))
})

test('placeholder-only evidence blocks the responsible role without rejecting concrete reports', () => {
  const record = completed()
  const item = record.checks.touch
  for (const evidence of [
    '未测', '未测试。', '待补充', '暂无', '（无）', '未验证', '通过', '—', ' ... ',
    ' TODO ', 'ＴｏＤｏ！', 'tBd', 'N/A', 'pending', 'PASS', '未测 / TODO', 'T\u200bODO'
  ]) {
    item.evidence = evidence
    assert.deepEqual(review(input, record, 'G2'), [])
    assert.deepEqual(review(input, record, 'G3'), [
      {id: 'touch', stage: 'G3', skill: 'tb-ux', reason: '证据为占位内容'}
    ], evidence)
  }
  item.evidence = '\u200b\u2060'
  assert.equal(review(input, record)[0].reason, '缺少证据')
  item.status = 'fail'
  assert.equal(review(input, record)[0].reason, '退回')
  item.status = 'pending'
  assert.equal(review(input, record)[0].reason, '未测')
  item.status = 'pass'
  for (const evidence of [
    '模拟触控 390×844 命中 1 次，实体手机未测', 'QA-42', 'reports/TODO/触控.png',
    'rev1 / 种子 42 / 第 12 次命中成功，第 11 次仍在运行'
  ]) {
    item.evidence = evidence
    assert.deepEqual(review(input, record), [])
  }
})

test('copied rows cannot reuse evidence under a fresh record binding', () => {
  const prior = completed()
  for (const change of [
    {revision: 2}, {engine: 'next'}, {assets: 'v2'}, {goal: '8 只'},
    {project: 'other'}, {features: ['story']}, {format: 'scene2d'}, {remix: false}
  ]) {
    const next = {...input, ...change}
    const record = completed(next)
    record.checks.replay = prior.checks.replay
    assert.throws(() => review(next, record), /replay.*tb-engine.*复验/)
  }
  const next = {...input, revision: 2}
  assert.throws(() => review(next, {...plan(next), checks: prior.checks}), /scope.*tb-production.*复验/)
  prior.checks.replay.binding = prior.checks.draft.binding
  assert.throws(() => review(input, prior), /replay.*tb-engine.*复验/)
})

test('legacy rows without a binding require a new record and recheck', () => {
  const legacy = completed()
  for (const row of Object.values(legacy.checks)) delete row.binding
  assert.throws(() => review(input, legacy), /缺少.*绑定.*init.*复验/)
})

test('revision, build, assets, play scope and permission changes invalidate old evidence', () => {
  const record = completed()
  for (const change of [
    {project: 'other'}, {revision: 2}, {engine: 'next'}, {assets: 'v2'}, {goal: '8 只'},
    {features: ['phone']}, {format: 'scene3d'}, {remix: false}
  ]) {
    assert.throws(() => review({...input, ...change}, record), /复验/)
  }
  const other = {...input, features: ['story', 'touch']}
  assert.deepEqual(review({...other, features: ['touch', 'story']}, completed(other)), [])
  record.scope.revision++
  assert.throws(() => review(input, record), /复验/)
})

test('missing evidence rows, altered owners and invalid or unknown scope fail closed', () => {
  for (const change of [
    {revision: 0}, {engine: ' '}, {remix: 'false'}, {unexpected: 1},
    {format: 'unknown'}, {features: ['phone', 'phone']}, {features: ['phones']}
  ]) assert.throws(() => plan({...input, ...change}))
  for (const mutate of [
    r => delete r.checks.rights, r => {r.checks.extra = {}},
    r => {r.checks.draft.stage = 'G5'}, r => {r.checks.replay.skill = 'tb-art'},
    r => {r.checks.route.status = 'skip'}, r => {r.checks.route.evidence = true},
    r => {r.checks.regression.expect = ''}, r => {r.binding = 'stale'}
  ]) {
    const record = completed()
    mutate(record)
    assert.throws(() => review(input, record))
  }
})

test('CLI creates once, refuses overwrite, reports the first blocked role and accepts complete evidence', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'thinkbeyond-review-'))
  t.after(() => fs.rmSync(temp, {recursive: true, force: true}))
  const source = path.join(temp, '制作单.json')
  const target = path.join(temp, 'review', '验收记录.json')
  const run = (command, ...args) => spawnSync(process.execPath, [
    path.join(__dirname, 'game-production.cjs'), command, source, target, ...args
  ], {encoding: 'utf8'})
  fs.writeFileSync(source, '\uFEFF' + JSON.stringify(input))
  assert.equal(run('init').status, 0)
  const pending = run('check')
  assert.equal(pending.status, 1)
  assert.match(pending.stderr, /G0[\s\S]+tb-brief/)
  fs.writeFileSync(target, JSON.stringify(completed()))
  assert.equal(run('init').status, 2)
  assert.equal(run('check').status, 0)
  const record = completed()
  record.checks.replay.evidence = '未测'
  record.checks.isolation.status = 'fail'
  fs.writeFileSync(target, JSON.stringify(record))
  const blocked = run('check')
  assert.equal(blocked.status, 1)
  assert.match(blocked.stderr, /G2[\s\S]+占位.*replay.*tb-engine/)
  assert.doesNotMatch(blocked.stderr, /tb-publish/)
  delete record.checks.replay.binding
  fs.writeFileSync(target, JSON.stringify(record))
  const legacy = run('check')
  assert.equal(legacy.status, 2)
  assert.match(legacy.stderr, /replay.*tb-engine.*init.*复验/)
  assert.deepEqual(JSON.parse(fs.readFileSync(target, 'utf8')), record)
  fs.writeFileSync(source, '{"private-dummy":')
  const error = run('check')
  assert.equal(error.status, 2)
  assert.doesNotMatch(error.stderr, /private-dummy/)
})
