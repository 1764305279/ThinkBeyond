'use strict'

const { isDeepStrictEqual } = require('node:util')
const { Event, check } = require('./contracts.cjs')
const { validatePlan, sameScope, checkPaths } = require('./plan.cjs')

function sameSet(actual, expected) {
  return actual.length === expected.length && expected.every(item => actual.includes(item))
}

function eligible(job, task) {
  const retry = task.state === 'failed' && ['checks', 'timeout', 'unavailable'].includes(task.result.failure)
  return (task.state === 'queued' || retry) && task.attempt < task.budget.maxAttempts &&
    task.dependsOn.every(id => job.tasks.get(id).state === 'verified')
}

function available(job) {
  const tasks = [...job.tasks.values()]
  // A blocked attempt keeps its slot until explicitly resumed or cancelled.
  const busy = tasks.filter(task => ['running', 'blocked'].includes(task.state)).length
  return job.state === 'running' ? job.goal.maxParallel - busy : 0
}

function verifyChecks(task, checks, complete) {
  const commands = checks.map(item => item.command)
  check(commands.every(cmd => task.requiredChecks.includes(cmd)), 'Unexpected command')
  if (complete) {
    check(sameSet(commands, task.requiredChecks) && checks.every(item => item.exitCode === 0),
      'Required checks did not pass')
  }
}

function register(job, task, artifact, at) {
  sameScope(job.goal, artifact)
  check(artifact.taskId === task.taskId && artifact.attempt === task.attempt, 'Wrong artifact attempt')
  check(!job.artifacts.has(artifact.artifactId), 'Duplicate artifact')
  check(artifact.createdAt >= task.startedAt && artifact.createdAt <= at, 'Invalid artifact time')
  check(task.deliverables.includes(artifact.kind) && artifact.allowedActions.includes('review'),
    'Artifact outside assignment')
  for (const id of artifact.inputs) {
    const input = job.artifacts.get(id)
    check(input?.validation === 'verified' && task.dependsOn.includes(input.taskId), 'Invalid dependency artifact')
  }
  job.artifacts.set(artifact.artifactId, artifact)
}

function artifactsFor(job, task) {
  return [...job.artifacts.values()].filter(a => a.taskId === task.taskId && a.attempt === task.attempt)
}

function submit(job, task, result, success) {
  check(result.status === (success ? 'ready_for_review' : 'failed'), 'Wrong result state')
  checkPaths(task, result.changedPaths)
  verifyChecks(task, result.checks, success)
  const artifacts = artifactsFor(job, task)
  check(sameSet(result.artifactIds, artifacts.map(a => a.artifactId)), 'Unmatched artifacts')
  if (success) {
    check(result.failure === null, 'Successful result reports failure')
    check(!task.deliverables.includes('patch') || result.changedPaths.length, 'Patch without changed paths')
    check(task.deliverables.every(kind => artifacts.some(a => a.kind === kind)), 'Missing deliverable')
    const sources = artifacts.flatMap(a => a.inputs.map(id => job.artifacts.get(id).taskId))
    check(task.dependsOn.every(id => sources.includes(id)), 'Missing dependency provenance')
  } else {
    check(result.failure !== null, 'Missing failure classification')
    if (result.failure === 'checks') {
      check(result.checks.some(item => item.exitCode !== null && item.exitCode !== 0), 'Missing failed check')
    }
    for (const artifact of artifacts) artifact.validation = 'rejected'
  }
  task.result = result
  task.state = result.status
}

function cancel(job) {
  job.state = 'cancelled'
  for (const task of job.tasks.values()) {
    if (task.state !== 'verified') task.state = 'cancelled'
  }
}

