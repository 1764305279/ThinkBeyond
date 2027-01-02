'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')

async function offline(t, browser, file = 'outputs/ThinkBeyond.html', options = {}) {
  const p = await browser.newPage({locale:'zh-CN', reducedMotion:'reduce', ...options})
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  t.after(() => assert.deepEqual(errors, []))
  p.setDefaultTimeout(10000)
  await p.context().setOffline(true)
  await p.goto(pathToFileURL(resolve(file)).href,{timeout:30000})
  return p
}

async function startTimed(p) {
  await p.waitForSelector('#playWindow [data-a=run]')
  await p.clock.install({time:new Date('2026-01-01T00:00:00Z')})
  await p.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  await p.click('#playWindow [data-a=run]')
  await p.waitForSelector('#board[data-state=run]')
}

// The two routes use the same movement durations as the Rust tests. A press
// ends before the clock advances so the game must retain short jump inputs.
async function travel(p, directions, ticks, jumps = []) {
  for (const key of directions) await p.keyboard.down(key)
  for (const key of jumps) await p.keyboard.press(key)
  const ms = Math.round(ticks * 1000 / 60)
  await p.clock.runFor(ms)
  for (const key of directions) await p.keyboard.up(key)
  if (jumps.length && ms < 800) await p.clock.runFor(800 - ms)
}

test('local cooperation prompts create the original game and invalid edits preserve the draft', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const p = await offline(t, browser)
  for (const prompt of ['开发一个类似于森林冰火人的游戏', '做一个双人合作的游戏']) {
    if(await p.locator('.rankPage').count())await p.click('[data-a=home]')
    await p.fill('#idea', prompt)
    await p.click('[data-a=create]')
    assert.equal(await p.innerText('.projectName strong'), '森光双旅')
    assert.equal(await p.evaluate(() => newest(project()).mode), 'duo')
    await p.click('[data-a=home]')
  }
  await p.click('[data-a=rank]')
  await p.click('[data-a=ideas]')
  await p.click('[data-a=duoHint]')
  await p.click('[data-a=create]')
  const draft = await p.evaluate(() => project().versions)
  assert.equal(draft[0].cfg.mode, 'duo')
  assert.equal(draft[0].cfg.version, 3)
  assert.equal(await p.evaluate(() => lookup('duo').title), '双灯渡桥')
  assert.equal(await p.evaluate(() => isForestDuo(lookup('duo').cfg)), false)
  for (const edit of ['换到第 3 关', '限时 180 秒，改成赛车']) {
    await p.fill('#say', edit)
    await p.click('[data-a=send]')
    assert.ok(await p.innerText('#err'))
    assert.deepEqual(await p.evaluate(() => project().versions), draft)
  }
})

test('both keyboard players can restart, pause and finish the featured forest course', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const p = await offline(t, browser)
  await p.click('[data-a=play][data-id=forest-duo]')
  await p.click('[data-a=previewFull]')
  await startTimed(p)
  const inward = ['d','ArrowLeft']
  const jump = ['w','ArrowUp']
  await travel(p, inward, 72)
  assert.equal(await p.innerText('#life'), '3')
  await p.keyboard.press('Space')
  await p.click('#playWindow [data-a=restart]')
  assert.equal(await p.getAttribute('#board','data-state'), 'run')
  assert.equal(await p.innerText('#score'), '0 / 4')
  assert.equal(await p.innerText('#life'), '5')
  assert.equal(await p.innerText('#time'), '120s')
  await travel(p, inward, 38)
  assert.equal(await p.innerText('#score'), '2 / 4')
  // Land with jump still held. Releasing during the pause must rearm both
  // jumps even if the next tap arrives before the first resumed tick.
  for (const key of jump) await p.keyboard.down(key)
  await p.clock.runFor(1200)
  await p.keyboard.press('Space')
  for (const key of jump) await p.keyboard.up(key)
  const time = await p.innerText('#time')
  await p.clock.runFor(2000)
  assert.equal(await p.getAttribute('#board','data-state'), 'pause')
  assert.equal(await p.innerText('#time'), time)
  await p.keyboard.press('Space')
  await travel(p, inward, 35, jump)
  assert.match(await p.innerText('#duoHint'), /光桥/)
  // Leave one player on the switch until the other has landed on the bridge.
  await travel(p, ['d'], 10, ['w'])
  await travel(p, ['ArrowLeft'], 10, ['ArrowUp'])
  assert.equal(await p.innerText('#score'), '4 / 4')
  assert.match(await p.innerText('#duoHint'), /树洞/)
  await travel(p, inward, 26, jump)
  assert.match(await p.innerText('.result'), /挑战成功/)
  assert.equal(await p.innerText('#life'), '5')
  await p.click('[data-a=nextDuo]')
  assert.equal(await p.getAttribute('#board','data-state'), 'run')
  assert.equal(await p.innerText('#score'), '0 / 6')
  assert.equal(await p.evaluate(() => duoRelease.cfg.level), 1)
  await p.click('[data-a=exitGame]')
  assert.match(await p.innerText('.launchPanel'), /双溪初遇/)
})

