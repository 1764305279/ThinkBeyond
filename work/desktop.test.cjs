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

test('desktop embeds the editor with a native launch command and no web player or HTML exporter', () => {
  const html = fs.readFileSync(index,'utf8')
  assert.match(html,/native.invoke\('play_game'/)
  assert.doesNotMatch(html,/function startSession\(|function simulationClock\(|documentCopy\.outerHTML/)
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

test('mixed scene and classic revisions reopen as an editable independent desktop project', async t => {
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true})
  page.setDefaultTimeout(5000)
  await page.addInitScript(()=>{
    window.__TAURI__={core:{async invoke(command,args){
      if(command==='save_project'){window.saved=JSON.parse(args.data);return true}
      if(command==='open_project')return structuredClone(window.saved)
      throw new Error('unexpected file command')
    }}}
  })
  await page.goto(url)
  const press=action=>page.locator(pick(action)).first().click()
  await page.fill('#idea','30秒内点击12只萤火虫')
  await press('create')
  await page.fill('#say','点亮两座灯塔后出现救援船')
  await press('send')
  await press('sceneEdit')
  await page.fill('#sceneEditor [name=x]','303')
  await page.click('#sceneEditor [type=submit]')
  await page.keyboard.press('Control+s')
  const saved=await page.evaluate(()=>window.saved)
  assert.deepEqual(saved.versions.map(v=>v.mode),['scene','scene','tap'])
  assert.equal(saved.versions[0].entities[0].x,303)
  assert.equal(saved.versions[1].entities[0].x,238)
  assert.ok(!JSON.stringify(saved).includes('点亮两座灯塔'))
  await page.keyboard.press('Control+o')
  assert.deepEqual(await page.evaluate(()=>project().versions.map(v=>v.cfg)),saved.versions)
  await press('publish')
  await page.waitForSelector('[data-a=tryRevision]')
  await press('cancel')
  await press('history')
  await page.click('[data-a=restore][data-id="2"]')
  await page.waitForSelector('[data-a=params]')
  assert.deepEqual(await page.evaluate(()=>newest(project())),saved.versions[2])
  assert.deepEqual(await page.evaluate(()=>db.projects[1].versions.map(v=>v.cfg)),saved.versions)
  assert.deepEqual(await page.evaluate(()=>window.saved),saved)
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
      if (command === 'play_game') {window.played=args;return true}
      if (command === 'save_game') {window.published=JSON.parse(args.data);return true}
      if (command === 'open_game') return structuredClone(window.published)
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
  await press('exitGame')
  await press('remix')
  await page.locator('#fork button[type=submit]').click()
  const prompt = '把数量改成 8 只萤火虫。'
  await page.fill('#say', prompt)
  await press('send')
  await press('design')
  await page.locator('#design input[name="tone"][value="blue"]').evaluate(input => input.click())
  await page.locator('#design').evaluate(form => form.requestSubmit())
  await press('rename')
  await page.fill('#rename input', '测试森林 · 这是一份有很长标题的二创工程')
  await page.locator('#rename .btn').click()
  const [original] = await projects()
  assert.deepEqual(original.versions.map(v => v.cfg.target), [8,8,12])
  assert.equal(original.versions[0].ui.tone, 'blue')
  assert.equal(original.line.length, 1)
  assert.equal(await page.evaluate(() => document.querySelector('.studio header .bar').scrollWidth <= innerWidth), true)
  await page.keyboard.press('Control+s')
  const file = await page.evaluate(() => window.saved)
  assert.deepEqual(file, {
    format:'ThinkBeyond',version:1,title:original.title,line:original.line,
    versions:original.versions.map(v => v.cfg),
    designs:original.versions.map(v => v.ui)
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
  await page.click('[data-a="restore"][data-id="2"]')
  await press('saveProject')
  assert.deepEqual(await page.evaluate(() => window.saved.versions.map(c => c.target)), [12,8,8,12])
  assert.deepEqual(await page.evaluate(() => window.saved.designs[0]), file.designs[2])
  assert.deepEqual((await projects())[1], original)
  await press('run')
  await page.waitForFunction(()=>window.played)
  assert.deepEqual(await page.evaluate(()=>window.played.cfg),file.versions[2])
  await press('publish')
  await page.check('input[name=confirm]')
  await page.click('#publishForm button[type=submit]')
  await press('export')
  const pack=await page.evaluate(()=>window.published)
  assert.equal(pack.format,'ThinkBeyond.Game')
  assert.equal(pack.version,1)
  assert.equal(pack.release.cfg.target,12)
  assert.equal(pack.release.allow,false)
  assert.deepEqual(pack.release.line,original.line)
  assert.deepEqual(Object.keys(pack.release).sort(),['allow','author','cfg','id','intro','line','title','ui','v'])
  assert.equal(JSON.stringify(pack).includes(prompt),false)
  await press('cancel')
  await press('mine')
  await press('openGame')
  assert.equal(await page.evaluate(()=>db.imports?.length||0),0)
  await press('exitGame')
  assert.equal(await page.locator(pick('remix')).count(),0)
  const receiver=await browser.newPage({offline:true})
  receiver.setDefaultTimeout(8000)
  await receiver.addInitScript(file=>{
    window.received=file
    window.__TAURI__={core:{async invoke(command){
      if(command==='open_game')return structuredClone(window.received)
      throw new Error('unexpected operation')
    }}}
  },pack)
  await receiver.goto(url)
  await receiver.click(pick('openGame'))
  await receiver.waitForSelector('.gameGrid')
  await receiver.click(pick('exitGame'))
  assert.equal(await receiver.locator(pick('remix')).count(),0)
  assert.equal(await receiver.locator(pick('open')).count(),0)
  await receiver.reload()
  await receiver.click(pick('openGame'))
  await receiver.click(pick('exitGame'))
  await receiver.evaluate(()=>{window.received.release.cfg.target=8})
  await receiver.click(pick('openGame'))
  await receiver.getByText(/标识冲突/).waitFor()
  assert.deepEqual(await receiver.evaluate(()=>[db.projects.length,db.releases.length,db.imports.map(x=>x.cfg.target)]),[0,0,[12]])
  assert.deepEqual(errors, [])
})

test('native launch, alternate Three.js mesh, revision gate and an attributed game remix',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true})
  page.setDefaultTimeout(12000)
  await page.addInitScript(()=>{
    window.__TAURI__={core:{async invoke(command,args){
      if(command==='play_game'){window.played=structuredClone(args.cfg);return Boolean(window.didInteract)}
      if(command==='save_game'){window.pack=JSON.parse(args.data);return true}
      throw new Error('unexpected operation')
    }}}
  })
  const press=action=>page.locator(pick(action)).first().click()
  await page.goto(url)
  await page.fill('#idea','做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去')
  await press('create')
  await press('sceneEdit')
  const mesh=page.getByLabel('模型资源')
  await mesh.selectOption('starlight')
  await page.click('#spatialEditor [name=undo]')
  assert.equal(await mesh.inputValue(),'key')
  await page.click('#spatialEditor [name=redo]')
  assert.equal(await mesh.inputValue(),'starlight')
  await page.click('#spatialEditor [type=submit]')
  await press('run')
  await press('publish')
  await page.getByText('先试玩当前版本',{exact:true}).waitFor()
  await page.evaluate(()=>{window.didInteract=true})
  await press('tryRevision')
  await press('publish')
  await page.check('input[name=allow]')
  await page.check('input[name=confirm]')
  await page.click('#publishForm [type=submit]')
  await press('export')
  const pack=await page.evaluate(()=>window.pack)
  assert.equal(pack.release.cfg.entities[0].model.id,'starlight')
  assert.equal(pack.release.cfg.entities[0].id,'key-1')
  assert.deepEqual(pack.release.cfg,await page.evaluate(()=>window.played))
  const other=await browser.newPage({offline:true})
  other.setDefaultTimeout(12000)
  await other.addInitScript(file=>{
    window.__TAURI__={core:{async invoke(command,args){
      if(command==='open_game')return structuredClone(file)
      if(command==='play_game')return true
      if(command==='save_game'){window.child=JSON.parse(args.data);return true}
      throw new Error('unexpected operation')
    }}}
  },pack)
  const click=action=>other.locator(pick(action)).first().click()
  await other.goto(url)
  await click('openGame')
  await click('run')
  await click('remix')
  await other.locator('#fork [data-a=forkHint]').filter({hasText:'2 把钥匙'}).click()
  assert.equal(await other.inputValue('#forkidea'),'目标改为 2 把钥匙')
  await other.fill('#forkidea','限时四十五秒，目标改为两把钥匙')
  await other.click('#fork [type=submit]')
  await click('sceneEdit')
  assert.equal(await other.inputValue('#spatialEditor [name=target]'),'2')
  assert.equal(await other.inputValue('#spatialEditor [name=time]'),'45')
  await other.fill('#spatialEditor [name=time]','50')
  await other.click('#spatialEditor [type=submit]')
  await click('run')
  await click('publish')
  await other.check('input[name=confirm]')
  await other.click('#publishForm [type=submit]')
  await click('export')
  const child=await other.evaluate(()=>window.child.release)
  assert.notEqual(child.id,pack.release.id)
  assert.equal(child.line[0].author,pack.release.author)
  assert.equal(child.line[0].id,pack.release.id)
  assert.equal(child.cfg.rules.find(r=>r.event==='count').value,2)
  assert.equal(child.cfg.time,50)
  assert.deepEqual(child.cfg.entities,pack.release.cfg.entities)
  assert.equal(await other.evaluate(()=>db.imports[0].cfg.time),30)
  assert.equal(await other.evaluate(()=>sceneGoal(db.imports[0].cfg).value),3)
})
