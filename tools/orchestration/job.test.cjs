'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createJob, restoreJob } = require('./job.cjs')
const { simulate } = require('./demo.cjs')
const contracts = require('./contracts.cjs')

const history = simulate('forest').snapshot()
const { plan, events } = history
const { jobId, baseRevision } = plan.goal
const scope = { jobId, baseRevision }
const find = (type, taskId, attempt = 1) => events.find(event =>
  event.type === type && event.taskId === taskId && (!taskId || event.attempt === attempt))
const before = event => restoreJob({ ...history, events: events.slice(0, events.indexOf(event)) }, scope)
const task = (job, id) => job.view().tasks.find(item => item.taskId === id)
const first = events[0]
const artifact = find('artifact.ready', 'rules')
const submit = find('task.submitted', 'rules')
const integrate = find('task.integrated', 'rules')
const validate = find('validation.passed', 'rules')
const failure = find('task.failed', 'engine')
const retry = find('task.started', 'engine', 2)
const review = find('task.started', 'qa')
const close = events.at(-1)

function reject(job, event, message) {
  const saved = job.snapshot()
  const state = job.view()
  assert.throws(() => job.append(event), message)
  assert.deepEqual(job.snapshot(), saved)
  assert.deepEqual(job.view(), state)
}

function changed(event, edit) {
  const copy = structuredClone(event)
  edit(copy.data)
  return copy
}

test('all six contracts reject missing and extra fields', () => {
  const decision = { ...scope, taskId: 'rules', decisionId: 'd1', choice: 'resume', reason: 'ok', decidedAt: first.at }
  const samples = {
    Goal: plan.goal, Acceptance: plan.acceptance[0], Task: plan.tasks[0],
    Artifact: artifact.data, Event: first, Decision: decision
  }
  for (const [name, sample] of Object.entries(samples)) {
    const validate = contracts[name]
    assert.equal(validate(sample), true)
    for (const key of Object.keys(sample)) {
      const partial = { ...sample }
      delete partial[key]
      assert.throws(() => validate(partial), name + '.' + key)
    }
    assert.throws(() => validate({ ...sample, extra: true }))
  }
  assert.throws(() => contracts.Event({ ...first, type: 'toString' }), /Unknown event/)
  assert.throws(() => contracts.Decision({ ...decision, choice: 'publish' }), /choice/)
})

for (const name of ['forest', 'keys']) {
  test(name + ': a failure, resumption and retry survive serialization at every event boundary', () => {
    const job = simulate(name)
    const snapshot = JSON.parse(JSON.stringify(job.snapshot()))
    const state = job.view()
    assert.equal(state.state, 'completed')
    assert.deepEqual(state.tasks.map(t => t.attempt), [1, 2, 1, 1])
    assert.ok(state.tasks.every(t => t.state === 'verified'))
    assert.ok(state.artifacts.every(a => a.validation === 'verified'))
    assert.equal(snapshot.events.filter(e => e.type === 'task.failed').length, 1)
    assert.ok(snapshot.events.filter(e => e.type === 'artifact.ready').every(e => e.data.validation === 'pending'))
    for (let index = 0; index <= snapshot.events.length; index++) {
      const partial = { ...snapshot, events: snapshot.events.slice(0, index) }
      const resumed = restoreJob(partial, snapshot.plan.goal)
      for (const event of snapshot.events.slice(index)) resumed.append(event)
      assert.deepEqual(resumed.view(), state)
      assert.deepEqual(resumed.snapshot(), snapshot)
    }
  })
}

