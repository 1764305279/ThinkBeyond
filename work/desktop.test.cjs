'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const assert = require('node:assert/strict')
const {test} = require('node:test')
const launch = require('./browser.cjs')

const index = path.resolve(__dirname, '../desktop/src-tauri/dist/index.html')
const url = pathToFileURL(index).href
const pick = action => '[data-a="' + action + '"]'

test('Windows icon has valid small and large PNG frames', async()=>{
  const sharp=require('sharp')
  const ico=fs.readFileSync(path.resolve(__dirname,'../desktop/src-tauri/icons/icon.ico'))
  const sizes=[16,24,32,48,64,128,256]
  assert.equal(ico.readUInt16LE(4),sizes.length)
  for(const [i,size] of sizes.entries()){
    const entry=6+16*i,start=ico.readUInt32LE(entry+12),length=ico.readUInt32LE(entry+8)
    const png=ico.subarray(start,start+length)
    const image=await sharp(png).metadata()
    assert.deepEqual([image.format,image.width,image.height],['png',size,size])
    const original=await sharp(path.resolve(__dirname,'art/ThinkBeyond.svg')).resize(size).png().toBuffer()
    assert.ok(png.equals(original))
  }
})

test('desktop and offline editors have identical embedded content', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../outputs/ThinkBeyond.html'))
  assert.ok(fs.readFileSync(index).equals(html))
  const config = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../desktop/src-tauri/tauri.conf.json')))
  assert.equal(config.app.withGlobalTauri, true)
  assert.equal(config.build.frontendDist, 'dist')
})

test('legacy v1 projects reopen independently and acquire a default design for every version', async t => {
  const browser = await launch()
  t.after(() => browser.close())
  const page = await browser.newPage({offline:true})
  page.setDefaultTimeout(5000)
  const cfg = {theme:'wood',mode:'tap',time:30,target:12,lives:3,speed:1,item:'light'}
  const legacy = {
    format:'ThinkBeyond',version:1,title:'旧版森林',
    line:[{id:'sample-source',title:'原作',author:'虚构作者',v:2}],
    versions:[{...cfg,target:8},cfg]
  }
  await page.addInitScript(file => {
    window.__TAURI__ = {core:{async invoke(command, args) {
      if (command === 'open_project') return structuredClone(file)
      if (command === 'save_project') {
        window.saved = JSON.parse(args.data)
        return true
      }
      throw new Error('unexpected file command')
    }}}
  }, legacy)
  await page.goto(url)
  const design = await page.evaluate(() => designDefaults)
  await page.keyboard.press('Control+o')
  const original = await page.evaluate(() => db.projects[0])
  assert.deepEqual(original.versions.map(v => v.ui), [design,design])
  await page.keyboard.press('Control+o')
  await page.locator(pick('history')).click()
  await page.click('[data-a="restore"][data-id="1"]')
  await page.keyboard.press('Control+s')
  const [copy,untouched] = await page.evaluate(() => db.projects)
  assert.notEqual(copy.id, original.id)
  assert.deepEqual(untouched, original)
  assert.deepEqual(await page.evaluate(() => window.saved), {
    ...legacy, versions:[cfg,...legacy.versions], designs:[design,design,design]
  })
})

