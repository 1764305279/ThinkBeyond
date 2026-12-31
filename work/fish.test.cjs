'use strict'
const {before, after, test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')
const solo = path.resolve('outputs/ThinkBeyond-Fish.html')
const studio = path.resolve('outputs/ThinkBeyond.html')
let browser
before(async () => { browser = await launchBrowser() })
after(async () => { await browser?.close() })

async function open(t, {file = solo, mobile = false, frozen = false} = {}) {
  const p = await browser.newPage({
    viewport: mobile ? {width: 390, height: 844} : {width: 1120, height: 630},
    hasTouch: mobile, isMobile: mobile, locale: 'zh-CN'
  })
  const errors = []
  p.setDefaultTimeout(5000)
  p.on('pageerror', e => errors.push(e.message.slice(0, 130)))
  p.on('request', req => { if (/^https?:/.test(req.url())) errors.push('external request') })
  t.after(async () => {
    await p.context().close()
    assert.deepEqual(errors, [])
  })
  if (frozen) {
    await p.clock.install({time: new Date('2026-01-01T00:00:00Z')})
    await p.clock.pauseAt(new Date('2026-01-01T00:00:03Z'))
  }
  await p.context().setOffline(true)
  await p.goto(pathToFileURL(file).href)
  return p
}

const action = (p, name, id) => p.locator('[data-a="' + name + '"]' + (id ? '[data-id="' + id + '"]' : '')).first()
const score = p => p.innerText('#score')
const draft = p => p.evaluate(() => newest(project()))

test('mouse down fixes a strike, dragging and releasing do not repeat, pause freezes pending swings', async t => {
  const p = await open(t, {frozen: true})
  await p.clock.runFor(600)
  assert.equal(await p.innerText('#time'), '30')
  await p.mouse.move(560, 330)
  await p.mouse.down()
  await p.mouse.move(100, 200)
  await p.mouse.up()
  await p.clock.runFor(64)
  assert.equal(await score(p), '0')
  await p.keyboard.press('Space')
  await p.clock.runFor(2000)
  assert.equal(await score(p), '0')
  assert.equal(await p.innerText('#time'), '30')
  await p.click('.fishAgain')
  await p.clock.runFor(160)
  assert.equal(await score(p), '1')
  assert.equal(await p.innerText('#fishCombo'), '1')
  await p.mouse.click(50, 200)
  await p.clock.runFor(220)
  assert.equal(await score(p), '1')
  assert.equal(await p.innerText('#fishRate'), '50%')
  assert.equal(await p.innerText('#fishCombo'), '0')
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  await p.click('.fishReset')
  assert.equal(await score(p), '0')
  assert.equal(await p.isVisible('.fishGo'), true)
  await p.click('[data-fish=sound]')
  assert.equal(await p.getAttribute('[data-fish=sound]', 'aria-pressed'), 'false')
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('Enter')
  await p.clock.runFor(200)
  assert.equal(await score(p), '1')
})

test('each rapid click counts, winning and restarting release the old run', async t => {
  const p = await open(t, {frozen: true})
  await p.click('.fishGo')
  for (let i = 0; i < 11; i++) await p.mouse.click(558, 329)
  await p.clock.runFor(1100)
  assert.equal(await score(p), '12')
  assert.match(await p.innerText('.fishReport'), /刀法了得！.*12 \/ 12.*最高连击 12.*100%/s)
  assert.equal(await p.isVisible('.served .fishAgain'), true)
  const steak = await p.evaluate(() => {
    const canvas = document.querySelector('#surface')
    const [r,g,b] = canvas.getContext('2d').getImageData(canvas.width*.5,canvas.height*.42,1,1).data
    return r > g && g > b
  })
  assert.ok(steak)
  for (const [width, height] of [[1120,630],[390,844],[844,390],[320,180],[600,580]]) {
    await p.setViewportSize({width,height})
    await p.clock.runFor(48)
    await p.waitForFunction(() => document.querySelector('#surface').width === innerWidth)
    const check = await p.evaluate(() => {
      const bounds = s => document.querySelector(s).getBoundingClientRect()
      const title = bounds('.served h2'), totals = bounds('.fishTotals'), replay = bounds('.fishAgain')
      const unit = parseFloat(getComputedStyle(document.querySelector('#board')).fontSize)/16
      return Math.abs(title.left+title.width/2-innerWidth/2)<2 &&
        totals.top > innerHeight/2+75*unit && totals.bottom < replay.top && replay.bottom < innerHeight
    })
    assert.ok(check, 'Plate, title and replay button at '+width+'x'+height)
  }
  await p.setViewportSize({width:1120,height:630})
  await p.clock.runFor(48)
  await p.click('.fishAgain')
  assert.equal(await score(p), '0')
  assert.equal(await p.innerText('#time'), '30')
  await p.mouse.click(55, 238)
  await p.clock.runFor(30800)
  assert.match(await p.innerText('.fishReport'), /时间到！.*0 \/ 12.*0%/s)
  await p.click('.fishAgain')
  await p.clock.runFor(64)
  assert.equal(await p.isVisible('.fishGo'), true)
})

test('touch, rotation, sound and fullscreen fallback use the visible board coordinates', async t => {
  const p = await open(t, {mobile: true})
  await p.tap('[data-fish=sound]')
  await p.touchscreen.tap(192, 430)
  await p.waitForFunction(() => document.querySelector('#score').textContent === '1')
  await p.tap('[data-fish=pause]')
  await p.setViewportSize({width: 844, height: 390})
  await p.tap('.fishReset')
  await p.touchscreen.tap(422, 201)
  await p.waitForFunction(() => document.querySelector('#score').textContent === '1')
  await p.evaluate(() => { document.querySelector('#board').requestFullscreen = () => Promise.reject(new Error('unavailable')) })
  await p.tap('[data-fish=full]')
  assert.equal(await p.locator('.fishBoard.expanded').count(), 1)
  await p.tap('[data-fish=full]')
  assert.equal(await p.locator('.fishBoard.expanded').count(), 0)
  assert.equal(await score(p), '1')
})

test('responsive HUD stays visible, illustration and game surface cover the same area', async t => {
  const p = await open(t, {mobile: true})
  for (const [width, height] of [[320,568],[390,844],[768,1024],[600,580],[844,390],[1024,768],[1366,768],[1920,1080]]) {
    await p.setViewportSize({width, height})
    const bad = await p.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const r = s => document.querySelector(s).getBoundingClientRect()
      const list = ['.fishLogo','.fishMeters','.fishTools','.fishGo']
      const found = list.filter(s => {
        const b = r(s)
        return b.x < 0 || b.y < 0 || b.right > innerWidth || b.bottom > innerHeight || b.width < 1
      })
      for (const a of list) for (const b of list) {
        if (a === b) continue
        const x = r(a), y = r(b)
        if (x.right > y.left && x.left < y.right && x.bottom > y.top && x.top < y.bottom) found.push(a+b)
      }
      const bg = document.querySelector('.fishKitchen'), fg = document.querySelector('#surface')
      if (bg.width !== fg.width || bg.height !== fg.height || r('#surface').width !== innerWidth) found.push('canvas')
      // Require colored pixels from both the wood and the moving body.
      const sample = (el, x, y) => el.getContext('2d').getImageData(x*el.width,y*el.height,1,1).data
      const wood = sample(bg,.5,.5), flank = sample(fg,.5,.5)
      if (!(wood[0] > wood[2]+50 && flank[2] > flank[0]+35 && flank[3] === 255)) found.push('painting')
      return found
    })
    assert.deepEqual(bad, [], width + 'x' + height + ': ' + bad)
  }
})

