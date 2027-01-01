// Publish only repository locations and fixed categories, never test data or browser logs.
const path = require('node:path')

module.exports = async function * report(events) {
  for await (const {type, data} of events) {
    if (type === 'test:summary' && !data.file) {
      yield 'Tests passed: ' + data.counts.passed + ', failed: ' + data.counts.failed + '\n'
    }
    if (type !== 'test:fail' || data.todo || data.skip) continue
    const file = path.relative(process.cwd(), data.file || '').replaceAll('\\', '/')
    const error = data.details?.error
    const cause = error?.cause || error
    const kind = /timeout|timed out/i.test(cause?.message) ? 'timeout'
      : cause?.code === 'ERR_ASSERTION' ? 'assertion' : 'test failure'
    if (!/^(?:work|server\/php|tools)\/(?:[\w-]+\/)*[\w.-]+\.cjs$/.test(file)) {
      yield '::error title=Regression::' + kind + '\n'
      continue
    }
    const frame = String(cause?.stack || '').replaceAll('\\', '/').split('\n').slice(1)
      .find(line => line.includes('/' + file + ':'))
    const line = frame?.match(/:(\d+):\d+\)?$/)?.[1] || (Number.isInteger(data.line) ? data.line : 1)
    yield '::error file=' + file + ',line=' + line + ',title=Regression::' + file + ':' + line + ' ' + kind + '\n'
  }
}