test('effects follow each revision through restore, file round trip, publication and remix', async t => {
  const browser = await launch()
  t.after(() => browser.close())
  const page = await browser.newPage({offline:true})
  const cfg = {theme:'wood',mode:'tap',time:30,target:12,lives:3,speed:1,item:'light'}
  const effects = {schemaVersion:1,damage:[],pickup:[{
    id:'gold',version:1,preset:'ring',delayMs:80,
    params:{color:'#ffdd88',radiusPx:42,durationMs:350,lineWidthPx:4}
  }]}
  await page.addInitScript(file => {
    window.saved = file
    window.__TAURI__ = {core:{async invoke(command,args) {
      if(command === 'open_project') return structuredClone(window.saved)
      if(command === 'save_project') { window.saved=JSON.parse(args.data); return true }
      throw Error('unexpected command')
    }}}
  }, {format:'ThinkBeyond',version:1,title:'星光',line:[],versions:[cfg,cfg],effects:[effects,null]})
  await page.goto(url)
  const press = action => page.locator(pick(action)).first().click()
  const restore = async i => {
    await press('history')
    await page.click('[data-a="restore"][data-id="'+i+'"]')
  }
  await press('openProject')
  await restore(1)
  assert.equal(await page.evaluate(() => 'effects' in project().versions[0]), false)
  await restore(1)
  await page.fill('#say','把数量改成 8 只萤火虫。')
  await press('send')
  assert.equal(await page.evaluate(() => {
    const v=project().versions
    return v[0].effects.pickup[0].params !== v[1].effects.pickup[0].params
  }),true)
  await press('saveProject')
  assert.deepEqual(await page.evaluate(() => window.saved.effects),[effects,effects,null,effects,null])
  await press('openProject')
  await press('publish')
  await page.check('input[name=allow]')
  await page.check('input[name=confirm]')
  await page.click('#publishForm button[type=submit]')
  const frozen = {...effects,win:[],loss:[]}
  assert.deepEqual(await page.evaluate(() => db.releases[0].effects),frozen)
  await press('play')
  await press('remix')
  await page.click('#fork button[type=submit]')
  assert.deepEqual(await page.evaluate(() => project().versions[0].effects),frozen)
  assert.equal(await page.evaluate(() => {
    const v=project().versions[0]
    return v.cfg.target===8 && v.effects.pickup[0]!==db.releases[0].effects.pickup[0]
  }),true)
  await page.evaluate(() => { project().versions[0].effects.schemaVersion=99 })
  await press('publish')
  await page.check('input[name=confirm]')
  await page.click('#publishForm button[type=submit]')
  assert.match(await page.innerText('#publishForm #err'),/特效无法发布/)
  assert.deepEqual(await page.evaluate(() => db.releases.map(r=>r.effects)),[frozen])
})

test('offline project picker, independent histories, cancellation and browser isolation', async t => {
  const browser = await launch()
  t.after(() => browser.close())
  const ctx = await browser.newContext({viewport:{width:1024,height:700},offline:true})
  const page = await ctx.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', err => errors.push(err.name))
  const press = action => page.locator(pick(action)).first().click()
  const projects = () => page.evaluate(() => db.projects)
  await page.goto(url)
  assert.equal(await page.locator(pick('openProject')).count(), 0)
  await page.addInitScript(() => {
    window.saved = null
    window.calls = []
    window.__TAURI__ = {core:{async invoke(command, args) {
      window.calls.push(command)
      if (window.cancelPicker) return null
      if (window.failPicker) throw '测试文件格式有误'
      if (command === 'save_project') {
        window.saved = JSON.parse(args.data)
        return true
      }
      if (command === 'open_project') return structuredClone(window.saved)
      throw new Error('unexpected file command')
    }}}
  })
  await page.reload()
  await page.locator(pick('openProject')).waitFor()
  await page.click('[data-a="play"][data-id="wood"]')
  await press('remix')
  await page.locator('#fork button[type=submit]').click()
  const prompt = '把数量改成 8 只萤火虫。'
  await page.fill('#say', prompt)
  await press('send')
  await press('rename')
  await page.fill('#rename input', '测试森林 · 这是一份有很长标题的二创工程')
  await page.locator('#rename .btn').click()
  const [original] = await projects()
  const design = await page.evaluate(() => designDefaults)
  assert.deepEqual(original.versions.map(v => v.cfg.target), [8,12])
  assert.equal(original.line.length, 1)
  assert.equal(await page.evaluate(() => document.querySelector('.studio header .bar').scrollWidth <= innerWidth), true)
  await page.keyboard.press('Control+s')
  const file = await page.evaluate(() => window.saved)
  assert.deepEqual(file, {
    format:'ThinkBeyond',version:1,title:original.title,line:original.line,
    versions:original.versions.map(v => v.cfg),
    designs:original.versions.map(() => design)
  })
  assert.equal(JSON.stringify(file).includes(prompt), false)
  await page.evaluate(() => {window.cancelPicker = true})
  await press('openProject')
  await press('saveProject')
  assert.deepEqual(await projects(), [original])
  await page.evaluate(() => {window.cancelPicker = false; window.failPicker = true})
  await press('openProject')
  assert.match(await page.locator('#notice').innerText(), /格式有误/)
  assert.deepEqual(await projects(), [original])
  await page.evaluate(() => {window.failPicker = false})
  await page.keyboard.press('Control+o')
  const [reopened, untouched] = await projects()
  assert.equal(reopened.title, original.title)
  assert.notEqual(reopened.id, original.id)
  assert.deepEqual(reopened.line, original.line)
  assert.deepEqual(reopened.versions.map(v => v.cfg), file.versions)
  assert.deepEqual(reopened.versions.map(v => v.ui), file.designs)
  assert.deepEqual(untouched, original)
  await press('history')
  await page.keyboard.press('Control+o')
  assert.equal((await projects()).length, 2)
  await page.click('[data-a="restore"][data-id="1"]')
  await press('saveProject')
  assert.deepEqual(await page.evaluate(() => window.saved.versions.map(c => c.target)), [12,8,12])
  assert.deepEqual(await page.evaluate(() => window.saved.designs[0]), file.designs[1])
  assert.deepEqual((await projects())[1], original)
  await press('publish')
  await page.check('input[name=confirm]')
  await page.click('#publishForm button[type=submit]')
  const [download] = await Promise.all([page.waitForEvent('download'), press('export')])
  const exported = (await download.path()) + '.html'
  await download.saveAs(exported)
  t.after(() => fs.rmSync(exported, {force:true}))
  assert.equal(fs.readFileSync(exported,'utf8').includes(prompt), false)
  await page.goto(pathToFileURL(exported).href)
  await page.locator('.gameGrid').waitFor()
  assert.equal(await page.locator(pick('openProject')).count(), 0)
  assert.deepEqual(errors, [])
})

