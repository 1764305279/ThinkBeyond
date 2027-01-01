'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { join } = require('node:path')
const { simulate } = require('./demo.cjs')
const { createJob, restoreJob } = require('./job.cjs')
const { progress } = require('./progress.cjs')

function run(script, args, input, expected = 0) {
  const result = spawnSync(process.execPath, [join(__dirname, script), ...args], {
    input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8'
  })
  assert.equal(result.status, expected, result.stderr)
  if (expected === 0) return JSON.parse(result.stdout)
  assert.equal(result.stdout, '')
  assert.doesNotMatch(result.stderr, /private-input|\n\s+at /)
  return result.stderr
}

const ids = tasks => tasks.map(task => task.taskId)
const groups = ['ready', 'running', 'blocked', 'awaitingReview', 'finished']

for (const name of ['forest', 'keys']) {
  test(name + ': each event boundary has the same progress before and after recovery', () => {
    const { plan, events } = simulate(name).snapshot()
    const job = createJob(plan)
    for (let index = 0; index <= events.length; index++) {
      if (index) job.append(events[index - 1])
      const report = progress(job)
      const copy = JSON.parse(JSON.stringify(job.snapshot()))
      assert.deepEqual(progress(restoreJob(copy, plan.goal)), report)
      assert.equal(report.events, index)
      assert.equal(report.lastEvent?.eventId, events[index - 1]?.eventId)
      assert.deepEqual(ids(report.ready), job.view().ready)
      assert.deepEqual(groups.flatMap(group => ids(report[group])).sort(), ids(plan.tasks).sort())
      const passed = copy.events.filter(e => e.type === 'validation.passed')
      assert.equal(report.verifiedCases, passed.flatMap(e => e.data.acceptanceIds).length)
      assert.deepEqual(ids(report.finished).sort(), passed.map(e => e.taskId).sort())
      assert.equal(report.nextStep === null, index === events.length)
      if (index === events.length - 1) assert.match(report.nextStep, /job.completed/)
    }
  })

  test(name + ': CLI resumes a failure checkpoint, deduplicates deliveries and keeps a replayable snapshot', () => {
    const args = ['simulation-' + name, 'example-r1']
    const checkpoint = run('demo.cjs', [name, 'checkpoint'])
    const full = run('demo.cjs', [name, 'snapshot'])
    const count = checkpoint.events.length
    assert.deepEqual(checkpoint, { ...full, events: full.events.slice(0, count) })
    const report = run('progress.cjs', args, checkpoint)
    assert.deepEqual(report, progress(simulate(name, { stopAfterFailure: true })))
    assert.equal(report.jobId, args[0])
    assert.equal(report.baseRevision, args[1])
    assert.equal(report.lastEvent.type, 'task.failed')
    assert.equal(report.lastEvent.taskId, 'engine')
    assert.equal(report.lastEvent.attempt, 1)
    assert.equal(report.verifiedCases, 1)
    assert.deepEqual(ids(report.ready), ['engine'])
    assert.equal(report.ready[0].failure, 'checks')
    assert.equal(report.ready[0].nextAttempt, 2)
    assert.deepEqual(ids(report.running), ['editor'])
    assert.deepEqual(report.blocked[0].waitingFor, ['engine', 'editor'])
    assert.deepEqual(ids(report.finished), ['rules'])
    assert.match(report.nextStep, /重试 engine/)

    const retry = full.events[count]
    const input = { ...checkpoint, deliveries: [checkpoint.events.at(-1), retry, retry] }
    const saved = run('progress.cjs', [...args, '--snapshot'], input)
    assert.deepEqual(saved.events, full.events.slice(0, count + 1))
    const resumed = run('progress.cjs', args, saved)
    assert.deepEqual(resumed.running.map(t => [t.taskId, t.attempt]), [['engine', 2], ['editor', 1]])
    assert.deepEqual(resumed.ready, [])
    const remaining = { ...saved, deliveries: full.events.slice(count) }
    const final = run('progress.cjs', [...args, '--snapshot'], remaining)
    assert.deepEqual(final, full)
    assert.deepEqual(run('progress.cjs', args, final), progress(simulate(name)))
  })
}

