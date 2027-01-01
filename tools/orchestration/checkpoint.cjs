'use strict'

const fs = require('node:fs')
const { join } = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const { isDeepStrictEqual } = require('node:util')
const { check } = require('./contracts.cjs')
const { restoreJob } = require('./job.cjs')

const fileName = generation => `checkpoint-${generation}.json`

function latest(directory) {
  const names = new Set(fs.readdirSync(directory).filter(name => name.startsWith('checkpoint-')))
  for (let i = 1; i <= names.size; i++) check(names.has(fileName(i)), 'Broken checkpoint sequence')
  return names.size
}

function checksum(generation, snapshot) {
  return createHash('sha256').update(JSON.stringify({ generation, snapshot })).digest('hex')
}

function loadCheckpoint(directory, expected, generation = latest(directory)) {
  check(generation > 0, 'No checkpoint')
  const file = join(directory, fileName(generation))
  check(fs.lstatSync(file).isFile(), 'Expected a checkpoint file')
  const bytes = fs.readFileSync(file)
  const record = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  check(record.generation === generation && record.sha256 === checksum(generation, record.snapshot),
    'Damaged checkpoint')
  return restoreJob(record.snapshot, expected)
}

// Only accept a job replayed by the coordinator. A longer history must extend the entire saved prefix.
function saveCheckpoint(directory, job) {
  const snapshot = job.snapshot()
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
  const previous = latest(directory)
  if (previous) {
    const saved = loadCheckpoint(directory, snapshot.plan.goal, previous).snapshot()
    check(isDeepStrictEqual(saved.plan, snapshot.plan), 'Conflicting plan')
    check(snapshot.events.length >= saved.events.length &&
      isDeepStrictEqual(snapshot.events.slice(0, saved.events.length), saved.events), 'Stale or divergent history')
    if (snapshot.events.length === saved.events.length) return
  }

  const generation = previous + 1
  const record = { generation, snapshot, sha256: checksum(generation, snapshot) }
  const temp = join(directory, `.pending-${randomUUID()}`)
  const fd = fs.openSync(temp, 'wx', 0o600)
  try {
    try {
      fs.writeFileSync(fd, JSON.stringify(record))
      fs.fsyncSync(fd)
    } finally {
      fs.closeSync(fd)
    }
    // Publish a complete file without replacing another writer's winning generation.
    // A process killed before this link can leave only an ignored pending file.
    fs.linkSync(temp, join(directory, fileName(generation)))
  } finally {
    try { fs.unlinkSync(temp) } catch { /* A pending name is never read as a checkpoint. */ }
  }
}

module.exports = { loadCheckpoint, saveCheckpoint }
