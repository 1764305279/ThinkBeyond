import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createPublicKey, verify } from 'node:crypto'
import launchBrowser from '../work/browser.cjs'
import { canonical, profile } from '../work/src/cloud-protocol.mjs'
import { build, provision, snapshot } from './build.mjs'
import { client, publish } from './publish.mjs'
import { root, packages, sha256 } from './pack.mjs'
import { serve } from './main.mjs'

const records = JSON.parse(readFileSync(join(packages, 'hashes.json')))
const cover = '010b81fcb392e3417627cb57436580a749c566edf88575c09be102c4be9006d3'
const dbName = 'thinkbeyond-cloud-v1'

async function setup(t) {
  const dir = mkdtempSync(join(root, 'dist/preview-test-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const keys = provision(dir), playerDir = join(dir, 'web')
  const hash = build(playerDir, keys)
  const preview = await serve({ dir, port: 0, playerDir })
  const { server, origin, engineHash } = preview
  t.after(() => { server.closeAllConnections(); server.close() })
  const api = client(dir, origin)
  const launch = { ...profile, clientBuild: engineHash }
  return { api, origin, keys, launch, hash, current: () => snapshot(playerDir, keys).hash }
}

test('HTTPS v1 contract, publication authorization, immutable metadata, grants and private objects', async t => {
  const { api, launch, keys } = await setup(t)
  const games = '/api/v1/games'
  const create = (body, options) => api('POST', games, body, options)
  const game = { title: '林间微光' }
  const unauthorized = await create(game, { authorized: false })
  assert.equal(unauthorized.status, 403)
  assert.deepEqual(Object.keys(unauthorized.body).sort(), ['code', 'message', 'requestId', 'retryable'])
  assert.equal((await create({ title: '未经审核' })).body.code, 'NOT_ALLOWLISTED')
  assert.equal((await create(game, { key: '' })).status, 400)
  const first = await create(game, { key: 'administrator' })
  assert.equal(first.status, 201)
  assert.deepEqual(await create(game, { key: 'administrator' }), first)
  assert.equal((await create({ title: '变化' }, { key: 'administrator' })).body.code, 'IDEMPOTENCY_CONFLICT')
  const list = '/api/v1/catalog?channel=web'
  assert.deepEqual((await api('GET', list)).body.items, [])
  const { releaseId, status } = await publish(api, '1.0.0')
  assert.equal(status, 'approved')
  const path = '/api/v1/releases/' + releaseId
  const detail = (await api('GET', path)).body
  assert.equal(detail.title, game.title)
  assert.equal(detail.visibility, 'public')
  assert.equal(detail.manifestHash, records[0].manifestHash)
  assert.equal((await api('GET', list)).body.items[0].releaseId, releaseId)
  assert.equal((await api('GET', list + '&tag=absent')).body.items.length, 0)
  assert.equal((await api('GET', list + '&limit=51')).status, 400)
  assert.equal((await api('GET', '/preview-storage/index.json')).status, 404)
  assert.equal((await api('GET', '/objects/' + releaseId + '/' + cover)).status, 403)
  const start = body => api('POST', path + '/launches', body)
  for (const patch of [{ abi: 2 }, { features: [] }, { channel: 'mobile' }, { clientBuild: 'other' }]) {
    assert.equal((await start({ ...launch, ...patch })).status, 409)
  }
  const { proof, manifestUrl, objects } = (await start(launch)).body
  assert.ok(verify(null, Buffer.from(canonical(proof.payload)), createPublicKey(keys.key),
    Buffer.from(proof.signature, 'base64url')))
  assert.equal(sha256((await api('GET', manifestUrl)).bytes), detail.manifestHash)
  assert.equal(sha256((await api('GET', objects[cover])).bytes), cover)
  assert.equal((await api('GET', objects[cover].replace(cover, detail.manifestHash))).status, 403)
})

async function ready(page) {
  await page.waitForSelector('#play[data-state="Ready"], #play[data-state="Failed"]', { timeout: 8000 })
  assert.equal(await page.locator('#notice').textContent(), '')
  assert.ok(await page.locator('#action').isVisible())
}

async function playToWin(page, target) {
  assert.equal(await page.evaluate(() => window.score), '0 / ' + target)
  await page.locator('#action').click()
  await page.waitForSelector('#play[data-state="Running"]')
  // Click actual Rust-generated sprite centers through the canvas input adapter.
  await page.waitForFunction(() => {
    if (document.querySelector('#play').dataset.state !== 'Running') return true
    const canvas = document.querySelector('canvas')
    const rect = canvas.getBoundingClientRect()
    for (const [op, id, x, y] of window.commands) {
      if (op !== 'sprite' || id === 'bad') continue
      canvas.dispatchEvent(new PointerEvent('pointerdown', {
        pointerId: 1, clientX: rect.left + x * rect.width / 960, clientY: rect.top + y * rect.height / 540
      }))
    }
    return false
  }, null, { polling: 70, timeout: 25000 })
  assert.equal(await page.locator('#status').textContent(), '挑战成功')
  assert.equal(await page.evaluate(() => window.score), target + ' / ' + target)
}

test('frozen HTTPS player, real Worker and Rust, cold/warm, 12 → 8 → 12, repair and denial', async t => {
  const { api, origin, hash, current } = await setup(t)
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 800 } })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  const network = [], errors = []
  page.on('pageerror', error => errors.push(error.name))
  page.on('request', request => network.push(new URL(request.url()).pathname))
  const downloads = () => network.filter(path => path.startsWith('/objects/')).map(path => path.split('/').pop())
  await page.addInitScript(() => {
    window.states = []
    window.liveWorkers = 0
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        window.liveWorkers++
        this.addEventListener('message', ({ data }) => {
          if (!data.body?.frame) return
          window.commands = data.body.frame
          window.score = window.commands.find(cmd => cmd[0] === 'text')?.[1]
        })
      }
      terminate() { window.liveWorkers--; super.terminate() }
    }
    new MutationObserver(records => {
      for (const record of records) {
        window.states.push(record.target.dataset.state)
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-state'] })
  })
  const old = await publish(api, '1.0.0')
  await page.goto(origin)
  await page.waitForSelector('.card')
  assert.deepEqual(downloads(), [])
  assert.deepEqual(await page.evaluate(() => caches.keys().then(async keys =>
    Promise.all(keys.map(async name => (await (await caches.open(name)).keys()).length)))), [0])
  await page.locator('.card').click()
  await ready(page)
  assert.deepEqual(await page.evaluate(() => window.states), ['Resolving', 'Fetching', 'Verifying', 'Instantiating', 'Ready'])
  assert.deepEqual(downloads(), [records[0].manifestHash, cover])
  await context.setOffline(true)
  await playToWin(page, 12)
  await context.setOffline(false)
  await page.waitForFunction(() => window.liveWorkers === 0)
  await page.locator('#action').click()
  await ready(page)
  assert.match(await page.locator('#history').textContent(), /挑战成功/)
  assert.equal(network.filter(p => p.endsWith('/launches')).length, 2)
  assert.equal(downloads().length, 2)
  const next = await publish(api, '1.0.1')
  assert.notEqual(old.releaseId, next.releaseId)
  assert.equal(current(), hash)
  assert.equal((await api('GET', '/api/v1/catalog?channel=web')).body.items[0].releaseId, next.releaseId)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin + '/?release=' + next.releaseId)
  await ready(page)
  assert.deepEqual(downloads(), [records[0].manifestHash, cover, records[1].manifestHash])
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await playToWin(page, 8)
  await page.goto(origin + '/play/' + old.releaseId)
  await ready(page)
  assert.equal(await page.evaluate(() => window.score), '0 / 12')
  assert.equal(downloads().length, 3)
  assert.ok(network.every(p => p === '/' || p.startsWith('/cloud') || p.startsWith('/api/v1/') ||
    p.startsWith('/play/') || p === '/engine.wasm' || p.startsWith('/objects/')))
  t.diagnostic('Frozen ' + hash + ', object requests before corruption: ' + downloads().length)

  await page.evaluate(async ({ dbName, cover }) => {
    const cache = await caches.open(dbName + '-objects')
    await cache.put('/__tb_cache__/public/' + cover, new Response('broken'))
    await cache.put('/__tb_cache__/public/orphan', new Response('orphan'))
  }, { dbName, cover })
  await page.reload()
  await ready(page)
  assert.equal(downloads().filter(h => h === cover).length, 2)
  assert.equal(await page.evaluate(async () => !!await caches.match('/__tb_cache__/public/orphan')), false)

  // Empty object cache with stale IDB rows simulates eviction/crash.
  await page.evaluate(name => caches.delete(name + '-objects'), dbName)
  let broken = 0
  await page.route('**/objects/**', async route => {
    if (!route.request().url().includes(cover)) return route.continue()
    broken++
    await route.fulfill({ status: 200, body: Buffer.alloc(527360) })
  })
  await page.reload()
  await page.waitForSelector('#play[data-state="Failed"]')
  assert.match(await page.locator('#notice').textContent(), /BAD_DIGEST/)
  assert.equal(broken, 2)
  assert.equal(await page.evaluate(() => window.liveWorkers), 0)
  await page.unroute('**/objects/**')
  await page.locator('#action').click()
  await ready(page)
  await page.route('**/launches', async route => {
    const response = await route.fetch()
    const json = await response.json()
    json.proof.payload.releaseId = next.releaseId
    await route.fulfill({ response, json })
  })
  await page.reload()
  await page.waitForSelector('#play[data-state="Failed"]')
  assert.match(await page.locator('#notice').textContent(), /INVALID_PROOF/)
  await page.unroute('**/launches')
  await page.route('**/launches', route => route.fulfill({ status: 410, json: { code: 'RELEASE_UNAVAILABLE' } }))
  await page.reload()
  await page.waitForSelector('#play[data-state="Failed"]')
  assert.match(await page.locator('#notice').textContent(), /RELEASE_UNAVAILABLE/)
  assert.deepEqual(errors, [])
})

