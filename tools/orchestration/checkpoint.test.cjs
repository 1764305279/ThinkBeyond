'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { spawnSync } = require('node:child_process')
const { restoreJob } = require('./job.cjs')
const { saveCheckpoint } = require('./checkpoint.cjs')

function workspace(t) {
  const temp = fs.mkdtempDisposableSync(join(tmpdir(), 'tb-checkpoints-'))
  t.after(() => temp.remove())
  return join(temp.path, 'local job')
}

function run(script, args, input, status = 0, prefix = []) {
  const child = spawnSync(process.execPath, [...prefix, join(__dirname, script), ...args], {
    input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8', timeout: 10000
  })
  assert.equal(child.status, status, child.stderr)
  if (status === 0) return JSON.parse(child.stdout)
  assert.equal(child.stdout, '')
  assert.doesNotMatch(child.stderr, /private-input|tb-checkpoints-|\n\s+at /)
}

const demo = (name, mode) => run('demo.cjs', [name, mode])
const scope = name => ['simulation-' + name, 'example-r1']
const cli = (dir, name, mode, input, status = 0, prefix) =>
  run('progress.cjs', [...scope(name), mode, dir, '--snapshot'], input, status, prefix)
const files = dir => fs.readdirSync(dir).filter(name => name.startsWith('checkpoint-')).sort()

for (const name of ['forest', 'keys']) {
  test(name + ': restart at a failed attempt and deliver the remainder once across CLI processes', t => {
    const dir = workspace(t)
    const start = demo(name, 'checkpoint')
    const full = demo(name, 'snapshot')
    const retry = full.events[start.events.length]
    assert.deepEqual(cli(dir, name, '--save', start), start)
    assert.deepEqual(cli(dir, name, '--load'), start)
    const report = run('progress.cjs', [...scope(name), '--load', dir])
    assert.equal(report.lastEvent.type, 'task.failed')
    assert.equal(report.ready[0].nextAttempt, 2)
    assert.equal(report.running[0].attempt, 1)

    const batch = [start.events.at(-1), retry, retry]
    const resumed = cli(dir, name, '--append', batch)
    assert.deepEqual(resumed.events, [...start.events, retry])
    assert.deepEqual(cli(dir, name, '--append', batch), resumed)
    assert.equal(files(dir).length, 2)
    assert.deepEqual(cli(dir, name, '--append', full.events.slice(start.events.length)), full)
    assert.deepEqual(cli(dir, name, '--append', [full.events.at(-1)]), full)
    assert.deepEqual(cli(dir, name, '--load'), full)
    assert.equal(files(dir).length, 3)
  })
}

const name = 'forest'
const start = demo(name, 'checkpoint')
const full = demo(name, 'snapshot')
const retry = full.events[start.events.length]
const cancel = { ...full.events.at(-1), type: 'job.cancelled', data: 'stop' }

test('an invalid batch, stale snapshot, changed plan or competing history cannot replace the saved job', t => {
  const dir = workspace(t)
  cli(dir, name, '--save', start)
  const saved = cli(dir, name, '--append', [retry])
  const other = structuredClone(saved)
  other.plan.goal.request = 'other'
  const conflict = { ...retry, type: 'task.blocked', data: 'private-input' }
  cli(dir, name, '--append', 'private-input', 1)
  cli(dir, name, '--append', [full.events[saved.events.length], conflict], 1)
  cli(dir, name, '--save', start, 1)
  cli(dir, name, '--save', other, 1)
  cli(dir, name, '--save', { ...start, events: [...start.events, cancel] }, 1)
  cli(dir, 'keys', '--save', demo('keys', 'checkpoint'), 1)
  cli(dir, 'keys', '--load', undefined, 1)
  run('progress.cjs', ['simulation-forest', 'stale', '--append', dir], [cancel], 1)
  const stale = JSON.stringify(full).replaceAll('example-r1', 'stale')
  run('progress.cjs', ['simulation-forest', 'stale', '--save', dir], stale, 1)
  assert.deepEqual(cli(dir, name, '--load'), saved)
  assert.equal(files(dir).length, 2)

  const closed = cli(dir, name, '--append', [cancel])
  assert.deepEqual(cli(dir, name, '--append', [cancel]), closed)
  cli(dir, name, '--append', [full.events[saved.events.length]], 1)
  const report = run('progress.cjs', [...scope(name), '--load', dir])
  assert.equal(report.state, 'cancelled')
  assert.equal(report.nextStep, null)
  assert.equal(report.verifiedCases, 1)
  assert.equal(files(dir).length, 3)
})

test('exit during the file write leaves only an ignored partial file and the last good checkpoint', t => {
  const dir = workspace(t)
  cli(dir, name, '--save', start)
  const interrupt = `
    const fs = require('node:fs')
    fs.writeFileSync = (fd, text) => {
      fs.writeSync(fd, text.slice(0, 20))
      process.exit(73)
    }
    require('node:module').runMain()
  `
  cli(dir, name, '--append', [retry], 73, ['-e', interrupt])
  assert.ok(fs.readdirSync(dir).some(file => file.startsWith('.pending-')))
  assert.deepEqual(cli(dir, name, '--load'), start)
  assert.deepEqual(cli(dir, name, '--save', full), full)
  assert.deepEqual(cli(dir, name, '--load'), full)
})

test('lost acknowledgement after publication does not repeat the retry on restart', t => {
  const dir = workspace(t)
  cli(dir, name, '--save', start)
  const interrupt = `
    const fs = require('node:fs')
    const publish = fs.linkSync
    fs.linkSync = (from, to) => {
      publish(from, to)
      process.exit(74)
    }
    require('node:module').runMain()
  `
  cli(dir, name, '--append', [retry], 74, ['-e', interrupt])
  const saved = cli(dir, name, '--load')
  assert.deepEqual(saved.events, [...start.events, retry])
  assert.deepEqual(cli(dir, name, '--append', [retry]), saved)
  assert.equal(files(dir).length, 2)
})

test('a concurrent CLI commit between validation and publication wins without being overwritten', t => {
  const dir = workspace(t)
  cli(dir, name, '--save', start)
  const later = restoreJob(full, full.plan.goal)
  const link = fs.linkSync
  t.mock.method(fs, 'linkSync', (from, to) => {
    cli(dir, name, '--append', [cancel])
    link(from, to)
  })
  assert.throws(() => saveCheckpoint(dir, later), { code: 'EEXIST' })
  assert.deepEqual(cli(dir, name, '--load').events, [...start.events, cancel])
  assert.deepEqual(fs.readdirSync(dir).sort(), ['checkpoint-1.json', 'checkpoint-2.json'])
})

test('a corrupt latest generation fails closed and leaves the previous snapshot untouched', t => {
  const dir = workspace(t)
  cli(dir, name, '--save', start)
  cli(dir, name, '--append', [retry])
  const [first, last] = files(dir).map(file => join(dir, file))
  const previous = fs.readFileSync(first)
  const record = JSON.parse(fs.readFileSync(last, 'utf8'))
  record.snapshot.events.pop()
  for (const damaged of [JSON.stringify(record), '{"private-input"']) {
    fs.writeFileSync(last, damaged)
    cli(dir, name, '--load', undefined, 1)
    cli(dir, name, '--save', full, 1)
    assert.equal(fs.readFileSync(last, 'utf8'), damaged)
    assert.deepEqual(fs.readFileSync(first), previous)
    assert.equal(files(dir).length, 2)
  }
})