function transition(job, event) {
  const { type, taskId, attempt, at, data } = event
  check(job.state === 'running', 'Job already closed')
  if (type === 'job.cancelled') return cancel(job)
  if (type === 'job.completed') {
    check([...job.tasks.values()].every(task => task.state === 'verified'), 'Unverified tasks')
    job.state = 'completed'
    return
  }

  const task = job.tasks.get(taskId)
  check(task, 'Unknown task')
  if (type === 'task.started') {
    check(available(job) > 0 && eligible(job, task) && attempt === task.attempt + 1, 'Task not ready')
    Object.assign(task, { attempt, state: 'running', startedAt: at, result: null })
    return
  }
  check(task.attempt === attempt, 'Stale attempt')

  if (type === 'decision.recorded') {
    sameScope(job.goal, data)
    check(task.state === 'blocked' && data.taskId === taskId && data.decidedAt >= task.blockedAt &&
      data.decidedAt <= at && !job.decisions.has(data.decisionId), 'Invalid decision')
    job.decisions.set(data.decisionId, data)
    if (data.choice === 'cancel') return cancel(job)
    task.state = 'running'
    delete task.blockedAt
    delete task.question
    return
  }

  const artifacts = artifactsFor(job, task)
  if (type === 'task.integrated') {
    check(task.state === 'ready_for_review', 'Review required')
    check(sameSet(data.map(d => d.artifactId), task.result.artifactIds), 'Missing digest')
    for (const { artifactId, sha256 } of data) {
      const artifact = job.artifacts.get(artifactId)
      check(artifact.allowedActions.includes('integrate') && artifact.sha256 === sha256,
        'Artifact not approved or digest mismatch')
    }
    task.state = 'integrated'
    return
  }
  if (type === 'validation.passed' || type === 'validation.failed') {
    check(task.state === 'integrated', 'Integration required')
    if (type === 'validation.failed') return submit(job, task, data, false)
    verifyChecks(task, data.checks, true)
    const expected = job.acceptance.filter(item => item.taskId === taskId).map(item => item.acceptanceId)
    check(sameSet(data.acceptanceIds, expected), 'Incomplete acceptance')
    for (const artifact of artifacts) artifact.validation = 'verified'
    task.state = 'verified'
    return
  }

  check(task.state === 'running', 'Task not running')
  const expired = Date.parse(at) - Date.parse(task.startedAt) >= task.budget.maxMinutes * 60000
  if (type === 'task.failed') {
    check(!expired || data.failure === 'timeout', 'Attempt expired')
    check(expired || data.failure !== 'timeout', 'Attempt before deadline')
    return submit(job, task, data, false)
  }
  check(!expired, 'Attempt expired')
  if (type === 'task.blocked') {
    Object.assign(task, { state: 'blocked', question: data, blockedAt: at })
    return
  }
  if (type === 'artifact.ready') return register(job, task, data, at)
  check(type === 'task.submitted', 'Unsupported transition')
  submit(job, task, data, true)
}

function createJob(input) {
  const plan = structuredClone(input)
  const order = validatePlan(plan)
  const events = []
  const byKey = new Map()
  const ids = new Set()
  let job = {
    state: 'running', goal: plan.goal, acceptance: plan.acceptance,
    tasks: new Map(plan.tasks.map(task => [task.taskId, { ...task, attempt: 0, result: null }])),
    artifacts: new Map(), decisions: new Map()
  }

  function append(inputEvent) {
    const event = structuredClone(inputEvent)
    Event(event)
    sameScope(plan.goal, event)
    const { eventId, idempotencyKey, at, ...action } = event
    const existing = byKey.get(idempotencyKey)
    if (existing) {
      check(isDeepStrictEqual(existing.action, action) &&
        (eventId === existing.eventId || !ids.has(eventId)), 'Idempotency conflict')
      return false
    }
    check(!ids.has(eventId), 'Duplicate event ID')
    check(!events.length || at >= events.at(-1).at, 'Event out of order')

    // Keep the replay log independent of mutable projections (notably artifact validation).
    const next = structuredClone(job)
    transition(next, structuredClone(event))
    job = next
    events.push(event)
    byKey.set(idempotencyKey, { action, eventId })
    ids.add(eventId)
    return true
  }

  function view() {
    const tasks = order.map(id => job.tasks.get(id))
    const ready = tasks.filter(task => eligible(job, task)).slice(0, available(job)).map(task => task.taskId)
    const stopped = tasks.filter(task => task.state === 'failed' && !eligible(job, task))
    return structuredClone({
      state: job.state, goal: job.goal, acceptance: job.acceptance, tasks, ready,
      stopped: stopped.map(task => task.taskId),
      artifacts: [...job.artifacts.values()], decisions: [...job.decisions.values()]
    })
  }

  return { append, view, snapshot: () => structuredClone({ version: 1, plan, events }) }
}

function restoreJob(snapshot, expected) {
  check(snapshot?.version === 1 && Array.isArray(snapshot.events), 'Unsupported snapshot')
  const job = createJob(snapshot.plan)
  sameScope(job.view().goal, expected)
  for (const event of snapshot.events) check(job.append(event), 'Duplicate history entry')
  return job
}

module.exports = { createJob, restoreJob }
