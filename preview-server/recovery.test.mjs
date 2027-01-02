import assert from 'node:assert/strict'
import { createHash, X509Certificate } from 'node:crypto'
import { test } from 'node:test'
import launchBrowser from '../work/browser.cjs'
import { publish } from './publish.mjs'
import { gameRoute } from '../work/src/cloud-route.mjs'
import { setup, observe, records, cover, dbName, ready, playToWin } from './fixture.mjs'

const manifest = records[0].manifestHash
const objectPath = '/__tb_cache__/public/'

async function open(t, browser, url) {
  const context = await browser.newContext()
  t.after(() => context.close())
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const requests = []
  await page.addInitScript(() => {
    window.scriptViolations = []
    document.addEventListener('securitypolicyviolation', event => {
      if (event.effectiveDirective.startsWith('script-src')) {
        window.scriptViolations.push([event.effectiveDirective, event.lineNumber])
      }
    })
  })
  page.on('request', request => requests.push(new URL(request.url()).pathname))
  const downloads = () => requests.filter(p => p.startsWith('/objects/')).map(p => p.split('/').pop())
  await observe(page)
  await page.goto(url)
  return { page, context, requests, downloads }
}

// Exercise the actual v1 stores. An r205 index has no signed offline proof.
async function inspect(page, legacy = false) {
  return page.evaluate(async ({ dbName, legacy }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction('installs', 'readwrite')
    const store = tx.objectStore('installs')
    const request = store.getAll()
    request.onsuccess = () => {
      if (legacy) for (const { releaseId, manifestHash, urls, sizes, used } of request.result) {
        store.put({ releaseId, manifestHash, urls, sizes, used })
      }
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
    })
    db.close()
    const cache = await caches.open(dbName + '-objects')
    return { rows: request.result.map(r => r.manifestHash), objects: (await cache.keys()).map(k => k.url.split('/').pop()).sort() }
  }, { dbName, legacy })
}

async function failed(page, code) {
  await page.waitForSelector('#play[data-state="Failed"]')
  assert.match(await page.locator('#notice').textContent(), code)
  assert.equal(await page.evaluate(() => window.liveWorkers), 0)
}