const full = simulate('forest').snapshot()
const { plan, events } = full
const { jobId, baseRevision } = plan.goal
const scope = { jobId, baseRevision }
const args = [jobId, baseRevision]
const through = type => events.slice(0, events.findIndex(e => e.type === type) + 1)
const checkpoint = { ...full, events: through('task.failed') }
const retry = events[checkpoint.events.length]

test('review and integration remain pending until acceptance, and a capacity wait is not a dependency', () => {
  for (const [type, state, hint] of [
    ['task.submitted', 'ready_for_review', /复核/], ['task.integrated', 'integrated', /验收/]
  ]) {
    const report = progress(restoreJob({ ...full, events: through(type) }, scope))
    assert.equal(report.awaitingReview[0].state, state)
    assert.equal(report.verifiedCases, 0)
    assert.deepEqual(report.finished, [])
    assert.match(report.nextStep, hint)
  }
  const limited = structuredClone(plan)
  limited.goal.maxParallel = 1
  const report = progress(restoreJob({ ...full, plan: limited, events: through('validation.passed') }, scope))
  assert.deepEqual(ids(report.ready), ['engine'])
  assert.deepEqual(report.blocked.map(t => t.reason), ['capacity', 'dependencies'])
})

test('exhaustion and non-retryable errors require replanning instead of another start', () => {
  const failure = checkpoint.events.at(-1)
  const stopped = restoreJob(checkpoint, scope)
  stopped.append(retry)
  stopped.append({ ...retry, type: failure.type, data: failure.data, eventId: 'again', idempotencyKey: 'again' })
  const conflict = restoreJob({ ...checkpoint, events: checkpoint.events.slice(0, -1) }, scope)
  conflict.append({ ...failure, data: { ...failure.data, failure: 'conflict' } })
  for (const job of [stopped, conflict]) {
    const report = progress(job)
    assert.deepEqual(report.ready, [])
    assert.equal(report.blocked[0].reason, 'stopped')
    assert.match(report.nextStep, /重新规划/)
  }
})

test('a pending decision holds the original attempt and cancellation retains verified evidence only', () => {
  const block = { ...retry, taskId: 'editor', attempt: 1, type: 'task.blocked', data: 'private-input' }
  const pending = { ...checkpoint, deliveries: [block] }
  const report = run('progress.cjs', args, pending)
  assert.equal(report.blocked[0].reason, 'decision')
  assert.match(report.nextStep, /editor/)
  assert.doesNotMatch(JSON.stringify(report), /private-input/)
  const decision = {
    ...block, type: 'decision.recorded', eventId: 'decision', idempotencyKey: 'decision',
    data: { ...scope, taskId: 'editor', decisionId: 'd1', choice: 'resume', reason: 'ok', decidedAt: block.at }
  }
  const saved = run('progress.cjs', [...args, '--snapshot'], { ...checkpoint, deliveries: [block, decision] })
  const resumed = run('progress.cjs', args, saved)
  assert.equal(resumed.decisions, 1)
  assert.deepEqual(resumed.running.map(t => [t.taskId, t.attempt]), [['editor', 1]])
  const cancel = { ...events.at(-1), type: 'job.cancelled', data: 'stop' }
  const closed = run('progress.cjs', args, { ...saved, deliveries: [cancel, cancel] })
  assert.equal(closed.state, 'cancelled')
  assert.equal(closed.nextStep, null)
  assert.equal(closed.verifiedCases, 1)
  assert.deepEqual(closed.finished.map(t => t.state), ['verified', 'cancelled', 'cancelled', 'cancelled'])
  assert.deepEqual(groups.slice(0, -1).flatMap(group => closed[group]), [])
})

test('CLI rejects invalid history, scope and conflicting deliveries without printing partial output', () => {
  const conflict = { ...retry, type: 'task.blocked', data: 'private-input' }
  for (const input of [
    'private-input', { ...checkpoint, deliveries: {} }, { ...checkpoint, extra: true },
    { ...checkpoint, events: [...checkpoint.events, checkpoint.events.at(-1)] }
  ]) run('progress.cjs', [...args, '--snapshot'], input, 1)
  const batch = { ...checkpoint, deliveries: [retry, conflict] }
  assert.match(run('progress.cjs', [...args, '--snapshot'], batch, 1), /第 2 条/)
  run('progress.cjs', ['simulation-keys', baseRevision], checkpoint, 1)
  run('progress.cjs', [jobId, 'stale'], checkpoint, 1)
  run('progress.cjs', [], checkpoint, 2)
})