async function publish(p) {
  await p.click('[data-a=publish]')
  await p.check('#publishForm [name=allow]')
  await p.check('#publishForm [name=confirm]')
  await p.click('#publishForm [type=submit]')
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#dialog [data-a=export]')])
  const file = (await download.path()) + '.html'
  await download.saveAs(file)
  return file
}

test('offline exports support two simultaneous touches and independent remixed levels', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const p = await offline(t, browser)
  const prompt = '森光双旅，第 2 关，限时 93 秒'
  await p.click('[data-a=home]')
  await p.fill('#idea',prompt)
  await p.click('[data-a=create]')
  assert.equal(await p.evaluate(() => newest(project()).level), 2)
  await p.click('[data-a=params]')
  await p.selectOption('#params [name=level]', '1')
  await p.click('#params [type=submit]')
  await p.click('[data-a=publish]')
  await p.click('[data-a=tryRevision]')
  await p.waitForSelector('#board[data-state=run]')
  await p.keyboard.press('d')
  await p.click('[data-a=exitGame]')
  const original = await publish(p)
  assert.ok(!readFileSync(original,'utf8').includes(prompt))
  const guest = await offline(t, browser, original, {isMobile:true, hasTouch:true, viewport:{width:390,height:844}})
  await startTimed(guest)
  for (const [width,height] of [[390,844],[844,390]]) {
    await guest.setViewportSize({width,height})
    const reachable = await guest.locator('[data-duo-key]').evaluateAll(keys => keys.filter(key => {
      const b = key.getBoundingClientRect()
      return key.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
    }).map(key => key.dataset.duoKey).sort())
    assert.deepEqual(reachable, ['ArrowLeft','ArrowRight','ArrowUp','KeyA','KeyD','KeyW'])
  }
  const session = await guest.context().newCDPSession(guest)
  const points = []
  for (const key of ['KeyD','ArrowLeft']) {
    const b = await guest.locator('[data-duo-key='+key+']').boundingBox()
    points.push({id:points.length+1, x:b.x+b.width/2, y:b.y+b.height/2})
  }
  await session.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:points})
  await guest.clock.runFor(432)
  assert.equal(await guest.locator('[data-duo-key].held').count(), 2)
  assert.equal(await guest.innerText('#score'), '2 / 4')
  // A physical key held alongside a finger must survive the finger lifting.
  await guest.keyboard.down('d')
  await session.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]})
  assert.equal(await guest.getAttribute('[data-duo-key].held', 'data-duo-key'), 'KeyD')
  await guest.keyboard.up('d')
  await guest.clock.runFor(1000)
  assert.equal(await guest.locator('[data-duo-key].held').count(), 0)
  assert.equal(await guest.innerText('#life'), '5')
  await session.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:points})
  await session.send('Input.dispatchTouchEvent', {type:'touchCancel',touchPoints:[]})
  await guest.clock.runFor(800)
  assert.equal(await guest.locator('[data-duo-key].held').count(), 0)
  assert.equal(await guest.innerText('#life'), '5')
  await guest.clock.resume()
  await guest.click('[data-a=exitGame]')
  await guest.click('[data-a=remix]')
  await guest.fill('#forkidea','换到第 2 关')
  await guest.click('#fork [type=submit]')
  assert.equal(await guest.evaluate(() => newest(project()).level), 2)
  await guest.click('[data-a=run]')
  await guest.waitForSelector('#board[data-state=run]')
  await guest.tap('[data-duo-key=KeyW]')
  await guest.click('[data-a=exitGame]')
  const child = await publish(guest)
  const first = await offline(t, browser, original)
  const second = await offline(t, browser, child)
  const source = await first.evaluate(() => gift)
  const remix = await second.evaluate(() => gift)
  assert.equal(source.cfg.level, 1)
  assert.equal(source.cfg.time, 93)
  assert.deepEqual(remix.cfg, {...source.cfg, level:2})
  assert.equal(remix.line[0].id, source.id)
  assert.equal(remix.line[0].author, source.author)
  await startTimed(second)
  assert.equal(await second.innerText('#score'), '0 / 6')
  const outward = ['a','ArrowRight']
  const inward = ['d','ArrowLeft']
  const jump = ['w','ArrowUp']
  await travel(second, outward, 78, jump)
  assert.equal(await second.innerText('#score'), '2 / 6')
  await travel(second, outward, 16, jump)
  await travel(second, ['d'], 35, ['w'])
  await travel(second, ['ArrowLeft'], 35, ['ArrowUp'])
  assert.equal(await second.innerText('#score'), '4 / 6')
  await travel(second, inward, 22, jump)
  assert.equal(await second.innerText('#score'), '6 / 6')
  await travel(second, inward, 42, jump)
  assert.match(await second.innerText('.result'), /挑战成功/)
  assert.equal(await second.innerText('#life'), '5')
  assert.equal(await second.locator('[data-a=nextDuo]').count(), 0)
})