test('A03 HTTPS recovery with independent browser profiles', async t => {
  const { api, origin, keys } = await setup(t)
  const { releaseId } = await publish(api, '1.0.0')
  const next = await publish(api, '1.0.1')
  const link = origin + '/play/' + releaseId
  const spki = new X509Certificate(keys.tls.cert).publicKey.export({ type: 'spki', format: 'der' })
  const browser = await launchBrowser({ previewSpki: createHash('sha256').update(spki).digest('base64') })
  t.after(() => browser.close())

  await t.test('local games stay playable, explicit release takes precedence over game', async t => {
    assert.deepEqual(gameRoute({ game: 'snake' }), { kind: 'local', game: 'snake' })
    assert.deepEqual(gameRoute({ releaseId, game: 'tap' }), { kind: 'cloud', releaseId })
    const { page, requests } = await open(t, browser, origin + '/?game=snake')
    await page.locator('[data-a="launch"]').first().click()
    await page.waitForSelector('#board[data-state=run]')
    assert.equal(await page.evaluate(() => chosen), 'classic-snake')
    assert.deepEqual(await page.evaluate(() => window.scriptViolations), [])
    await page.goto(origin + '/?game=tap')
    await page.locator('[data-a="launch"]').first().click()
    await page.waitForSelector('#board[data-state=run]')
    assert.equal(await page.evaluate(() => chosen), 'wood')
    assert.deepEqual(await page.evaluate(() => window.scriptViolations), [])
    assert.equal(await page.evaluate(() => lookup(chosen).cfg.target), 12)
    assert.ok(!requests.some(path => path.startsWith('/api/') || path.startsWith('/objects/')))
    await page.goto(origin + '/?game=snake&releaseId=' + releaseId)
    await ready(page)
    assert.equal(await page.evaluate(() => window.score), '0 / 12')
    await page.goto(origin + '/?game=snake&release=invalid')
    await failed(page, /INVALID_RELEASE/)
  })

  await t.test('two cold installs of one fixed link, r205 index reuse, orphan cleanup and eviction repair', async t => {
    const a = await open(t, browser, link)
    await ready(a.page)
    const b = await open(t, browser, link)
    await ready(b.page)
    const complete = { rows: [manifest], objects: [manifest, cover].sort() }
    for (const device of [a, b]) {
      assert.deepEqual(device.downloads(), [manifest, cover])
      assert.equal(await device.page.evaluate(() => window.score), '0 / 12')
      assert.deepEqual(await inspect(device.page), complete)
    }
    await inspect(a.page, true)
    await a.page.evaluate(async name => (await caches.open(name + '-objects')).put('/orphan', new Response('interrupted')), dbName)
    await a.page.reload()
    await ready(a.page)
    assert.deepEqual(await inspect(a.page), complete)
    assert.deepEqual(a.downloads(), [manifest, cover])
    await a.page.evaluate(name => caches.delete(name + '-objects'), dbName)
    assert.deepEqual(await inspect(a.page), { rows: [manifest], objects: [] })
    assert.deepEqual(await inspect(b.page), complete)
    await a.page.reload()
    await ready(a.page)
    assert.deepEqual(a.downloads(), [manifest, cover, manifest, cover])
    assert.deepEqual(await inspect(a.page), complete)
    assert.deepEqual(b.downloads(), [manifest, cover])
  })

  await t.test('cancel an in-flight object, re-enter that release and ignore late completion', async t => {
    const { page } = await open(t, browser, origin)
    await page.waitForSelector('.card')
    const result = await page.evaluate(async id => {
      const { CloudLoader } = await import('/cloud-loader.js')
      const states = [], frames = []
      const loader = new CloudLoader(s => states.push(s), f => frames.push(f.tick))
      const original = window.fetch
      let unblock, intercepted, aborted = false
      const pending = new Promise(resolve => { intercepted = resolve })
      window.fetch = async (url, options) => {
        if (!url.pathname.startsWith('/objects/')) return original(url, options)
        window.fetch = original
        options.signal.addEventListener('abort', () => { aborted = true })
        const response = await original(url, options)
        // Simulate a callback which completes even after its request was aborted.
        const bytes = await response.arrayBuffer()
        intercepted()
        await new Promise(resolve => { unblock = resolve })
        return new Response(bytes)
      }
      const first = loader.prepare(id)
      await pending
      const generation = loader.generation
      const second = loader.prepare(id)
      unblock()
      await Promise.all([first, second])
      const snapshot = { aborted, changed: loader.generation > generation, states: [...states], frames }
      loader.dispose()
      return snapshot
    }, releaseId)
    assert.deepEqual(result, { aborted: true, changed: true, frames: [0], states: [
      'Resolving', 'Fetching', 'Cancelled', 'Disposed', 'Idle', 'Resolving', 'Fetching', 'Verifying', 'Instantiating', 'Ready'
    ] })
    assert.equal(await page.evaluate(() => window.liveWorkers), 0)
  })

  await t.test('a stalled ABI request times out, terminates and allows a new worker', async t => {
    const { page } = await open(t, browser, link)
    await ready(page)
    await page.evaluate(() => {
      const send = Worker.prototype.postMessage
      Worker.prototype.postMessage = function (message) {
        if (message.op !== 'start') return send.call(this, message)
        Worker.prototype.postMessage = send
      }
    })
    await page.locator('#action').click()
    await failed(page, /WORKER_TIMEOUT/)
    await page.locator('#action').click()
    await ready(page)
    assert.equal(await page.evaluate(() => window.liveWorkers), 1)
  })

  await t.test('interrupted after manifest, no partial install, full refetch on reconnect', async t => {
    const { page, context, downloads } = await open(t, browser, origin)
    await page.waitForSelector('.card')
    await page.route('**/objects/**/' + cover + '*', async route => {
      await context.setOffline(true)
      await route.abort('internetdisconnected')
    })
    await page.goto(link)
    await failed(page, /Fetching.*OFFLINE/)
    assert.deepEqual(await inspect(page), { rows: [], objects: [] })
    await context.setOffline(false)
    await page.unrouteAll()
    await page.locator('#action').click()
    await ready(page)
    assert.deepEqual(downloads().slice(-2), [manifest, cover])
  })

  await t.test('objects precede index, a failed IDB commit leaves no partial install', async t => {
    const { page } = await open(t, browser, origin)
    await page.waitForSelector('.card')
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put
      const write = Cache.prototype.put
      window.writes = []
      Cache.prototype.put = async function (...args) {
        await write.apply(this, args)
        window.writes.push('object')
      }
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'installs') {
          window.writes.push('index')
          IDBObjectStore.prototype.put = put
          throw new DOMException('simulated quota', 'QuotaExceededError')
        }
        return put.apply(this, args)
      }
    })
    await page.goto(link)
    await failed(page, /存储空间不足/)
    assert.deepEqual(await page.evaluate(() => window.writes), ['object', 'object', 'index'])
    assert.deepEqual(await inspect(page), { rows: [], objects: [] })
    await page.locator('#action').click()
    await ready(page)
  })

  await t.test('warm offline restart, cold offline refusal and no fallback on online denial', async t => {
    const { page, context, requests, downloads } = await open(t, browser, link)
    await ready(page)
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
    const before = requests.filter(p => p.startsWith('/api/')).length
    await context.setOffline(true)
    await page.reload()
    await ready(page)
    assert.match(await page.locator('.channel').textContent(), /离线/)
    await playToWin(page, 12)
    await page.goto(origin + '/play/' + next.releaseId)
    await failed(page, /Resolving.*OFFLINE/)
    assert.equal(requests.filter(p => p.startsWith('/api/')).length, before)
    assert.deepEqual(downloads(), [manifest, cover])
    await context.setOffline(false)
    await page.route('**/launches', route => route.fulfill({ status: 403, json: { code: 'ACCESS_DENIED' } }))
    await page.goto(link)
    await failed(page, /ACCESS_DENIED/)
    assert.deepEqual(downloads(), [manifest, cover])
    await context.setOffline(true)
    await page.locator('#action').click()
    await failed(page, /OFFLINE_NOT_INSTALLED/)
  })
})
