'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')

const html = pathToFileURL(resolve(__dirname, '../../outputs/racing/ThinkBeyond-Racing.html')).href
const action = (page, name) => page.locator('#actions').getByRole('button', {name, exact: true}).click()
const speeds = async page => (await page.locator('.race-speed').allTextContents()).map(Number)

async function open(t, touch = false) {
  const browser = await launch()
  t.after(() => browser.close())
  const page = await browser.newPage({
    offline: true, reducedMotion: 'reduce', hasTouch: touch, isMobile: touch,
    viewport: touch ? {width: 390, height: 844} : {width: 960, height: 560}
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (/^https?:/.test(request.url())) errors.push(request.url())
  })
  t.after(() => assert.deepEqual(errors, []))
  page.setDefaultTimeout(10000)
  await page.clock.install({time: Date.UTC(2026, 0, 1)})
  await page.clock.pauseAt(Date.UTC(2026, 0, 1, 0, 1))
  await page.goto(html)
  await page.clock.fastForward(50)
  await page.locator('#garage').waitFor()
  return page
}

// Only advance browser time. Inputs, rendering and finish decisions all go
// through the same event handlers and bundled Rust engine as a local player.
async function advance(page, ms) {
  for (; ms > 0; ms -= 250) await page.clock.fastForward(Math.min(ms, 250))
}

async function finish(page) {
  for (let i = 0; i < 40 && !await page.isVisible('#overlay'); i++) await advance(page, 1000)
  assert.ok(await page.isVisible('#overlay'), 'a driver must finish within 40 s')
}