test('create from the full prompt, change units, publish, export, remix and preserve credit', async t => {
  const p = await open(t, {file: studio})
  if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
  await action(p, 'play', 'chop').click()
  await action(p, 'template', 'chop').click()
  assert.equal((await draft(p)).target, 12)
  await action(p, 'home').click()
  const prompt = '创作一个剁鱼的游戏，用户屏幕上出现一个砧板，砧板上面有一条鱼，用户点击屏幕视为剁一次刀，砧板上的鱼通过翻滚、翘尾、翘头、蹦跳来躲避用户的刀'
  await p.fill('#idea', prompt)
  await action(p, 'create').click()
  assert.equal((await draft(p)).mode, 'chop')
  await action(p, 'params').click()
  assert.equal(await p.isDisabled('[name=lives]'), true)
  await p.fill('[name=target]', '9')
  await p.selectOption('[name=mode]', 'jump')
  assert.equal(await p.isDisabled('[name=lives]'), false)
  assert.equal(await p.inputValue('[name=target]'), '3')
  await p.selectOption('[name=mode]', 'tap')
  assert.equal(await p.inputValue('[name=target]'), '10')
  await p.selectOption('[name=mode]', 'chop')
  assert.equal(await p.inputValue('[name=target]'), '9')
  await p.fill('[name=target]', '12')
  await p.selectOption('[name=theme]', 'wood')
  await p.click('#params button')
  assert.equal((await draft(p)).theme, 'wood')
  await p.click('.fishGo')
  await p.waitForFunction(() => document.querySelector('#score').textContent === '1')
  await p.click('[data-fish=pause]')
  async function publish(page, allow) {
    await action(page, 'publish').click()
    await page.locator('[name=allow]').setChecked(allow)
    await page.check('[name=confirm]')
    await page.click('#publishForm button[type=submit]')
    return page.evaluate(() => db.releases[0])
  }
  const original = await publish(p, true)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thinkbeyond-fish-'))
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}))
  const downloading = p.waitForEvent('download')
  await action(p, 'export').click()
  const file = path.join(dir, 'fish.html')
  await (await downloading).saveAs(file)
  assert.ok(!fs.readFileSync(file, 'utf8').includes(prompt))
  const guest = await open(t, {file, mobile: true})
  assert.deepEqual(await guest.evaluate(() => gift), original)
  await action(guest, 'remix').tap()
  await action(guest, 'forkHint', '0').tap()
  await guest.tap('#fork button[type=submit]')
  assert.equal((await draft(guest)).target, 8)
  await guest.tap('.fishGo')
  await guest.waitForFunction(() => document.querySelector('#score').textContent === '1')
  const remix = await publish(guest, false)
  assert.deepEqual(remix.cfg, {...original.cfg, target:8})
  assert.deepEqual(remix.line, [{id:original.id,title:original.title,v:1,author:original.author}])
  await action(guest, 'play', remix.id).tap()
  assert.equal(await guest.locator('[data-a=remix]').count(), 0)
  assert.equal(await guest.innerText('.fishGoal strong'), '/ 8')
  await action(guest, 'play', original.id).tap()
  assert.equal(await guest.innerText('.fishGoal strong'), '/ 12')
  assert.deepEqual(await p.evaluate(() => db.releases[0]), original)
})
