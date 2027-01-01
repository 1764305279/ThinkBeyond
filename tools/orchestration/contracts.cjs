'use strict'

// Only data crosses this boundary. Command names are evidence labels, never shell input.
function check(condition, message) {
  if (!condition) throw new Error(message)
}

function record(value, fields, name) {
  check(value && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).length === Object.keys(fields).length, 'Invalid ' + name)
  for (const [key, validate] of Object.entries(fields)) {
    check(Object.hasOwn(value, key) && validate(value[key]), 'Invalid ' + name + '.' + key)
  }
  return true
}

const text = value => typeof value === 'string' && value.trim().length > 0
const id = value => text(value) && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(value)
const digest = value => text(value) && /^[0-9a-f]{64}$/.test(value)
const time = value => text(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value
const oneOf = (...options) => value => options.includes(value)
const positive = max => value => Number.isSafeInteger(value) && value > 0 && value <= max
const list = (validate, min = 0, key = item => item) => values =>
  Array.isArray(values) && values.length >= min && Array.from(values).every(validate) &&
  new Set(values.map(key)).size === values.length

const scope = { jobId: id, baseRevision: id }
const taskScope = { ...scope, taskId: id }
const attempt = positive(Number.MAX_SAFE_INTEGER)
const kind = oneOf('proposal', 'patch', 'tests', 'replay-fixture', 'test-report')
const failure = oneOf('checks', 'timeout', 'unavailable', 'conflict', 'invalid-input')
const checks = list(item => record(item, {
  command: text, exitCode: code => code === null || Number.isSafeInteger(code)
}, 'Check'), 1, item => item.command)

function Goal(value) {
  return record(value, {
    ...scope, request: text, maxParallel: positive(3)
  }, 'Goal')
}

function Acceptance(value) {
  return record(value, {
    acceptanceId: id, taskId: id, scenario: text, expected: text
  }, 'Acceptance')
}

function Task(value) {
  return record(value, {
    ...taskScope, role: oneOf('rules', 'engine', 'editor', 'qa'), goal: text,
    dependsOn: list(id), allowedPaths: list(text), readOnlyPaths: list(text),
    workspace: path => path === null || text(path),
    requiredChecks: list(text, 1), deliverables: list(kind, 1),
    budget: data => record(data, {
      maxAttempts: positive(10), maxMinutes: positive(1440)
    }, 'Budget'),
    state: oneOf('queued')
  }, 'Task')
}

function Artifact(value) {
  return record(value, {
    ...taskScope, attempt, artifactId: id, kind, sha256: digest, createdAt: time,
    visibility: oneOf('internal', 'creator-preview', 'player-public'),
    inputs: list(id), validation: oneOf('pending'), allowedActions: list(oneOf('review', 'integrate'), 1)
  }, 'Artifact')
}

function Decision(value) {
  return record(value, {
    ...taskScope, decisionId: id, choice: oneOf('resume', 'cancel'), reason: text, decidedAt: time
  }, 'Decision')
}

function result(value) {
  return record(value, {
    status: oneOf('ready_for_review', 'failed'), changedPaths: list(text),
    artifactIds: list(id), checks, failure: code => code === null || failure(code),
    risks: list(text), nextStep: text
  }, 'Result')
}

const payload = {
  'task.started': data => data === null,
  'task.blocked': text,
  'decision.recorded': Decision,
  'artifact.ready': Artifact,
  'task.submitted': result,
  'task.failed': result,
  'task.integrated': data => list(item => record(item, {
    artifactId: id, sha256: digest
  }, 'Digest'), 1, item => item.artifactId)(data),
  'validation.passed': data => record(data, { checks, acceptanceIds: list(id) }, 'Validation'),
  'validation.failed': result,
  'job.cancelled': text,
  'job.completed': data => data === null
}

function Event(value) {
  check(value && typeof value.type === 'string' && Object.hasOwn(payload, value.type), 'Unknown event')
  const target = value.type.startsWith('job.') ? scope : { ...taskScope, attempt }
  return record(value, {
    ...target, eventId: id, idempotencyKey: id, at: time, type: text, data: payload[value.type]
  }, 'Event')
}

function Plan(value) {
  return record(value, {
    goal: Goal, acceptance: list(Acceptance, 1, item => item.acceptanceId),
    tasks: list(Task, 1, item => item.taskId)
  }, 'Plan')
}

module.exports = { Goal, Acceptance, Task, Artifact, Decision, Event, Plan, check }
