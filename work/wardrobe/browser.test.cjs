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

test('cover number, title and paper are consistent across saving and wearing again', async t => {
  const page = await sourcePage(t, [390,844])
  await page.tap('[data-wear="top-tee"]')
  const look = await page.textContent('#look')
  await page.tap('#shoot')
  const captions = await page.locator('.studio-proof text').allTextContents()
  assert.ok(captions.includes(look), 'cover should show look ' + look)
  await page.fill('#cover-title','早春 & <花信>')
  await page.tap('[data-paper="blue"]')
  await page.tap('#save-look')
  await page.tap('#save-look')
  assert.equal(await page.locator('[data-restore]').count(),1)
  await page.tap('[data-close]')
  await page.tap('#reset')
  await page.reload()
  await page.tap('#shoot')
  await page.tap('[data-open-cover="0"]')
  assert.equal(await page.textContent('[data-headline]'),'早春 & <花信>')
  assert.equal((await read(page)).outfit.top,'top-red')
  await page.tap('[data-restore="0"]')
  await page.tap('#shoot')
  assert.equal(await page.inputValue('#cover-title'),'早春 & <花信>')
  assert.equal(await page.getAttribute('[data-paper="blue"]','aria-pressed'),'true')
  const [download] = await Promise.all([page.waitForEvent('download'), page.tap('#export-cover')])
  const png = readFileSync(await download.path())
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1600,2400])
  const sharp = require('sharp')
  const portrait = await sharp(png).extract({left:580,top:450,width:440,height:1550}).toBuffer()
  const channels = (await sharp(portrait).stats()).channels
  assert.ok(channels[0].stdev > 20, 'rendered artwork, not an empty file')
  await page.tap('[data-close]')
  await page.tap('#undo')
  assert.equal((await read(page)).outfit.top,'top-red')
})

test('an older album survives a damaged neighbour, unknown layers and a lock conflict', async t => {
  const page = await sourcePage(t,[360,740],() => {
    const outfit = {hair:'hair-wave',top:null,bottom:null,dress:'dress-night',outer:null,
      shoes:'shoes-red',bag:null,ornament:null,extra:'bottom-cargo'}
    localStorage.setItem('thinkbeyond.wardrobe.album.v1', JSON.stringify([
      null, {title:'过期',outfit:{...outfit,shoes:'unknown'}}, {title:'星夜',outfit}
    ]))
  })
  await page.tap('[data-tab="下装"]')
  await page.tap('[data-lock="bottom"]')
  const original = await read(page)
  await page.tap('#shoot')
  assert.equal(await page.locator('[data-open-cover]').count(),1)
  await page.tap('[data-open-cover="0"]')
  assert.equal(await page.getAttribute('[data-paper="rose"]','aria-pressed'),'true')
  assert.equal(await page.textContent('[data-headline]'),'星夜')
  assert.doesNotMatch(await page.locator('.studio-proof').innerHTML(),/bottom-cargo/)
  await page.tap('[data-restore="0"]')
  assert.match(await page.textContent('.studio-note'),/解锁.*象牙白/)
  assert.deepEqual(await read(page),original)
  await page.tap('#back-to-outfit')
  assert.equal(await page.inputValue('#cover-title'),'我的今日穿搭')
})

test('storage denial keeps the album and the fitting room usable in memory', async t => {
  const page = await sourcePage(t,[320,568],() => {
    Object.defineProperty(window,'localStorage',{get() { throw Error('blocked') }})
  })
  await page.tap('[data-wear="top-shirt"]')
  await page.tap('#shoot')
  await page.fill('#cover-title','学院风')
  await page.tap('#save-look')
  assert.match(await page.textContent('.studio-note'),/仅本次/)
  await page.tap('[data-close]')
  await page.tap('#reset')
  await page.tap('#shoot')
  await page.tap('[data-restore="0"]')
  assert.equal((await read(page)).outfit.top,'top-shirt')
})

