'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')
const {name} = require('./build.cjs')

test('offline wardrobe supports touch, undo, locked looks and a standalone PNG cover', async t => {
  const browser = await launch()
  t.after(() => browser.close())
  const page = await browser.newPage({offline:true, hasTouch:true, viewport:{width:390, height:844}})
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (/^https?:/.test(request.url())) errors.push(request.url())
  })
  await page.goto(pathToFileURL(path.resolve(__dirname, '../../outputs', name)).href)
  assert.equal(await page.locator('script[src],link[rel="stylesheet"]').count(), 0)
  const model = page.locator('#model svg').first()
  const original = await model.innerHTML()
  await page.tap('[data-wear="top-shirt"]')
  assert.notEqual(await model.innerHTML(), original)
  await page.tap('#undo')
  assert.equal(await page.getAttribute('[data-wear="top-red"]', 'aria-pressed'), 'true')
  await page.tap('[data-tab="下装"]')
  await page.tap('[data-lock="bottom"]')
  await page.tap('#suggest')
  assert.equal(await page.locator('[data-look]').count(), 3)
  await page.tap('[data-look="1"]')
  await page.tap('#apply-look')
  await page.reload()
  await page.setViewportSize({width:1280, height:800})
  await page.click('[data-tab="下装"]')
  assert.equal(await page.getAttribute('[data-wear="bottom-ivory"]', 'aria-pressed'), 'true')
  assert.equal(await page.getAttribute('[data-lock="bottom"]', 'aria-pressed'), 'true')
  await page.click('#shoot')
  await page.fill('#cover-title', '衣橱测试')
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-cover')])
  assert.equal(download.suggestedFilename(), '衣橱画报-衣橱测试.png')
  const png = readFileSync(await download.path())
  assert.equal(png.toString('ascii', 1, 4), 'PNG')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1600, 2400])
  assert.deepEqual(errors, [])
})

// Run the source entry as well as the inlined game. Keep file storage isolated per test.
async function sourcePage(t, size = [360,740], setup) {
  const browser = await launch()
  t.after(() => browser.close())
  const page = await browser.newPage({
    offline:true, hasTouch:true, viewport:{width:size[0],height:size[1]}
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('request', request => {
    if (/^https?:/.test(request.url())) errors.push(request.url())
  })
  t.after(() => assert.deepEqual(errors, []))
  if (setup) await page.addInitScript(setup)
  await page.goto(pathToFileURL(path.join(__dirname, 'index.html')).href)
  return page
}

const read = page => page.evaluate(() => window.WD.store.get())

test('full figure, usable first row and reachable controls on small and wide screens', async t => {
  const page = await sourcePage(t)
  for (const [width,height] of [[320,568],[360,740],[390,844],[740,620],[844,390],[1024,768],[1440,900]]) {
    await page.setViewportSize({width,height})
    const metrics = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect()
      const rack = rect('.rack')
      const model = rect('#model > svg')
      const scene = rect('#scene')
      const first = rect('.garment')
      const footer = rect('#shoot')
      const shoe = document.querySelector('#model [id$="shoes-red-leather"]').parentNode.nextElementSibling.getBoundingClientRect()
      return {
        figure: model.top >= scene.top && shoe.bottom <= scene.bottom && shoe.width > 0,
        row: first.bottom <= rack.bottom + 1 && first.height >= 110,
        scroll: document.documentElement.scrollWidth <= innerWidth,
        controls: footer.bottom <= innerHeight && footer.top >= rack.bottom - 1 &&
          [...document.querySelectorAll('#favorites, #shoot, #suggest, #zoom, #lock-menu, .pin, .heart, [data-tab]')]
            .every(el => {
              const r = el.getBoundingClientRect()
              return r.height >= 44 && r.width >= 44 && r.left >= 0 && r.right <= innerWidth
            })
      }
    })
    assert.deepEqual(metrics,{figure:true,row:true,scroll:true,controls:true},width + '×' + height)
  }
  await page.setViewportSize({width:360,height:740})
  await page.tap('[data-tab="鞋包"]')
  await page.tap('[data-wear="shoes-jade"]')
  assert.equal((await read(page)).outfit.shoes,'shoes-jade')
  await page.tap('[data-fav="bag-pearl"]')
  assert.ok(await page.locator('.rack').evaluate(el => el.scrollTop > 0))
  await page.tap('#favorites')
  assert.equal(await page.locator('.garment').count(),1)
  await page.tap('[data-wear="bag-pearl"]')
  await page.reload()
  await page.tap('#favorites')
  assert.equal(await page.getAttribute('[data-wear="bag-pearl"]','aria-pressed'),'true')
})
