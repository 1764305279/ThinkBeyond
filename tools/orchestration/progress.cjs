'use strict'

const { readFileSync } = require('node:fs')
const { check } = require('./contracts.cjs')
const { restoreJob } = require('./job.cjs')

function nextStep(state, groups, total) {
  if (state !== 'running') return null
  const { ready, running, blocked, awaitingReview, finished } = groups
  if (finished.length === total) return '全部任务已验证，记录 job.completed'
  const decision = blocked.find(task => task.reason === 'decision')
  if (decision) return `确认 ${decision.taskId} 的阻塞问题，记录继续或取消的决定`
  const stopped = blocked.find(task => task.reason === 'stopped')
  if (stopped) return `检查 ${stopped.taskId} 的失败原因，重新规划或取消作业`
  const review = awaitingReview[0]
  if (review?.state === 'ready_for_review') return `复核 ${review.taskId} 的产物和摘要，再决定是否集成`
  if (review) return `核对 ${review.taskId} 的检查结果和验收项，记录验证结果`
  const task = ready[0]
  if (task) return `${task.attempt ? '重试' : '启动'} ${task.taskId}，第 ${task.nextAttempt} 次尝试`
  const active = running.map(item => item.taskId).join('、')
  return `等待 ${active} 返回结果，保留原尝试编号`
}

// Classify the scheduler's projection. Never infer completion from a submitted result.
function progress(job) {
  const { goal, state, tasks, ready, stopped, acceptance, decisions } = job.view()
  const { events } = job.snapshot()
  const last = events.at(-1)
  const lastEvent = last ? { eventId: last.eventId, type: last.type, at: last.at } : null
  if (last?.taskId) Object.assign(lastEvent, { taskId: last.taskId, attempt: last.attempt })
  const verified = new Set(tasks.filter(t => t.state === 'verified').map(t => t.taskId))
  const groups = { ready: [], running: [], blocked: [], awaitingReview: [], finished: [] }
  for (const { taskId, role, state, attempt, result, dependsOn } of tasks) {
    const item = { taskId, role, state, attempt }
    if (state === 'failed') item.failure = result.failure
    if (ready.includes(taskId)) {
      groups.ready.push({ ...item, nextAttempt: attempt + 1 })
    } else if (state === 'running') {
      groups.running.push(item)
    } else if (state === 'ready_for_review' || state === 'integrated') {
      groups.awaitingReview.push(item)
    } else if (state === 'verified' || state === 'cancelled') {
      groups.finished.push(item)
    } else if (state === 'blocked') {
      groups.blocked.push({ ...item, reason: 'decision' })
    } else if (stopped.includes(taskId)) {
      groups.blocked.push({ ...item, reason: 'stopped' })
    } else {
      const waitingFor = dependsOn.filter(id => !verified.has(id))
      groups.blocked.push({ ...item, reason: waitingFor.length ? 'dependencies' : 'capacity', waitingFor })
    }
  }
  return {
    simulation: true, jobId: goal.jobId, baseRevision: goal.baseRevision, state,
    events: events.length, lastEvent,
    decisions: decisions.length, cases: acceptance.length,
    verifiedCases: acceptance.filter(item => verified.has(item.taskId)).length,
    ...groups, nextStep: nextStep(state, groups, tasks.length)
  }
}

function main(args) {
  const [jobId, baseRevision, option] = args
  if (!jobId || !baseRevision || process.stdin.isTTY ||
    args.length > 3 || (args.length === 3 && option !== '--snapshot')) {
    console.error('用法：从标准输入读取快照，node tools/orchestration/progress.cjs <jobId> <baseRevision> [--snapshot]')
    process.exitCode = 2
    return
  }
  let phase = '读取 JSON 快照'
  try {
    const input = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''))
    const { deliveries = [], ...snapshot } = input
    check(Object.keys(snapshot).every(key => ['version', 'plan', 'events'].includes(key)) &&
      Array.isArray(deliveries), 'Invalid recovery input')
    phase = '核对作业 ID、基线、计划和历史事件'
    const job = restoreJob(snapshot, { jobId, baseRevision })
    // New deliveries can repeat an acknowledged event. Stored history must remain canonical.
    for (const [index, event] of deliveries.entries()) {
      phase = `追加第 ${index + 1} 条投递事件`
      job.append(event)
    }
    phase = '输出恢复结果'
    console.log(JSON.stringify(option ? job.snapshot() : progress(job), null, 2))
  } catch {
    // JSON parse errors can include untrusted input.
    console.error(`恢复作业失败，未能${phase}。`)
    process.exitCode = 1
  }
}

if (require.main === module) main(process.argv.slice(2))

module.exports = { progress }