test('only verified dependencies open a slot and the configured cap is binding', () => {
  const engine = find('task.started', 'engine')
  const editor = find('task.started', 'editor')
  const job = before(validate)
  assert.deepEqual(job.view().ready, [])
  reject(job, engine, /not ready/)
  job.append(validate)
  assert.deepEqual(job.view().ready, ['engine', 'editor'])
  job.append(engine)
  job.append(editor)
  reject(job, review, /not ready/)
  job.append(failure)
  assert.deepEqual(job.view().ready, ['engine'])
  assert.equal(task(job, 'editor').state, 'running')
  const serial = structuredClone(history)
  serial.plan.goal.maxParallel = 1
  serial.events = events.slice(0, events.indexOf(editor))
  const limited = restoreJob(serial, scope)
  assert.deepEqual(limited.view().ready, [])
  reject(limited, editor, /not ready/)
})

test('exact deliveries are no-ops across recovery, conflicting identities and reversed times are atomic', () => {
  const job = before(submit)
  const original = job.snapshot()
  assert.equal(job.append(first), false)
  assert.equal(job.append({ ...artifact, eventId: 'new-delivery', at: submit.at }), false)
  assert.deepEqual(job.snapshot(), original)
  reject(job, changed(artifact, a => { a.sha256 = '0'.repeat(64) }), /Idempotency/)
  reject(job, { ...first, idempotencyKey: 'replacement' }, /Duplicate event/)
  reject(job, { ...submit, at: first.at }, /order/)
  reject(job, { ...submit, jobId: 'other' }, /Wrong job/)
  reject(job, { ...submit, baseRevision: 'old' }, /stale revision/)
  assert.throws(() => restoreJob(history, { ...scope, baseRevision: 'new' }), /stale revision/)
  assert.throws(() => restoreJob({ ...history, events: [first, first] }, scope), /Duplicate history/)
  const finished = restoreJob(history, scope)
  assert.equal(finished.append(close), false)
  reject(finished, { ...first, at: close.at, eventId: 'late', idempotencyKey: 'late' }, /closed/)
})

test('late attempts cannot complete a retry and exhausted or non-retryable failures stay stopped', () => {
  const job = before(retry)
  job.append(retry)
  const second = { ...failure, at: retry.at, eventId: 'second', idempotencyKey: 'second' }
  reject(job, second, /Stale attempt/)
  reject(job, { ...second, attempt: 2, idempotencyKey: failure.idempotencyKey }, /Idempotency/)
  job.append({ ...second, attempt: 2 })
  assert.deepEqual(job.view().ready, [])
  assert.deepEqual(job.view().stopped, ['engine'])
  reject(job, { ...retry, eventId: 'third', idempotencyKey: 'third', attempt: 3 }, /not ready/)
  const conflict = before(failure)
  conflict.append(changed(failure, result => { result.failure = 'conflict' }))
  assert.deepEqual(conflict.view().ready, [])
  assert.deepEqual(conflict.view().stopped, ['engine'])
  reject(conflict, retry, /not ready/)
})

test('the review, integration and acceptance gates are independent', () => {
  const job = before(submit)
  reject(job, integrate, /Review required/)
  reject(job, validate, /Integration required/)
  for (const edit of [
    data => { data.changedPaths.push('outside/example.txt') },
    data => { data.changedPaths = [] },
    data => { data.checks[0].exitCode = 1 },
    data => { data.checks.pop() },
    data => { data.checks[0].command = 'unregistered' },
    data => { data.artifactIds.pop() },
    data => { delete data.risks }
  ]) reject(job, changed(submit, edit))
  job.append(submit)
  reject(job, changed(integrate, data => { data[0].sha256 = '0'.repeat(64) }), /digest mismatch/)
  job.append(integrate)
  reject(job, changed(validate, data => { data.acceptanceIds = [] }), /Incomplete acceptance/)
  reject(job, changed(validate, data => { data.checks[0].exitCode = 1 }), /checks/)
  reject(job, close, /Unverified tasks/)
  const qaSubmit = find('task.submitted', 'qa')
  reject(before(qaSubmit), changed(qaSubmit, data => { data.changedPaths.push('example.txt') }), /outside/)
})