test('dedicated ABI 1 worker timing, oversubscription, cancellation and re-entry', async t => {
  const { api, origin } = await setup(t)
  const { releaseId } = await publish(api, '1.0.0')
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const page = await browser.newPage({ ignoreHTTPSErrors: true })
  await page.goto(origin)
  const results = await page.evaluate(async ({ releaseId, manifestHash }) => {
    const { resolveRelease, loadCore } = await import('/cloud-catalog.js')
    const signal = new AbortController().signal
    const { grant } = await resolveRelease(releaseId, signal)
    const manifestBytes = new Uint8Array(await (await fetch(grant.manifestUrl)).arrayBuffer())
    const module = await loadCore(signal)
    const worker = new Worker('/cloud-worker.js', { type: 'module' })
    let id = 0
    function send(op, body) {
      return new Promise((resolve, reject) => {
        worker.onerror = () => reject(new Error('Worker failed'))
        worker.onmessage = ({ data }) => resolve(data.error || data.body)
        worker.postMessage({ id: ++id, op, body })
      })
    }
    try {
      const init = await send('init', { releaseId, manifestHash, module, manifestBytes, assets: [],
        seed: 42, grants: ['input.pointer.v1', 'draw2d.v1'] })
      const start = await send('start')
      const display = (elapsed, events = []) => send('display', { elapsed, events })
      const tap = { type: 'pointer.down', player: 1, id: 1, x: 290, y: 280, sub: 0, order: 0 }
      const a = await display(10, [tap])
      const b = await display(7)
      const score = b.frame.find(c => c[0] === 'text')[1]
      const c = await display(100)
      const d = await display(0)
      const lag = await display(501)
      const resume = await send('resume')
      const max = await display(500)
      const debt = await display(100)
      await send('resume')
      const over = await display(20, Array(65).fill(tap))
      return [init.ready, start.tick, a.tick, b.tick, score, c.tick, d.tick, lag.paused, resume.tick,
        max.tick, debt.paused, over]
    } finally { worker.terminate() }
  }, { releaseId, manifestHash: records[0].manifestHash })
  assert.deepEqual(results, [true, 0, 0, 1, '1 / 12', 6, 7, true, 7, 12, true, 'EVENT_LIMIT'])

  const states = await page.evaluate(async id => {
    const { CloudLoader } = await import('/cloud-loader.js')
    const events = []
    const loader = new CloudLoader(state => events.push(state), () => {})
    const old = loader.prepare(id)
    await Promise.all([old, loader.prepare(id)])
    await loader.command('start')
    await loader.command('pause')
    await loader.command('resume')
    loader.dispose()
    return events
  }, releaseId)
  assert.deepEqual(states, ['Resolving', 'Cancelled', 'Disposed', 'Idle', 'Resolving', 'Fetching', 'Verifying',
    'Instantiating', 'Ready', 'Running', 'Paused', 'Running', 'Stopping', 'Disposed', 'Idle'])
})
