'use strict'

const { check } = require('./contracts.cjs')
const { roleDefaults, validatePlan } = require('./plan.cjs')

const forest = '做一个森林寻宝游戏，30 秒内点击 12 只萤火虫'
const keys = '做一个收集三把钥匙才能开门的游戏'
const scenarios = new Map([
  [forest, [
    ['target', 'engine', '从零开始连续点中 12 只萤火虫', '前 11 次不结算，第 12 次成功'],
    ['empty', 'engine', '点击空处', '已收集数量不变'],
    ['timeout', 'engine', '零操作经过 30 秒', '超时失败'],
    ['change', 'editor', '将目标调整为 8 只后撤销', '预览先变成 8，再恢复为 12'],
    ['remix', 'qa', '从允许二创的版本另存一份目标为 8 只的作品', '原版仍为 12 只，新作保留署名和来源']
  ]],
  [keys, [
    ['early', 'engine', '拿到两把钥匙后触碰门', '门仍然关闭'],
    ['repeat', 'engine', '再次触碰同一把钥匙', '已收集数量不变'],
    ['unlock', 'engine', '收集三把不同钥匙后到门口', '开门并成功结算'],
    ['timeout', 'engine', '时间用完仍缺少钥匙', '超时失败'],
    ['restart', 'editor', '结算后重开', '门关闭且钥匙清零']
  ]]
])

// Exact requests for simulation only. The cases are expectations, never game logic.
function planRequest({ jobId, baseRevision, request }) {
  const cases = scenarios.get(request)
  check(cases, 'Unknown fixture request')
  function task(role, goal, dependsOn) {
    const grants = roleDefaults(role)
    return {
      ...grants, jobId, baseRevision, taskId: role, role, goal, dependsOn,
      workspace: grants.allowedPaths.length ? '.worktrees/' + jobId + '-' + role : null,
      readOnlyPaths: role === 'rules' ? [] : roleDefaults('rules').allowedPaths,
      budget: { maxAttempts: 2, maxMinutes: 30 }, state: 'queued'
    }
  }
  const acceptance = [
    ['proposal', 'rules', '从原始请求生成提案', request],
    ...cases,
    ['offline', 'qa', '断网打开导出副本并试玩', '可开始、暂停和重开，副本不含诊断和私有对话']
  ].map(([acceptanceId, taskId, scenario, expected]) => ({ acceptanceId, taskId, scenario, expected }))

  const plan = {
    goal: { jobId, baseRevision, request, maxParallel: 2 },
    acceptance,
    tasks: [
      task('rules', '确定协议和稳定对象 ID', []),
      task('engine', '检查规则、结算和回放', ['rules']),
      task('editor', '检查预览和编辑', ['rules']),
      task('qa', '验证离线候选', ['engine', 'editor'])
    ]
  }
  validatePlan(plan)
  return plan
}

module.exports = { forest, keys, planRequest }
