'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { validatePlan, checkPaths } = require('./plan.cjs')
const { forest, keys, planRequest } = require('./fixtures.cjs')

function fixture(request = forest) {
  return planRequest({ jobId: 'demo', baseRevision: 'r1', request })
}

test('both examples plan a fork and a join, even if QA is listed first', () => {
  for (const request of [forest, keys]) {
    const plan = fixture(request)
    plan.tasks.reverse()
    assert.deepEqual(validatePlan(plan), ['rules', 'editor', 'engine', 'qa'])
    const cases = plan.acceptance.map(item => item.acceptanceId)
    assert.ok(cases.includes(request === forest ? 'remix' : 'repeat'))
    assert.ok(cases.includes('timeout') && cases.includes('offline'))
  }
  assert.throws(() => fixture('unmapped'), /Unknown fixture/)
})

test('the entire graph must be valid before any work can start', () => {
  for (const edit of [
    p => { p.tasks.push(p.tasks[0]) },
    p => { p.tasks[0].dependsOn = ['qa'] },
    p => { p.tasks[1].dependsOn = ['engine'] },
    p => { p.tasks[2].dependsOn = ['absent'] },
    p => { p.tasks[1].jobId = 'different' },
    p => { p.tasks[2].baseRevision = 'r2' },
    p => { p.tasks[1].budget.maxAttempts = 0 },
    p => { p.goal.maxParallel = 0 },
    p => { p.tasks[0].state = 'verified' },
    p => { p.acceptance[0].taskId = 'absent' },
    p => { p.acceptance.push(p.acceptance[0]) }
  ]) {
    const plan = fixture()
    edit(plan)
    assert.throws(() => validatePlan(plan))
  }
})

test('roles cannot borrow another workspace, command, deliverable or write grant', () => {
  for (const edit of [
    (a, b) => { a.workspace = b.workspace.toLowerCase() },
    (a, b) => { a.requiredChecks = b.requiredChecks },
    (a, b) => { b.deliverables = a.deliverables },
    (a, b) => { a.allowedPaths = b.allowedPaths },
    a => { a.readOnlyPaths = a.allowedPaths },
    (a, b, c, qa) => { qa.allowedPaths = c.allowedPaths },
    (a, b, c, qa) => { qa.workspace = c.workspace }
  ]) {
    const plan = fixture()
    edit(...plan.tasks)
    assert.throws(() => validatePlan(plan))
  }
})

test('writer grants compare entire path segments and ignore case', () => {
  const plan = fixture()
  const editor = plan.tasks[2]
  const parent = editor.allowedPaths[0].slice(0, -2)
  editor.allowedPaths = [parent + 'panel.js', parent + 'ui/**']
  const other = { ...editor, taskId: 'view', workspace: '.worktrees/view', allowedPaths: [parent + 'ui2/**'] }
  plan.tasks.push(other)
  validatePlan(plan)
  checkPaths(editor, [parent + 'ui/page.js'])
  assert.throws(() => checkPaths(editor, [parent + 'ui2/page.js']))
  for (const suffix of ['../example', './child', '/double', 'example.', 'foo:bar', 'AUX.txt', 'page*', 'x\\y']) {
    assert.throws(() => checkPaths(editor, [parent + 'ui/' + suffix]), /Unsafe path/)
  }
  for (const suffix of ['**', 'PANEL.js', 'panel.js/child', 'UI/page.js', 'ui/**']) {
    other.allowedPaths = [parent + suffix]
    assert.throws(() => validatePlan(plan), /Overlapping/)
  }
})
