'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {createServer} = require('node:http')
const {resolve} = require('node:path')
const launch = require('./browser.cjs')

test('Web and PC startup paints before the payload, respects reduced motion and clears on render', async t => {
  const browser = await launch()
  t.after(() => browser.close())
  const editor = readFileSync(resolve('outputs/ThinkBeyond.html'), 'utf8')
  const gallery = readFileSync(resolve('outputs/ThinkBeyond-Gallery.html'), 'utf8')
  const desktop = readFileSync(resolve('desktop/src-tauri/dist/index.html'), 'utf8')
  assert.ok(desktop === editor, 'PC must embed the current Web editor')
  const pages = {editor, desktop, gallery}
  let finish
  const server = createServer((req, res) => {
    const page = pages[req.url.slice(1)]
    if (!page) return res.writeHead(404).end()
    const cut = page.indexOf('<script type="application/json"')
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'})
    res.write(page.slice(0, cut))
    finish = () => res.end(page.slice(cut))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  for (const name of Object.keys(pages)) {
    const pc = name === 'desktop'
    const p = await browser.newPage({viewport:pc ? {width:1280,height:720} : {width:360,height:640}})
    if (pc) await p.addInitScript(() => { window.__TAURI__ = {core:{invoke:async()=>null}} })
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    await p.goto('http://127.0.0.1:' + server.address().port + '/' + name, {waitUntil:'commit'})
    const status = p.locator('#startup[role=status]')
    await status.waitFor({state:'visible', timeout:4000})
    await status.locator('img').evaluate(img => img.decode())
    assert.ok(await status.evaluate(el => el.clientWidth === innerWidth && el.clientHeight === innerHeight))
    assert.equal(await p.locator('#idea').count(), 0)
    const indicator = status.locator('.startupTrack')
    const first = await indicator.screenshot()
    await p.waitForTimeout(220)
    assert.notDeepEqual(await indicator.screenshot(), first)
    await p.emulateMedia({reducedMotion:'reduce'})
    assert.equal(await status.evaluate(el => el.getAnimations({subtree:true}).length), 0)
    finish()
    await p.waitForLoadState('load')
    assert.deepEqual(errors, [])
    assert.equal(await p.locator('#startup').count(), 0)
    assert.ok(await p.locator(name === 'gallery' ? '#app h1' : '#idea').isVisible())
    if (pc) {
      await p.click('.creationTools summary')
      assert.ok(await p.locator('[data-a=openProject]').first().isVisible())
    }
    await p.evaluate(() => window.dispatchEvent(new Event('error')))
    assert.equal(await p.locator('#startup').count(), 0)
    await p.close()
  }
  const preview = await browser.newPage()
  await preview.setContent(gallery.slice(0, gallery.indexOf('<script type="application/json"')))
  await preview.evaluate(() => window.dispatchEvent(new Event('error')))
  assert.match(await preview.innerText('#startup[role=alert]', {timeout:3000}), /展示页加载失败，请重新加载/)
  await preview.close()
  const broken = await browser.newPage()
  await broken.addInitScript(() => {
    if (!window.name) { window.name = 'retry'; window.WebAssembly = undefined }
  })
  await broken.goto(require('node:url').pathToFileURL(resolve('outputs/ThinkBeyond.html')).href)
  assert.match(await broken.innerText('#startup[role=alert]', {timeout:3000}), /WebAssembly/)
  await broken.getByRole('button',{name:'重新加载'}).click({timeout:3000})
  await broken.locator('#idea').waitFor({timeout:10000})
  assert.equal(await broken.locator('#startup').count(), 0)
})