// Sample the WebGL buffer under each viewport, independent of the SVG sky
// behind the garage and the HTML dashboard in front of the race.
async function checkPicture(page, selector, expected) {
  const samples = await page.locator(selector).evaluateAll(elements => {
    const canvas = document.querySelector('#screen')
    const gl = canvas.getContext('webgl2')
    const sx = canvas.width / innerWidth, sy = canvas.height / innerHeight
    return elements.map(element => {
      const rect = element.getBoundingClientRect()
      const width = Math.floor(rect.width * sx), height = Math.floor(rect.height * sy)
      const rgba = new Uint8Array(width * height * 4)
      gl.readPixels(Math.floor(rect.left * sx), Math.floor((innerHeight - rect.bottom) * sy),
        width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
      const colours = new Set()
      let opaque = 0
      for (let i = 0; i < rgba.length; i += 32) {
        if (!rgba[i + 3]) continue
        opaque++
        colours.add((rgba[i] >> 4) * 256 + (rgba[i + 1] >> 4) * 16 + (rgba[i + 2] >> 4))
      }
      return {coverage: opaque * 32 / rgba.length, colours: colours.size, error: gl.getError()}
    })
  })
  assert.equal(samples.length, expected)
  for (const sample of samples) {
    assert.equal(sample.error, 0)
    assert.ok(sample.coverage > (selector === '#hero' ? 0.04 : 0.9), JSON.stringify(sample))
    assert.ok(sample.colours > 20, JSON.stringify(sample))
  }
}

test('offline garage, pause, restart and qualifying finish persist the next circuit', async t => {
  const page = await open(t)
  const cars = page.locator('#cars button'), tracks = page.locator('#tracks button')
  assert.equal(await cars.count(), 3)
  assert.equal(await tracks.count(), 3)
  assert.equal(await tracks.nth(1).isDisabled(), true)
  await cars.first().click()
  await advance(page, 100)
  await checkPicture(page, '#hero', 1)
  await page.click('#start')
  assert.equal(await page.textContent('.race-count'), '3')
  await page.keyboard.down('ArrowUp')
  await advance(page, 3750)
  assert.ok((await speeds(page))[0] > 0)
  await checkPicture(page, '.race-view', 1)
  await page.keyboard.press('p')
  const paused = await page.textContent('.race-time')
  await advance(page, 1000)
  assert.equal(await page.textContent('.race-time'), paused)
  await page.keyboard.up('ArrowUp')
  await action(page, '继续比赛')
  await advance(page, 500)
  assert.notEqual(await page.textContent('.race-time'), paused)
  await page.keyboard.press('Escape')
  await action(page, '重新开始')
  assert.equal(await page.textContent('.race-count'), '3')
  assert.deepEqual(await speeds(page), [0])

  // The same nitro start and one-second turn as the opening WASM replay.
  await page.keyboard.down('w')
  await page.keyboard.down('Space')
  await advance(page, 3500)
  assert.equal(await page.locator('.race-view.boosting').count(), 1)
  await page.keyboard.up('Space')
  await advance(page, 1500)
  await page.keyboard.down('d')
  await advance(page, 1000)
  await page.keyboard.up('d')
  await finish(page)
  await page.keyboard.up('w')
  await action(page, '返回车库')
  assert.equal(await tracks.nth(1).isEnabled(), true)
  await page.reload()
  await page.locator('#garage').waitFor()
  assert.equal(await tracks.nth(1).isEnabled(), true)
  assert.equal(await tracks.last().isDisabled(), true)
})

test('split-screen choices, keyboard input and a second-player victory stay independent', async t => {
  const page = await open(t)
  await page.click('#duel')
  const drivers = page.locator('#drivers button'), cars = page.locator('#cars button')
  await drivers.first().click()
  await cars.last().click()
  await drivers.last().click()
  await cars.first().click()
  await drivers.first().click()
  assert.equal(await cars.last().getAttribute('aria-pressed'), 'true')
  await drivers.last().click()
  assert.equal(await cars.first().getAttribute('aria-pressed'), 'true')
  await page.locator('#tracks button').nth(1).click()
  await page.click('#start')
  await page.keyboard.down('ArrowUp')
  await page.keyboard.down('Enter')
  await advance(page, 3500)
  await checkPicture(page, '.race-view', 2)
  const [first, second] = await speeds(page)
  assert.equal(first, 0)
  assert.ok(second > 0)
  assert.equal(await page.getAttribute('.race-view.boosting', 'data-player'), '1')
  await page.keyboard.up('Enter')
  await page.keyboard.down('w')
  await advance(page, 1000)
  assert.ok((await speeds(page))[0] > 0)
  await page.keyboard.up('w')
  await finish(page)
  await page.keyboard.up('ArrowUp')
  assert.match(await page.textContent('#heading'), /2P/)
  await action(page, '返回车库')
  await page.click('#solo')
  assert.equal(await page.locator('#tracks button').nth(1).isDisabled(), true)
})

test('both touch views render after rotation and clear simultaneous presses on pause', async t => {
  const page = await open(t, true)
  await page.tap('#duel')
  await page.locator('#tracks button').last().tap()
  await page.tap('#start')
  await advance(page, 250)
  await checkPicture(page, '.race-view', 2)
  await page.setViewportSize({width: 844, height: 390})
  await advance(page, 250)
  await checkPicture(page, '.race-view', 2)

  const cdp = await page.context().newCDPSession(page)
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints})
  const points = []
  for (const [player, bit] of [[0, 1], [0, 8], [1, 1], [1, 32]]) {
    const rect = await page.locator(`[data-player="${player}"] [data-bit="${bit}"]`).boundingBox()
    points.push({id: points.length + 1, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2})
  }
  await touch('touchStart', points)
  assert.equal(await page.locator('button.held').count(), 4)
  await advance(page, 3000)
  assert.ok((await speeds(page)).every(speed => speed > 0))
  assert.equal(await page.getAttribute('.race-view.boosting', 'data-player'), '1')
  await page.keyboard.press('p')
  assert.equal(await page.locator('button.held').count(), 0)
  await touch('touchEnd', [])
  await action(page, '继续比赛')
  await page.tap('.race-pause')
  await action(page, '返回车库')
  assert.ok(await page.isVisible('#garage'))
})