test('locked skirt previews, single undo, alternate outfits and split recovery', async t => {
  const page = await sourcePage(t, [390,844])
  await page.tap('[data-fav="top-jade"]')
  await page.tap('[data-tab="下装"]')
  await page.tap('[data-lock="bottom"]')
  const before = await read(page)
  await page.tap('#suggest')
  const previews = await page.locator('[data-look]').evaluateAll(cards => cards.map(card => card.innerHTML))
  assert.equal(previews.length,3)
  for (const [i,top] of ['top-red','top-tee','top-jade'].entries()) {
    assert.ok(previews[i].includes(top))
    assert.match(previews[i],/bottom-ivory/)
  }
  assert.match(previews[1],/outer-blue/)
  await page.tap('[data-look="2"]')
  assert.deepEqual(await read(page),before)
  await page.tap('.studio-actions [data-close]')
  assert.deepEqual(await read(page),before)
  await page.tap('#suggest')
  await page.tap('[data-look="1"]')
  await page.tap('#apply-look')
  const next = await read(page)
  assert.equal(next.outfit.bottom,'bottom-ivory')
  assert.equal(next.outfit.top,'top-tee')
  assert.equal(next.outfit.outer,'outer-blue')
  assert.deepEqual(next.favorites,before.favorites)
  await page.tap('#undo')
  assert.deepEqual(await read(page),before)
  await page.tap('[data-lock="bottom"]')
  await page.tap('[data-wear="bottom-plaid"]')
  await page.tap('#suggest')
  await page.tap('#next-looks')
  assert.deepEqual(await page.locator('[data-look] strong').allTextContents(),['可可学院','星月晚宴','初夏花园'])
  await page.tap('[data-look="1"]')
  await page.tap('#apply-look')
  const evening = await read(page)
  assert.equal(evening.outfit.dress,'dress-night')
  assert.equal(evening.outfit.bottom,null)
  assert.equal(evening.outfit.top,null)
  await page.tap('[data-tab="连衣裙"]')
  await page.tap('[data-lock="dress"]')
  await page.tap('#suggest')
  for (const html of await page.locator('[data-look]').evaluateAll(cards => cards.map(card => card.innerHTML))) {
    assert.match(html,/dress-night/)
    assert.doesNotMatch(html,/bottom-ivory|bottom-cargo|bottom-teal/)
  }
  await page.tap('.studio-actions [data-close]')
  await page.tap('[data-lock="dress"]')
  await page.tap('[data-wear="dress-night"]')
  assert.equal((await read(page)).outfit.bottom,'bottom-plaid')
  assert.equal((await read(page)).outfit.top,'top-red')
})

test('every catalog layer renders with local, unique SVG references', async t => {
  const page = await sourcePage(t,[1280,800])
  const issues = await page.evaluate(() => {
    const errors = []
    const ids = new Set()
    const visited = new WeakSet()
    function check(svg, name) {
      // Wearing the already selected item can leave the same DOM node in place.
      if (visited.has(svg)) return
      visited.add(svg)

      const own = new Set()
      for (const el of svg.querySelectorAll('[id]')) {
        if (ids.has(el.id)) errors.push(name + ' duplicate ' + el.id)
        own.add(el.id)
        ids.add(el.id)
      }
      for (const [,id] of svg.innerHTML.matchAll(/(?:url\(#|href="#)([\w.:-]+)/g)) {
        if (!own.has(id)) errors.push(name + ' missing ' + id)
      }
    }
    for (const item of WD.items) {
      const holder = document.createElement('div')
      holder.innerHTML = WD.svg(item.layers, item.box, item.name)
      check(holder.firstElementChild,item.id)
      WD.store.dispatch('wear', item.id)
      check(document.querySelector('#model > svg'),item.id)
    }
    return errors
  })
  assert.deepEqual(issues,[])
})

test('close-up can reach both shoes and a held bag changes the hand pose', async t => {
  const page = await sourcePage(t,[360,740])
  const grip = page.locator('#model [data-grip]')
  assert.equal(await grip.count(),1)
  await page.tap('#zoom')
  const model = page.locator('#model')
  assert.equal(await page.getAttribute('#zoom','aria-pressed'),'true')
  assert.ok(await model.evaluate(el => el.scrollHeight > el.clientHeight * 1.5))
  await model.evaluate(el => { el.scrollTop = el.scrollHeight })
  const feet = await model.locator('[id$="shoes-red-leather"]').evaluate(def => {
    const r = def.parentNode.nextElementSibling.getBoundingClientRect()
    const frame = document.querySelector('#model').getBoundingClientRect()
    return r.top >= frame.top && r.bottom <= frame.bottom
  })
  assert.ok(feet)
  await page.keyboard.press('Escape')
  assert.equal(await model.evaluate(el => el.scrollTop),0)
  assert.equal(await page.getAttribute('#zoom','aria-pressed'),'false')
  await page.tap('[data-tab="鞋包"]')
  await page.tap('[data-wear="bag-sport"]')
  assert.equal(await grip.count(),0)
  await page.tap('[data-wear="bag-pearl"]')
  assert.equal(await grip.count(),1)
})
