'use strict'

const { Plan, check } = require('./contracts.cjs')

// Exact repo-relative file or a single trailing /** directory grant.
const roles = {
  rules: {
    roots: ['crates/weft-spec', 'crates/weft-rules'],
    checks: ['cargo test -p weft-spec --locked', 'cargo test -p weft-rules --locked'],
    kinds: ['proposal', 'patch', 'tests']
  },
  engine: {
    roots: ['crates/weft-engine'],
    checks: ['cargo test -p weft-engine --locked'],
    kinds: ['patch', 'tests', 'replay-fixture']
  },
  editor: {
    roots: ['work/src', 'crates/weft-wasm'],
    checks: ['node --test work/wasm.test.cjs', 'pnpm test', 'pnpm run test:browser'],
    kinds: ['patch', 'tests']
  },
  qa: {
    roots: [], checks: ['pnpm test', 'pnpm run test:browser'], kinds: ['test-report']
  }
}
const readable = Object.values(roles).flatMap(role => role.roots)

function roleDefaults(role) {
  const { roots, checks, kinds } = roles[role]
  return {
    allowedPaths: roots.map(root => root + '/**'),
    requiredChecks: checks.slice(),
    deliverables: kinds.slice()
  }
}
const excluded = new Set(['node_modules', 'target', 'dist', 'outputs', 'logs', 'cache', 'handoff.md'])

function parsePath(path, grant) {
  const tree = grant && path.endsWith('/**')
  const name = (tree ? path.slice(0, -3) : path).normalize('NFC').toLowerCase()
  for (const part of name.split('/')) {
    check(/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(part) && !part.endsWith('.') &&
      !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/.test(part) &&
      !excluded.has(part) && !/\.(log|pem|key|db|sqlite)$/.test(part), 'Unsafe path')
  }
  return { name, tree }
}

function contains(grant, target) {
  return grant.tree ? target.name.startsWith(grant.name + '/') ||
    (target.tree && target.name === grant.name) : target.name === grant.name
}

function permitted(grant, roots) {
  return roots.some(name => contains({ name, tree: true }, grant))
}

function checkPaths(task, changedPaths) {
  const grants = task.allowedPaths.map(path => parsePath(path, true))
  const seen = new Set()
  for (const path of changedPaths) {
    const file = parsePath(path, false)
    check(!seen.has(file.name) && grants.some(grant => contains(grant, file)), 'Path outside task grant or duplicate')
    seen.add(file.name)
  }
}

function sameScope(goal, value) {
  check(value.jobId === goal.jobId && value.baseRevision === goal.baseRevision, 'Wrong job or stale revision')
}

function validatePlan(plan) {
  Plan(plan)
  const { goal, tasks, acceptance } = plan
  const writers = []
  const workspaces = new Set()
  const graph = new Map(tasks.map(task => [task.taskId, task]))
  for (const task of tasks) {
    sameScope(goal, task)
    const role = roles[task.role]
    check(task.requiredChecks.every(cmd => role.checks.includes(cmd)), 'Unregistered check')
    check(task.deliverables.every(kind => role.kinds.includes(kind)), 'Invalid role deliverable')
    check(task.dependsOn.every(id => graph.has(id)), 'Missing dependency')
    const reads = task.readOnlyPaths.map(path => parsePath(path, true))
    check(reads.every(path => permitted(path, readable)), 'Invalid read scope')
    if (task.role === 'qa') {
      check(task.workspace === null && !task.allowedPaths.length, 'QA is read-only')
      continue
    }

    check(task.allowedPaths.length && task.workspace?.startsWith('.worktrees/'), 'Missing isolated workspace')
    const workspace = task.workspace.slice('.worktrees/'.length)
    check(!workspace.includes('/'), 'Expected sibling worktrees')
    const { name } = parsePath(workspace, false)
    check(!workspaces.has(name), 'Shared workspace')
    workspaces.add(name)
    for (const path of task.allowedPaths) {
      const grant = parsePath(path, true)
      check(permitted(grant, role.roots), 'Invalid write scope')
      // A declared file cannot also be the parent directory of another writer.
      const overlaps = other => other.name === grant.name || other.name.startsWith(grant.name + '/') ||
        grant.name.startsWith(other.name + '/')
      check(!writers.some(overlaps) && !reads.some(overlaps), 'Overlapping path grants')
      writers.push(grant)
    }
  }
  check(acceptance.every(item => graph.has(item.taskId)), 'Unknown acceptance owner')

  // Deterministic topological order, including disconnected components.
  const order = []
  const done = new Set()
  while (done.size < tasks.length) {
    const ready = tasks.filter(task => !done.has(task.taskId) && task.dependsOn.every(id => done.has(id)))
    check(ready.length, 'Dependency cycle')
    for (const { taskId } of ready) {
      done.add(taskId)
      order.push(taskId)
    }
  }
  return order
}

module.exports = { validatePlan, sameScope, checkPaths, roleDefaults }