test('artifacts require matching ownership, time, registered inputs and integration permission', () => {
  const job = before(artifact)
  for (const field of [
    { attempt: 2 }, { taskId: 'other' }, { jobId: 'other' }, { baseRevision: 'old' },
    { createdAt: submit.at }, { inputs: ['unknown'] }, { validation: 'verified' }, { sha256: 'short' }
  ]) reject(job, { ...artifact, data: { ...artifact.data, ...field } })
  job.append(changed(artifact, item => { item.allowedActions = ['review'] }))
  for (const event of events.slice(events.indexOf(artifact) + 1, events.indexOf(integrate))) job.append(event)
  reject(job, integrate, /not approved/)
  const report = find('artifact.ready', 'qa')
  const qa = before(report)
  qa.append(changed(report, item => { item.inputs = item.inputs.slice(0, 1) }))
  reject(qa, find('task.submitted', 'qa'), /provenance/)
})

test('failed validation invalidates the candidate and preserves immutable evidence for retry', () => {
  const job = before(validate)
  const event = { ...validate, type: 'validation.failed', data: structuredClone(submit.data) }
  Object.assign(event.data, { status: 'failed', failure: 'checks' })
  event.data.checks[0].exitCode = 1
  job.append(event)
  event.data.risks.length = 0
  assert.ok(job.view().artifacts.every(a => a.validation === 'rejected'))
  assert.deepEqual(job.view().ready, ['rules'])
  assert.notEqual(job.snapshot().events.at(-1).data.risks.length, 0)
  job.view().tasks[0].state = 'verified'
  job.snapshot().events.length = 0
  assert.equal(task(job, 'rules').state, 'failed')
  assert.deepEqual(restoreJob(job.snapshot(), scope).view(), job.view())
})

test('blocked tasks resume only by an in-scope decision, and cancellation closes pending work', () => {
  const job = before(artifact)
  const blocked = { ...artifact, type: 'task.blocked', data: 'choose scope' }
  job.append(blocked)
  reject(job, submit, /not running/)
  const decision = {
    ...submit, type: 'decision.recorded',
    data: { ...scope, taskId: 'rules', decisionId: 'd1', choice: 'resume', reason: 'confirmed', decidedAt: submit.at }
  }
  reject(job, changed(decision, d => { d.baseRevision = 'old' }), /stale revision/)
  const cancelled = restoreJob(job.snapshot(), scope)
  cancelled.append(changed(decision, d => { d.choice = 'cancel' }))
  assert.equal(cancelled.view().state, 'cancelled')
  job.append(decision)
  const restored = restoreJob(job.snapshot(), scope)
  assert.deepEqual(restored.view().decisions, [decision.data])
  assert.equal(task(restored, 'rules').state, 'running')
  const running = before(failure)
  running.append({ ...close, type: 'job.cancelled', data: 'stop' })
  assert.equal(task(running, 'rules').state, 'verified')
  assert.equal(task(running, 'editor').state, 'cancelled')
  assert.deepEqual(running.view().ready, [])
  reject(running, { ...failure, at: close.at }, /closed/)
})

test('at the deadline only a timeout can close an active attempt, without a fabricated exit code', () => {
  const job = before(artifact)
  const at = new Date(Date.parse(first.at) + plan.tasks[0].budget.maxMinutes * 60000).toISOString()
  const timeout = {
    ...submit, at, type: 'task.failed',
    data: {
      ...submit.data, status: 'failed', changedPaths: [], artifactIds: [], failure: 'timeout',
      checks: submit.data.checks.map(({ command }) => ({ command, exitCode: null }))
    }
  }
  reject(job, { ...artifact, at }, /expired/)
  reject(job, { ...timeout, at: artifact.at }, /deadline/)
  job.append(timeout)
  assert.deepEqual(job.view().ready, ['rules'])
  assert.equal(task(job, 'rules').result.failure, 'timeout')
  reject(before(submit), changed(submit, data => { data.checks[0].exitCode = null }), /checks/)
})
