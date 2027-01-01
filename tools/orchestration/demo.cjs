'use strict'

const { createHash } = require('node:crypto')
const { forest, keys, planRequest } = require('./fixtures.cjs')
const { createJob, restoreJob } = require('./job.cjs')

// A deterministic coordinator for two fixtures. No filesystem, process or network adapter.
function simulate(name, { stopAfterFailure = false } = {}) {
  const request = new Map([['forest', forest], ['keys', keys]]).get(name)
  const scope = { jobId: 'simulation-' + name, baseRevision: 'example-r1' }
  const plan = planRequest({ ...scope, request })
  let job = createJob(plan)
  let serial = 0
  const at = () => new Date(Date.UTC(2026, 11, 30, 0, 0, serial)).toISOString()
  const taskFor = id => job.view().tasks.find(task => task.taskId === id)

  function send(type, taskId, data = null) {
    const target = taskId ? { taskId, attempt: taskFor(taskId).attempt + Number(type === 'task.started') } : {}
    const event = {
      ...scope, ...target, eventId: 'e-' + serial, idempotencyKey: 'step-' + serial, at: at(), type, data
    }
    job.append(event)
    serial++
  }

  function complete(id) {
    const task = taskFor(id)
    const { attempt, requiredChecks, deliverables, dependsOn } = task
    const inputs = dependsOn.flatMap(dep => taskFor(dep).result.artifactIds)
    const digests = []
    for (const kind of deliverables) {
      const artifactId = [id, attempt, kind].join('-')
      const bytes = JSON.stringify({ ...scope, artifactId, inputs, simulated: true })
      const sha256 = createHash('sha256').update(bytes).digest('hex')
      send('artifact.ready', id, {
        ...scope, artifactId, taskId: id, attempt, kind, sha256, createdAt: at(), inputs,
        visibility: 'internal', validation: 'pending', allowedActions: ['review', 'integrate']
      })
      digests.push({ artifactId, sha256 })
    }
    const changedPaths = task.allowedPaths.map(grant => grant.replace('**', 'example.txt'))
    const checks = requiredChecks.map(command => ({ command, exitCode: 0 }))
    send('task.submitted', id, {
      status: 'ready_for_review', changedPaths, artifactIds: digests.map(d => d.artifactId),
      checks, failure: null, risks: ['模拟结果，未执行真实游戏测试'], nextStep: '核对候选产物'
    })
    send('task.integrated', id, digests)
    const acceptanceIds = plan.acceptance.filter(item => item.taskId === id).map(item => item.acceptanceId)
    send('validation.passed', id, { checks, acceptanceIds })
  }

  for (const id of job.view().ready) send('task.started', id)
  complete('rules')
  for (const id of job.view().ready) send('task.started', id)
  send('task.failed', 'engine', {
    status: 'failed', changedPaths: [], artifactIds: [],
    checks: [{ command: taskFor('engine').requiredChecks[0], exitCode: 1 }],
    failure: 'checks', risks: ['注入一次模拟失败'], nextStep: '恢复后重试'
  })
  if (stopAfterFailure) return job
  job = restoreJob(JSON.parse(JSON.stringify(job.snapshot())), scope)
  for (const id of job.view().ready) send('task.started', id)
  complete('editor')
  complete('engine')
  for (const id of job.view().ready) send('task.started', id)
  complete('qa')
  send('job.completed')
  return job
}

if (require.main === module) {
  const name = process.argv[2] || 'forest'
  const format = process.argv[3] || 'summary'
  if (!['forest', 'keys'].includes(name) || !['summary', 'snapshot', 'checkpoint'].includes(format) || process.argv.length > 4) {
    console.error('用法：node tools/orchestration/demo.cjs [forest|keys] [summary|snapshot|checkpoint]')
    process.exitCode = 2
  } else {
    const job = simulate(name, { stopAfterFailure: format === 'checkpoint' })
    const { goal, tasks, state, acceptance, artifacts } = job.view()
    const summary = {
      simulation: true, goal, state, tasks: tasks.map(({ taskId, attempt, state }) => ({ taskId, attempt, state })),
      cases: acceptance.length, artifacts: artifacts.length, events: job.snapshot().events.length
    }
    console.log(JSON.stringify(format === 'summary' ? summary : job.snapshot(), null, 2))
  }
}

module.exports = { simulate }