test('only desktop subscribes, shows update details and preserves edits across background checks',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true,viewport:{width:1024,height:700}})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url)
  assert.equal(await page.locator(pick('updates')).count(),0)
  await page.addInitScript(()=>{
    window.calls=[]
    window.subscriptions=0
    window.initial={phase:'current',version:'0.2.1',current:'main-111111111111',latest:'main-111111111111'}
    window.__TAURI__={
      event:{async listen(event,cb){
        if(event!=='update-status')throw Error('wrong event')
        window.subscriptions++
        window.notify=changes=>cb({payload:{...window.initial,...changes}})
      }},
      core:{async invoke(name,args){
        window.calls.push([name,args])
        if(name==='open_release_page')return
        if(name!=='update_status')throw Error('unexpected command')
        return {...window.initial,phase:args.refresh?'checking':'current'}
      }}
    }
  })
  await page.reload()
  const press=action=>page.locator(pick(action)).first().click()
  const available={phase:'available',latest:'main-222222222222'}
  await page.fill('#idea','森林里找到 12 只萤火虫')
  await page.evaluate(change=>window.notify(change),available)
  assert.equal(await page.locator(pick('updates')).innerText(),'有新版本')
  assert.equal(await page.locator('#idea').inputValue(),'森林里找到 12 只萤火虫')
  assert.equal(await page.locator('dialog[open]').count(),0)
  await press('updates')
  const info=page.locator('#updateInfo')
  assert.match(await info.innerText(),/每 10 分钟/)
  assert.match(await info.innerText(),/main-222222222222/)
  await press('refreshUpdate')
  assert.ok(await page.locator(pick('refreshUpdate')).isDisabled())
  for(const [phase,pattern] of [['missingClient',/未找到/],['pending',/尚未就绪/],['unreachable',/网络/],['current',/已是最新/],['local',/本地构建/]]){
    await page.evaluate(phase=>window.notify({phase}),phase)
    assert.match(await info.innerText(),pattern)
  }
  await press('releasePage')
  assert.deepEqual(await page.evaluate(()=>window.calls),[
    ['update_status',{refresh:false}],['update_status',{refresh:true}],['open_release_page',undefined]
  ])
  await press('cancel')
  await press('create')
  await page.locator(pick('history')).waitFor()
  await page.fill('#say','保留未提交的编辑')
  await page.evaluate(change=>window.notify(change),available)
  assert.equal(await page.locator('#say').inputValue(),'保留未提交的编辑')
  assert.equal(await page.evaluate(()=>window.subscriptions),1)
  assert.ok(await page.evaluate(()=>document.querySelector('.studio header .bar').scrollWidth<=innerWidth))
  assert.deepEqual(errors,[])
})
