'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readdirSync, readFileSync} = require('node:fs')
const {join} = require('node:path')

const workflows = join(__dirname, '..', '.github', 'workflows')

// Only these test steps have been reviewed. Reject new workflows, job-level
// calls and multi-line commands until their use on hosted runners is checked.
function checkWorkflow(source) {
  const allowed = [
    /^name: [\w -]+$/,
    /^on:$/, /^  workflow_dispatch:$/,
    /^permissions:$/, /^  contents: read$/,
    /^jobs:$/, /^  test:$/, /^    runs-on: ubuntu-latest$/, /^    steps:$/,
    /^      - uses: actions\/checkout@v\d+$/,
    /^      - uses: actions\/setup-node@v\d+$/,
    /^        with:$/, /^          node-version: \d+$/,
    /^      - run: node --test tools\/local-policy\.test\.cjs tools\/release\.test\.cjs$/
  ]
  const lines = source.split(/\r?\n/).filter(line => !/^\s*(#.*)?$/.test(line))
  assert.equal(lines.length, allowed.length, 'Only manual read-only test jobs are permitted')
  for (const [i, pattern] of allowed.entries()) {
    assert.ok(pattern.test(lines[i]), 'Review workflow instruction ' + (i + 1))
  }
}

test('GitHub Actions only runs the approved read-only tests on request', () => {
  const files = readdirSync(workflows).filter(name => /\.ya?ml$/i.test(name))
  assert.deepEqual(files, ['release.yml'], 'Review new workflows for local-only packaging')
  checkWorkflow(readFileSync(join(workflows, files[0]), 'utf8'))
})

test('automatic triggers, builds, uploads and reusable jobs are rejected', () => {
  const source = readFileSync(join(workflows, 'release.yml'), 'utf8')
  for (const [before, after] of [
    ['workflow_dispatch:', 'push:'],
    ['contents: read', 'contents: write'],
    ['node --test', 'pnpm run package && node --test'],
    ['node --test', 'pwsh -File tools/package-local.ps1\n      - run: node --test'],
    ['actions/checkout', 'actions/upload-artifact'],
    ['runs-on: ubuntu-latest', 'uses: ./.github/workflows/build.yml']
  ]) {
    assert.throws(() => checkWorkflow(source.replace(before, after)), assert.AssertionError)
  }
})
