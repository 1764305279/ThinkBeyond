'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {createServer} = require('node:http')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launch = require('./browser.cjs')

test('Web and PC startup paints before the payload, respects reduced motion and clears on render', async t => {
  const browser = await launch()
  t.after(() => browser.close())
  const editor = readFileSync(resolve('outputs/ThinkBeyond.html'), 'utf8')
  const gallery = readFileSync(resolve('outputs/ThinkBeyond-Gallery.html'), 'utf8')
  const desktop = readFileSync(resolve('desktop/src-tauri/dist/index.html'), 'utf8')
  assert.ok(!editor.includes('id="modelWasm"') && desktop.includes('id="modelWasm"'))
  for (const text of ['原型体验指南','版本与开发进度','带我做一局','选择分类和风格']) {
    assert.ok(!editor.includes(text) && desktop.includes(text), text)
  }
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
    assert.ok(await p.locator(name === 'gallery' ? '#app h1' : pc ? '.gameCatalog' : '.rankLead').isVisible())
    if (pc) {
      await p.click('.workspaceSwitch [data-a=home]')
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
  await broken.locator('.rankLead').waitFor({timeout:10000})
  assert.equal(await broken.locator('#startup').count(), 0)
})

test('offline rankings use local plays, excluding previews and built-in counts',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const p=await browser.newPage({offline:true,reducedMotion:'reduce'})
  const file=pathToFileURL(resolve('outputs/ThinkBeyond.html')).href
  await p.goto(file+'#create')
  await p.waitForSelector('#idea')
  assert.equal(await p.getByRole('link',{name:'下载'}).getAttribute('href'),'https://tb.jihutuku.cn/download')
  await p.getByRole('link',{name:'排行榜'}).click()
  assert.equal(p.url(),file)
  const list=p.locator('.rankGrid button')
  const ids=()=>list.evaluateAll(buttons=>buttons.map(b=>b.dataset.id))
  const samples=await ids()
  assert.equal(samples.length,5)
  await list.nth(1).click()
  await p.click('[data-a=back]')
  assert.match(await p.innerText('.rankHeading'),/示例榜单/)
  await p.click('[data-a=play][data-id=wood]')
  await p.click('.playNow')
  await p.waitForSelector('#board[data-state=run]')
  await p.click('[data-a=exitGame]')
  await p.click('[data-a=back]')
  assert.deepEqual(await ids(),['wood'])
  assert.match(await list.first().innerText(),/1 次游玩/)
  await p.evaluate(id=>{
    const other=lookup(id)
    countUp(other,'plays')
    countUp(other,'plays')
  },samples[0])
  await p.reload()
  assert.deepEqual(await ids(),[samples[0],'wood'])
  assert.match(await list.first().innerText(),/2 次游玩/)
})

test('Web rankings, creation routes and a single post-login submission at both viewport sizes',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const read=file=>readFileSync(resolve(file),'utf8')
  const html=read('outputs/ThinkBeyond.html')
  assert.doesNotMatch(html,/downloadLink/)
  const online=require('../server/php/editor-page.cjs')(html,read)
  const idea='森林里点击 12 只萤火虫，限时 30 秒'
  for(const width of [1440,320]){
    const p=await browser.newPage({viewport:{width,height:800},hasTouch:width===320,reducedMotion:'reduce'})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.name))
    p.setDefaultTimeout(10000)
    let signIns=0
    const catalog={online:true,demo:true,models:[],teams:[],user:null}
    await p.route('**/*',route=>{
      const path=new URL(route.request().url()).pathname
      if(path==='/')return route.fulfill({contentType:'text/html',body:online})
      if(path==='/api/catalog')return route.fulfill({json:catalog})
      if(path==='/api/demo'){
        signIns++
        return route.fulfill({json:{...catalog,user:{id:8,balance:0,held:0}}})
      }
      return route.fulfill({json:{rows:[],total:0}})
    })
    await p.goto('http://127.0.0.1/')
    await p.waitForSelector('.rankLead')
    assert.deepEqual(await p.locator('nav a').allTextContents(),['排行榜','创作','下载'])
    assert.deepEqual(await p.locator('nav a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href'))),['/','/#create','/download'])
    assert.equal(await p.getByRole('link',{name:'下载客户端',exact:true}).getAttribute('href'),'/download')
    assert.equal(await p.locator('.downloadLink').getAttribute('href'),'/download')
    assert.match(await p.innerText('.rankHeading'),/示例榜单/)
    const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    await fits()
    await p.click('.rankLead')
    await p.waitForSelector('.gameDetail')
    await p.click('[data-a=back]')
    await p.click('nav [data-a=home]')
    assert.equal(new URL(p.url()).hash,'#create')
    assert.equal(await p.innerText('.webCreate h1'),'思无界，造万物')
    assert.equal(await p.locator('#mode,.featured,.samples,.firstGuide,[data-modeling]').count(),0)
    assert.equal(await p.evaluate(()=>{
      for(const dest of ['creation','modeling'])go(dest)
      return screen==='home'&&!['teamVersion','help','aiCreate','modeling','guided'].some(k=>Object.hasOwn(actions,k))
    }),true)
    await fits()
    await p.fill('#idea',idea)
    await p.click('[data-a=create]')
    await p.waitForSelector('#accountForm')
    await p.keyboard.press('Escape')
    assert.equal(await p.inputValue('#idea'),idea)
    assert.equal(await p.evaluate(()=>db.projects.length),0)
    await p.goBack()
    await p.waitForSelector('.rankLead')
    await p.goForward()
    assert.equal(await p.inputValue('#idea'),idea)
    await p.press('#idea','Enter')
    await p.click('#accountForm button[type=submit]')
    await p.waitForSelector('.studio')
    assert.equal(signIns,1)
    assert.deepEqual(await p.evaluate(()=>db.projects.map(d=>newest(d).target)),[12])
    assert.deepEqual(errors,[])
    await p.close()
  }
})
