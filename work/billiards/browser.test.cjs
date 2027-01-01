'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const sharp = require('sharp')
const launchBrowser = require('../browser.cjs')

const outputs = resolve(__dirname, '../../outputs')
const game = pathToFileURL(resolve(outputs, 'ThinkBeyond-Billiards.html')).href

async function open(t, touch = false) {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const page = await browser.newPage({
    offline: true, locale: 'zh-CN', isMobile: touch, hasTouch: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1366, height: 768 }
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => {
    if (r.url() !== game && /^(file|https?):/.test(r.url())) errors.push(r.url())
  })
  t.after(() => assert.deepEqual(errors, []))
  page.setDefaultTimeout(10000)
  await page.goto(game)
  await state(page, { mode: 'cpu', phase: 'ready', turn: '0', shots: '0', view: 'first' })
  assert.ok(await page.locator('#scene').evaluate(c => {
    const gl = c.getContext('webgl2')
    return gl && !gl.isContextLost() && gl.drawingBufferWidth && gl.drawingBufferHeight
  }))
  return page
}

function state(page, expected) {
  return page.waitForFunction(fields =>
    Object.entries(fields).every(([k, v]) => document.body.dataset[k] === v), expected)
}

async function screenshot(page, name) {
  const png = await page.screenshot({ path: resolve(outputs, 'billiards', name + '.png') })
  // Sample the playfield away from the HUD. A valid WebGL context can still render black.
  const { width, height } = page.viewportSize()
  const pixels = await sharp(png).extract({
    left: Math.floor(width * .3), top: Math.floor(height * .35),
    width: Math.floor(width * .4), height: Math.floor(height * .3)
  }).resize(48, 32).greyscale().raw().toBuffer()
  assert.ok(Math.max(...pixels) - Math.min(...pixels) > 12, name + ' has an empty playfield')
  return pixels
}

test('offline first-person aiming, cue spin, power and automatic computer response', async t => {
  const page = await open(t)
  const first = await screenshot(page, 'desktop-first')
  await page.click('#help')
  await page.locator('dialog#instructions[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#instructions').waitFor({ state: 'hidden' })
  await page.click('#view')
  await state(page, { view: 'top' })
  const top = await screenshot(page, 'desktop-top')
  assert.notDeepEqual(first, top, 'Switching views must change the rendered table')
  await page.click('#view')
  await state(page, { view: 'first' })
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(() => Math.abs(+document.body.dataset.angle) > .02)
  await page.keyboard.up('ArrowRight')

  const { x, y, width, height } = await page.locator('#spin').boundingBox()
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width * .68, y + height * .32, { steps: 4 })
  await page.mouse.up()
  await page.waitForFunction(() => +document.body.dataset.sx > .1 && +document.body.dataset.sy > .1)
  // A gentle tap cannot reach the rack, so control must pass to the computer.
  await page.fill('#power', '8')
  assert.equal(await page.inputValue('#power'), '8')
  await page.click('#shoot')
  await state(page, { turn: '1', shots: '1' })
  await state(page, { turn: '1', shots: '2' })
})

async function gentleTap(page) {
  const power = await page.locator('#power').boundingBox()
  const vertical = power.height > power.width
  await page.touchscreen.tap(power.x + power.width * (vertical ? .5 : .12),
    power.y + power.height * (vertical ? .88 : .5))
  assert.ok(+await page.inputValue('#power') <= 15, 'Touch should select a gentle stroke')
}

test('offline touch play hands control to player two and restarts a local match', async t => {
  const page = await open(t, true)
  await page.tap('#pvp')
  await state(page, { mode: 'pvp', shots: '0', turn: '0', phase: 'ready' })
  await screenshot(page, 'touch-first')
  await page.tap('#view')
  await state(page, { view: 'top' })
  // Aim to the right of the cue ball, then back toward the rack.
  await page.touchscreen.tap(265, 520)
  await page.waitForFunction(() => +document.body.dataset.angle > .4)
  await page.touchscreen.tap(195, 260)
  await page.waitForFunction(() => Math.abs(+document.body.dataset.angle) < .02)
  const spin = await page.locator('#spin').boundingBox()
  await page.touchscreen.tap(spin.x + spin.width * .32, spin.y + spin.height * .66)
  await page.waitForFunction(() => +document.body.dataset.sx < -.1 && +document.body.dataset.sy < -.1)
  await gentleTap(page)
  await screenshot(page, 'touch-top')
  await page.tap('#shoot')
  await state(page, { shots: '1', turn: '1', phase: 'ready' })
  await gentleTap(page)
  await page.tap('#shoot')
  await state(page, { shots: '2', phase: 'ready' })
  await page.tap('#reset')
  await page.tap('#confirm')
  await state(page, { mode: 'pvp', shots: '0', turn: '0', phase: 'ready' })
  await page.setViewportSize({ width: 844, height: 390 })
  await page.tap('#cpu')
  await state(page, { mode: 'cpu', shots: '0', turn: '0' })
  await screenshot(page, 'touch-landscape')
})

test('local break, pause, mode confirmation and keyboard controls', async t => {
  const page = await open(t)
  await page.click('#pvp')
  await state(page, {mode: 'pvp'})
  await page.keyboard.press('v')
  await state(page, {view: 'top'})
  await page.mouse.click(825, 300)
  await page.waitForFunction(() => +document.body.dataset.angle < -.05)
  await page.mouse.move(770, 320)
  await page.mouse.down()
  await page.mouse.move(790, 320, {steps: 3})
  await page.mouse.up()
  await page.click('#reset')
  await page.click('#confirm')
  await state(page, {view: 'first', phase: 'ready', angle: '0'})
  await page.keyboard.press('Space')
  await state(page, {phase: 'moving', shots: '1'})
  await page.keyboard.press('p')
  await page.locator('#decision[open]').waitFor()
  await page.keyboard.press('p')
  await state(page, {phase: 'ready', shots: '1'})
  await screenshot(page, 'desktop-after-break')
  await page.click('#cpu')
  await page.click('#decision .exit')
  await state(page, {mode: 'pvp', shots: '1'})
  await page.click('#cpu')
  await page.click('#confirm')
  await state(page, {mode: 'cpu', shots: '0'})
})
