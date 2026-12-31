'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {createServer} = require('node:http')
const {resolve} = require('node:path')
const launch = require('./browser.cjs')

test('Web startup paints before the payload, respects reduced motion and clears on render', async t => {
  const browser = await launch()
  t.after(() => browser.close())
  const editor = readFileSync(resolve('outputs/ThinkBeyond.html'), 'utf8')
  const gallery = readFileSync(resolve('outputs/ThinkBeyond-Gallery.html'), 'utf8')
  const pages = {editor, gallery}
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
    const p = await browser.newPage({viewport:name === 'editor' ? {width:1280,height:720} : {width:360,height:640}})
    await p.goto('http://127.0.0.1:' + server.address().port + '/' + name, {waitUntil:'commit'})
    const status = p.locator('#startup[role=status]')
    await status.waitFor({state:'visible', timeout:4000})
    const indicator = status.locator('.startupTrack')
    const first = await indicator.screenshot()
    await p.waitForTimeout(220)
    assert.notDeepEqual(await indicator.screenshot(), first)
    await p.emulateMedia({reducedMotion:'reduce'})
    assert.equal(await indicator.evaluate(el => el.getAnimations({subtree:true}).length), 0)
    finish()
    await p.waitForLoadState('load')
    assert.equal(await status.count(), 0)
    assert.ok(await p.locator(name === 'editor' ? '#idea' : '#app h1').isVisible())
    await p.close()
  }
  const broken = await browser.newPage()
  await broken.addInitScript(() => { window.WebAssembly = undefined })
  await broken.goto(require('node:url').pathToFileURL(resolve('outputs/ThinkBeyond.html')).href)
  assert.match(await broken.innerText('#startup[role=alert]', {timeout:3000}), /WebAssembly/)
  assert.ok(await broken.getByRole('button',{name:'重新加载'}).isVisible())
})
