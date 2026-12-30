'use strict'
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const test = require('node:test')

test('PHP service and MySQL dashboard on a local demo database', async t => {
  assert.equal(process.env.TB_DEMO, '1')
  assert.match(process.env.TB_DB_NAME || '', /_test$/)
  const origin = 'http://127.0.0.1:34806'
  const proc = spawn('php', ['-S', '127.0.0.1:34806', '-t', 'server/php/public', 'server/php/public/index.php'],
    { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
  t.after(async () => {
    if (proc.exitCode == null && proc.signalCode == null) {
      const done = once(proc, 'exit')
      proc.kill()
      await done
    }
  })
  const [ready] = await once(proc.stderr, 'data')
  assert.match(ready.toString(), /started/)
  let session = ''
  async function request(path, body, status = 200) {
    const headers = { Origin: origin, 'Content-Type': 'application/json', Cookie: session }
    const res = await fetch(origin + path, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) })
    assert.equal(res.status, status, path)
    if (res.headers.has('set-cookie')) session = res.headers.get('set-cookie').split(';')[0]
    return res
  }
  await request('/admin/')
  await request('/')
  await request('/api/admin/overview', undefined, 401)
  const catalog = await (await request('/api/catalog')).json()
  assert.equal(catalog.demo, true)
  await request('/api/demo', {})
  for (const page of ['overview','users','settings','ledger','jobs','audit','reviews','models','costs','costs.csv']) {
    await request('/api/admin/' + page)
  }
  await request('/api/logout', {})
  await request('/api/admin/costs', undefined, 401)
})
