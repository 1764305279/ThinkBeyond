'use strict'
const {test, before, after} = require('node:test')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')

let browser
before(async () => { browser = await launch() })
after(async () => { await browser?.close() })

async function open(t, width = 1280, height = 720, touch = false) {
  const page = await browser.newPage({viewport: {width, height}, hasTouch: touch, isMobile: touch, locale: 'zh-CN'})
  const errors = []
  t.after(async () => {
    await page.context().close()
    assert.deepEqual(errors, [])
  })
  page.on('pageerror', e => errors.push(e.message.slice(0, 150)))
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push('network') })
  page.setDefaultTimeout(8000)
  await page.context().setOffline(true)
  await page.addInitScript(() => {
    let render, now = 1000
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = cb => {
      if (cb.name !== 'frame') return raf(cb)
      render = cb
      return 1
    }
    window.tick = (n = 1) => { for (let i = 0; i < n; i++) render(now += 50) }
    Math.random = () => 1 / 4294967296
  })
  await page.goto(pathToFileURL('outputs/ThinkBeyond-Overtime.html').href)
  await advance(page)
  return page
}
const advance = (p, n = 1) => p.evaluate(n => tick(n), n)
const snap = p => p.evaluate(() => state)
const click = (p, id) => p.locator('#' + id).click({force: true})

async function layout(p) {
  const bad = await p.evaluate(() => [...document.querySelectorAll('button,strong,small,#panel,#scene')].filter(el => {
    const r = el.getBoundingClientRect()
    return r.width && (r.x < -1 || r.y < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 ||
      el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
  }).map(el => el.id || el.textContent))
  assert.deepEqual(bad, [])
}

test('offline roster, help, manual fire, pause on blur, restart and replay after defeat', async t => {
  const p = await open(t)
  await layout(p)
  for (const name of ['薯于摆烂', '蕉头烂额', '鹅不加班']) {
    await click(p, 'next')
    await advance(p)
    assert.equal(await p.textContent('#hero'), name)
    const colors = await p.evaluate(() => {
      const data = c.getImageData(0, 0, 1920, 1080).data
      const pixels = new Uint32Array(data.buffer)
      const swatches = new Set()
      for (let i = 0; i < pixels.length; i += 109) swatches.add(pixels[i])
      return swatches.size
    })
    assert.ok(colors > 200)
    await layout(p)
  }
  await click(p, 'sound')
  assert.equal(await p.getAttribute('#sound', 'aria-label'), '开启音效')
  await click(p, 'guide')
  await layout(p)
  await p.keyboard.press('Escape')
  await p.keyboard.press('Enter')
  await advance(p, 15)
  await p.mouse.move(1110, 470)
  await p.mouse.down()
  await advance(p, 2)
  assert.ok((await snap(p)).shots.some(b => !b.hostile && b.vel.x > 0))
  await p.mouse.up()
  await p.keyboard.down('a')
  await p.keyboard.press('Space')
  await advance(p, 2)
  const frozen = await snap(p)
  assert.ok(frozen.pos.x < 450 && frozen.cooldown > 1)
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  await p.keyboard.up('a')
  await advance(p, 4)
  assert.deepEqual(await snap(p), frozen)
  await layout(p)
  await p.keyboard.press('Escape')
  await advance(p, 3)
  assert.ok((await snap(p)).time > frozen.time)
  await advance(p, 320)
  assert.equal((await snap(p)).phase, 'lost')
  await layout(p)
  await p.keyboard.press('Enter')
  await advance(p)
  const s = await snap(p)
  assert.equal(s.hp, s.max)
  assert.equal(s.kills, 0)
  assert.equal(s.floor, 5)
  await click(p, 'pause')
  await p.getByText('返回选角').click({force: true})
  assert.equal(await snap(p), null)
})

test('mobile controls allow concurrent movement, shooting, dash and a portrait rotation', async t => {
  const p = await open(t, 844, 390, true)
  await layout(p)
  await p.tap('#prev', {force: true})
  await p.tap('#start', {force: true})
  await advance(p, 16)
  assert.equal((await snap(p)).hero, 2)
  await layout(p)
  const session = await p.context().newCDPSession(p)
  const points = await p.evaluate(() => ['stick', 'shoot', 'dash'].map((id, i) => {
    const b = document.getElementById(id).getBoundingClientRect()
    return {id: i + 1, x: b.x + b.width * (i ? .5 : .86), y: b.y + b.height / 2}
  }))
  const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', {type, touchPoints})
  for (let n = 1; n <= 3; n++) await send('touchStart', points.slice(0, n))
  await advance(p, 2)
  const s = await snap(p)
  assert.ok(s.pos.x > 520 && s.cooldown > 1)
  assert.ok(s.shots.some(b => !b.hostile))
  await send('touchEnd', [])
  await advance(p, 6)
  const stopped = (await snap(p)).pos
  await advance(p, 3)
  assert.deepEqual((await snap(p)).pos, stopped)
  await p.setViewportSize({width: 390, height: 844})
  await layout(p)
  await p.tap('#pause', {force: true})
  assert.equal(await p.evaluate(() => view), 'paused')
  await layout(p)
})

test('four rewards, the boss, victory record and another run through actual controls', async t => {
  const p = await open(t, 960, 540)
  await click(p, 'start')
  for (let floor = 5; floor >= 1; floor--) {
    // Drive the same movement and auto-fire inputs as a player. Only the frame
    // clock and initial random seed are fixed. No simulation state is injected.
    const result = await p.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyJ'}))
      // Use keyboard movement based on a circular target.
      const held = new Set()
      for (let i = 0; i < 670 && view === 'fight'; i++) {
        const dx = Math.cos(state.elapsed * .95) * 140 + 480 - state.pos.x
        const dy = Math.sin(state.elapsed * .95) * 138 + 320 - state.pos.y
        for (const [code, active] of [['KeyA', dx < -5], ['KeyD', dx > 5], ['KeyS', dy > 5], ['KeyW', dy < -5]]) {
          if (held.has(code) === active) continue
          window.dispatchEvent(new KeyboardEvent(active ? 'keydown' : 'keyup', {code}))
          if (active) held.add(code)
          else held.delete(code)
        }
        tick()
      }
      for (const code of [...held, 'KeyJ']) window.dispatchEvent(new KeyboardEvent('keyup', {code}))
      return [state.floor, state.phase]
    })
    assert.deepEqual(result, [floor, floor === 1 ? 'won' : 'pick'])
    await layout(p)
    if (floor !== 1) {
      const {choices} = await snap(p)
      const perk = [2, 0, 1, 3, 7, 8, 5, 4, 6].find(n => choices.includes(n))
      await p.keyboard.press(String(choices.indexOf(perk) + 1))
    }
  }
  await p.keyboard.press('Escape')
  assert.match(await p.textContent('#record'), /最快/)
  await p.reload()
  await advance(p)
  assert.match(await p.textContent('#record'), /最快/)
  await click(p, 'start')
  assert.equal((await snap(p)).perks.length, 0)
})
