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
  const full = plan({...input, format: 'scene3d', features: ['phone', 'windows', 'story', 'service']}).checks
  assert.ok(full.phone && full.touch && full.windows && full.spatial && full.models)
  const roles = new Set(Object.values(full).map(check => check.skill))
  const root = path.resolve(__dirname, '../.agents/skills')
  assert.deepEqual(roles, new Set(fs.readdirSync(root).filter(name => name.startsWith('tb-'))))
  for (const role of roles) assert.ok(fs.statSync(path.join(root, role, 'SKILL.md')).isFile())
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
  fs.writeFileSync(source, '{"private-dummy":')
  const error = run('check')
  assert.equal(error.status, 2)
  assert.doesNotMatch(error.stderr, /private-dummy/)
})
