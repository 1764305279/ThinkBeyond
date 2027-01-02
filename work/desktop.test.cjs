'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const assert = require('node:assert/strict')
const {test} = require('node:test')
const launch = require('./browser.cjs')

const index = path.resolve(__dirname, '../desktop/src-tauri/dist/index.html')
const url = pathToFileURL(index).href
// Loading the embedded WASM and models has a separate budget from UI actions.
const openEditor = async page => {
  await page.goto(url, {timeout: 30000})
  // The native title bar starts in Games and owns its own navigation.
  if(await page.locator('#pcTitlebar').count())return
  if(await page.locator('.gameCatalog').count())await page.click('.workspaceSwitch [data-a=home]')
}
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

test('desktop preparation refreshes the editor, key preview and both standalone games', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../outputs/ThinkBeyond.html'))
  const desktop = fs.readFileSync(index,'utf8')
  assert.ok(desktop.includes('id="modelScript"') && !html.toString().includes('id="modelScript"'))
  assert.equal( /id="buildInfo">([^<]+)/.exec(desktop)[1], /id="buildInfo">([^<]+)/.exec(html.toString())[1])
  const key = fs.readFileSync(path.resolve(__dirname, '../outputs/ThinkBeyond-Key.html'))
  assert.ok(key.length > 0 && fs.readFileSync(path.join(path.dirname(index), 'key.html')).equals(key))
  for(const [game,source] of [['Fish','fish-ui.js'],['Bubble','bubble-ui.js']]){
    const code=fs.readFileSync(path.join(__dirname,'src',source),'utf8')
    const solo=fs.readFileSync(path.resolve(__dirname,'../outputs/ThinkBeyond-'+game+'.html'),'utf8')
    assert.ok(html.toString().includes(code)&&solo.includes(code),game+' uses current controls in both builds')
  }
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
  await openEditor(page)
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

async function projectWindow(t){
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
  await openEditor(page)
  return page
}

test('desktop checks every 3D revision even when its model list matches an earlier one',async t=>{
  const page=await projectWindow(t)
  const versions=await page.evaluate(()=>{
    const {cfg}=weft.decode3d('3D 密室')
    const legacy=structuredClone(cfg)
    delete legacy.fx3d
    const edited=structuredClone(cfg)
    edited.fx3d={version:1,unlock:{...cfg.fx3d.unlock,asset:cfg.fx3d.interact.asset}}
    window.saved={format:'ThinkBeyond',version:1,title:'密室特效',line:[],versions:[edited,cfg,legacy]}
    return window.saved.versions
  })
  await page.keyboard.press('Control+o')
  await page.locator(pick('saveProject')).waitFor()
  await page.keyboard.press('Control+s')
  assert.deepEqual(await page.evaluate(()=>window.saved.versions),versions)
  // Simulate an installation missing only the sheet used by the older revision.
  await page.evaluate(()=>mediaEntries().delete(window.saved.versions[1].fx3d.unlock.asset))
  await page.keyboard.press('Control+o')
  await page.getByText(/缺少三维特效图集/).waitFor()
  assert.deepEqual(await page.evaluate(()=>db.projects.map(p=>p.versions.map(v=>v.cfg))),[versions])
})

for(const [mode,edit,goal] of [['chop','限时 20 秒，命中 8 刀',{time:20,target:8}],['bubble','森林，每人两条命',{theme:'wood',lives:2}]]){
  test(mode+' saves and reopens an independent desktop remix with rules and credit', async t=>{
    const page=await projectWindow(t)
    const press=action=>page.locator(pick(action)).first().click()
    await page.click(pick('catalog'),{timeout:15000})
    await page.click('[data-a=play][data-id='+mode+']')
    await press('remix')
    await page.fill('#forkidea',edit)
    await page.click('#fork button[type=submit]')
    const original=await page.evaluate(()=>project())
    const cfg=original.versions[0].cfg
    assert.equal(cfg.mode,mode)
    for(const [key,value] of Object.entries(goal))assert.equal(cfg[key],value)
    assert.equal(original.line.at(-1).id,mode)
    await press('saveProject')
    await page.waitForFunction(()=>window.saved)
    await press('openProject')
    await page.waitForFunction(id=>project().id!==id,original.id)
    const copy=await page.evaluate(()=>project())
    assert.deepEqual(copy.versions[0].cfg,cfg)
    assert.deepEqual(copy.line,original.line)
    assert.equal(await page.locator(mode==='bubble'?'.bubbleShell':'.fishGo').count(),1)
    assert.equal(await page.locator(pick('design')).count(),0)
    assert.deepEqual(await page.evaluate(()=>db.projects[1]),original)
  })
}

test('remix titles keep complete Unicode characters when a desktop project is saved and reopened', async t => {
  const page=await projectWindow(t)
  for (const length of [14,15,16]) {
    const prefix='甲'.repeat(length)
    const title=prefix+'🎮双人'
    const originalId=await page.evaluate(title=>{
      const source={...lookup('duo'),title}
      makeProject('创建独立副本',source.cfg,source)
      return project().id
    },title)
    await page.keyboard.press('Control+s')
    await page.waitForFunction(title=>window.saved?.line.at(-1).title===title,title)
    const expected=prefix+(length===14?'🎮':'')+' · 新篇'
    const saved=await page.evaluate(()=>window.saved)
    assert.equal(saved.title,expected)
    await page.keyboard.press('Control+o')
    await page.waitForFunction(id=>project().id!==id,originalId)
    const reopened=await page.evaluate(()=>project())
    assert.equal(reopened.title,expected)
    assert.equal(reopened.line.at(-1).title,title)
    assert.equal(reopened.line.at(-1).author,'思无界')
  }
})

test('a co-op remix keeps its credits, stage goals and designs across a desktop save and restore', async t => {
  const page=await projectWindow(t)
  const press=action=>page.locator(pick(action)).first().click()
  await page.click(pick('catalog'),{timeout:15000})
  await page.click('[data-a=play][data-id=duo]')
  await press('remix')
  await page.click('#fork button[type=submit]')
  for(const prompt of ['只玩一关','换成横版跳跃，闯两关','改成躲机关','集齐三把钥匙开门']){
    await page.fill('#say',prompt)
    await press('send')
    await press('confirmAssistant')
  }
  await page.keyboard.press('Control+s')
  const saved=await page.evaluate(()=>window.saved)
  assert.deepEqual(saved.versions.map(v=>[v.mode,v.target??null]),
    [['scene',null],['traps',2],['jump',2],['duo',1],['duo',3]])
  assert.deepEqual(saved.line,[{id:'duo',title:'双灯渡桥',author:'思无界',v:1}])
  assert.equal(saved.designs[4].skin,'pixel')
  assert.ok(!JSON.stringify(saved).includes('只玩一关'))
  await page.keyboard.press('Control+o')
  await press('history')
  await page.click('[data-a=restore][data-id="3"]')
  assert.deepEqual(await page.evaluate(()=>newest(project())),saved.versions[3])
  assert.deepEqual(await page.evaluate(()=>project().line),saved.line)
  assert.equal(await page.locator('[data-control]').count(),6)
  await press('run')
  await page.waitForSelector('#board[data-state=run]')
  await page.keyboard.press('w')
  await page.waitForFunction(()=>playtested.has(project().versions[0]))
  assert.equal(await page.innerText('#score'),'第 1/1 关')
  assert.deepEqual(await page.evaluate(()=>db.projects[1].versions.map(v=>v.cfg)),saved.versions)
  assert.deepEqual(await page.evaluate(()=>window.saved),saved)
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
  await openEditor(page)
  const press=action=>page.locator(pick(action)).first().click()
  await page.fill('#idea','30秒内点击12只萤火虫')
  await press('create')
  await page.fill('#say','点亮两座灯塔后出现救援船')
  await press('send')
  await press('confirmAssistant')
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

test('effects follow each revision through restore, file round trip, publication and remix', async t => {
  const browser = await launch()
  t.after(() => browser.close())
  const page = await browser.newPage({offline:true})
  const cfg = {theme:'wood',mode:'tap',time:30,target:12,lives:3,speed:1,item:'light'}
  const effects = {schemaVersion:1,damage:[],pickup:[{
    id:'gold',version:1,preset:'ring',delayMs:80,
    params:{color:'#ffdd88',radiusPx:42,durationMs:350,lineWidthPx:4}
  },{
    id:'celebrate',version:1,preset:'sprite',delayMs:0,
    params:{asset:'fx-ps-coin-pickup-glint',frames:6,radiusPx:80,durationMs:600}
  },{
    id:'fishing',version:1,preset:'sprite',delayMs:0,
    params:{asset:'motion-kay-m-tools-fishing-cast',frames:16,radiusPx:96,durationMs:2000}
  },{
    id:'hammer',version:1,preset:'sprite',delayMs:0,
    params:{asset:'act-urban-30-hammer',frames:8,radiusPx:96,durationMs:800}
  }]}
  await page.addInitScript(file => {
    window.saved = file
    window.__TAURI__ = {core:{async invoke(command,args) {
      if(command === 'open_project') return structuredClone(window.saved)
      if(command === 'save_project') { window.saved=JSON.parse(args.data); return true }
      throw Error('unexpected command')
    }}}
  }, {format:'ThinkBeyond',version:1,title:'星光',line:[],versions:[cfg,cfg],effects:[effects,null]})
  await openEditor(page)
  const press = action => page.locator(pick(action)).first().click()
  const restore = async i => {
    await press('history')
    await page.click('[data-a="restore"][data-id="'+i+'"]')
  }
  await page.click('.creationTools summary')
  await press('openProject')
  await restore(1)
  assert.equal(await page.evaluate(() => 'effects' in project().versions[0]), false)
  await restore(1)
  await page.fill('#say','把数量改成 8 只萤火虫。')
  await press('send')
  await press('confirmAssistant')
  assert.equal(await page.evaluate(() => {
    const v=project().versions
    return v[0].effects.pickup[0].params !== v[1].effects.pickup[0].params
  }),true)
  await press('saveProject')
  assert.deepEqual(await page.evaluate(() => window.saved.effects),[effects,effects,null,effects,null])
  const before=await page.evaluate(()=>db.projects)
  // Even a bad reference in an older revision must leave all local drafts untouched.
  await page.evaluate(()=>{ window.saved.effects[3].pickup[1].params.frames++ })
  await press('openProject')
  await page.getByText(/缺少匹配的图集/).waitFor()
  assert.deepEqual(await page.evaluate(()=>db.projects),before)
  await page.evaluate(()=>{ window.saved.effects[3].pickup[1].params.frames-- })
  const playRevision=async()=>{
    await press('run')
    await page.waitForSelector('#board[data-state=run]')
    const surface=await page.locator('#surface').boundingBox()
    await page.mouse.click(surface.x+290*surface.width/960,surface.y+280*surface.height/540)
    await page.waitForFunction(()=>playtested.has(project().versions[0]))
    await press('pause')
    await press('exitGame')
  }
  await press('openProject')
  await playRevision()
  await press('publish')
  await page.check('input[name=allow]')
  await page.check('input[name=confirm]')
  await page.click('#publishForm button[type=submit]')
  const frozen = {...effects,win:[],loss:[]}
  assert.deepEqual(await page.evaluate(() => db.releases[0].effects),frozen)
  await press('play')
  await press('exitGame')
  await press('remix')
  await page.click('#fork button[type=submit]')
  assert.deepEqual(await page.evaluate(() => project().versions[0].effects),frozen)
  assert.equal(await page.evaluate(() => {
    const v=project().versions[0]
    return v.cfg.target===8 && v.effects.pickup[0]!==db.releases[0].effects.pickup[0]
  }),true)
  await playRevision()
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
  await openEditor(page)
  assert.equal(await page.locator(pick('openProject')).count(), 0)
  await page.addInitScript(() => {
    window.saved = null
    window.calls = []
    window.__TAURI__ = {core:{async invoke(command, args) {
      window.calls.push(command)
      if (window.cancelPicker) return null
      if (window.failPicker) throw window.failPicker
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
  await page.click(pick('catalog'),{timeout:15000})
  await page.locator(pick('openProject')).waitFor()
  await page.click('[data-a="play"][data-id="wood"]')
  await press('exitGame')
  await press('remix')
  await page.locator('#fork button[type=submit]').click()
  const prompt = '把数量改成 8 只萤火虫。'
  await page.fill('#say', prompt)
  await press('send')
  await press('confirmAssistant')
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
  await page.evaluate(() => {window.cancelPicker = false})
  for (const [action, message] of [
    ['openProject', '工程文件格式有误或内容不完整。'],
    ['openProject', '草稿 v1 的游戏规则无效。'],
    ['saveProject', '草稿 v2 的界面设置无效。'],
    ['openProject', '草稿 v3 的特效设置无效。'],
    ['saveProject', '特效设置记录数与草稿版本数不一致。']
  ]) {
    await page.evaluate(error => {window.failPicker = error}, message)
    await press(action)
    assert.equal(await page.locator('#notice').innerText(), message)
    assert.deepEqual(await projects(), [original])
    assert.deepEqual(await page.evaluate(() => window.saved), file)
  }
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
  await page.waitForSelector('#board[data-state=run]')
  const surface=await page.locator('#surface').boundingBox()
  await page.mouse.click(surface.x+290*surface.width/960,surface.y+280*surface.height/540)
  await page.waitForFunction(()=>document.querySelector('#score').textContent==='1 / 12')
  assert.equal(await page.innerText('#score'),'1 / 12')
  await press('pause')
  await press('exitGame')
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
  assert.deepEqual(Object.keys(pack.release).sort(),['allow','author','cfg','effects','id','intro','line','title','ui','v'])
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
  await openEditor(receiver)
  await receiver.click(pick('catalog'))
  await receiver.evaluate(()=>{
    window.received.release.effects.pickup=[{
      id:'future',version:1,preset:'sprite',delayMs:0,
      params:{asset:'fx-future-unknown',frames:8,radiusPx:80,durationMs:500}
    }]
  })
  await receiver.click(pick('openGame'))
  await receiver.getByText(/缺少匹配的图集/).waitFor()
  assert.equal(await receiver.evaluate(()=>db.imports?.length||0),0)
  await receiver.evaluate(file=>{window.received=file},pack)
  await receiver.click(pick('openGame'))
  await receiver.waitForSelector('.gameGrid')
  await receiver.click(pick('exitGame'))
  assert.equal(await receiver.locator(pick('remix')).count(),0)
  assert.equal(await receiver.locator(pick('open')).count(),0)
  await receiver.reload()
  await receiver.click(pick('catalog'))
  await receiver.click(pick('openGame'))
  await receiver.click(pick('exitGame'))
  await receiver.evaluate(()=>{window.received.release.cfg.target=8})
  await receiver.click(pick('openGame'))
  await receiver.getByText(/标识冲突/).waitFor()
  assert.deepEqual(await receiver.evaluate(()=>[db.projects.length,db.releases.length,db.imports.map(x=>x.cfg.target)]),[0,0,[12]])
  assert.deepEqual(errors, [])
})

test('desktop 3D remix changes the imported goal and time while preserving models and attribution',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true})
  page.setDefaultTimeout(10000)
  await page.addInitScript(()=>{
    window.__TAURI__={core:{async invoke(command){
      if(command==='open_game')return structuredClone(window.received)
      throw new Error('unexpected operation')
    }}}
  })
  await openEditor(page)
  await page.click(pick('catalog'),{timeout:15000})
  const original=await page.evaluate(()=>{
    const cfg=weft.decode3d('3D 密室').cfg
    cfg.entities.find(e=>e.kind==='key').model.id='starlight'
    const release={id:'room-desktop',v:1,title:'星芒密室',author:'测试作者',intro:'开门',allow:true,line:[],cfg,ui:gameDesign()}
    window.received={format:'ThinkBeyond.Game',version:1,release}
    return release
  })
  await page.click(pick('openGame'))
  await page.click('#playWindow [data-a=remix]')
  await page.locator('#fork [data-a=forkHint]').filter({hasText:'2 把钥匙'}).click()
  assert.equal(await page.inputValue('#forkidea'),'目标改为 2 把钥匙')
  await page.fill('#forkidea','限时四十五秒，目标改为两把钥匙')
  await page.click('#fork [type=submit]')
  await page.click(pick('sceneEdit'))
  assert.equal(await page.inputValue('#spatialEditor [name=target]'),'2')
  assert.equal(await page.inputValue('#spatialEditor [name=time]'),'45')
  await page.fill('#spatialEditor [name=time]','50')
  await page.click('#spatialEditor [type=submit]')
  const {child,source,line}=await page.evaluate(()=>({
    child:project().versions[0].cfg,source:db.imports[0].cfg,line:project().line
  }))
  assert.equal(child.rules.find(r=>r.event==='count').value,2)
  assert.equal(child.time,50)
  assert.deepEqual(child.entities,original.cfg.entities)
  assert.deepEqual(source,original.cfg)
  assert.equal(line[0].id,original.id)
  assert.equal(line[0].author,original.author)
})

test('browser creation and its standalone export never subscribe to desktop updates',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(15000)
  const faults=[],requests=[]
  page.on('pageerror',e=>faults.push(e.message))
  page.on('request',r=>{if(r.url().includes('/download/'))requests.push(r.url())})
  const click=action=>page.locator(pick(action)).first().click()
  const web=pathToFileURL(path.resolve(__dirname,'../outputs/ThinkBeyond.html')).href
  await page.goto(web,{timeout:30000})
  assert.equal(await page.locator(pick('updates')).count(),0)
  await page.getByRole('link',{name:'创作',exact:true}).click()
  assert.equal(await page.locator(pick('updates')).count(),0)
  await page.fill('#idea','森林寻宝，30 秒内点击 12 只萤火虫')
  await click('create')
  await click('testPlay')
  await page.waitForSelector('#board[data-state=run]')
  const surface=await page.locator('#surface').boundingBox()
  await page.mouse.click(surface.x+290*surface.width/960,surface.y+280*surface.height/540)
  await page.waitForFunction(()=>playtested.has(project().versions[0]))
  await click('stop')
  await click('publish')
  await page.check('#publishForm [name=confirm]')
  await page.click('#publishForm [type=submit]')
  const [download]=await Promise.all([page.waitForEvent('download'),click('export')])
  // Even when opened inside a host exposing native commands, a gift is never an editor.
  await page.addInitScript(()=>{
    window.updateCalls=[]
    window.__TAURI__={
      core:{async invoke(name){window.updateCalls.push(name)}},
      event:{async listen(name){window.updateCalls.push(name)}}
    }
  })
  const file=await download.path()
  await page.route('https://fixture.invalid/game.html',route=>route.fulfill({path:file,contentType:'text/html'}))
  await page.goto('https://fixture.invalid/game.html',{timeout:30000})
  assert.equal(await page.evaluate(()=>gift.cfg.target),12)
  assert.equal(await page.locator(pick('updates')).count(),0)
  assert.deepEqual(await page.evaluate(()=>window.updateCalls),[])
  assert.deepEqual(requests,[])
  assert.deepEqual(faults,[])
})

test('only desktop subscribes, shows update details and preserves edits across background checks',async t=>{
  assert.doesNotMatch(fs.readFileSync(index,'utf8'),/api\.github\.com|github\.com\/[^/\s]+\/ThinkBeyond\/releases/i)
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true,viewport:{width:1024,height:700}})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await openEditor(page)
  assert.equal(await page.locator(pick('updates')).count(),0)
  await page.addInitScript(()=>{
    window.calls=[]
    window.subscriptions=0
    window.initial={phase:'current',version:'0.5.9',current:'main-111111111111',latest:'main-111111111111'}
    window.__TAURI__={
      event:{async listen(event,cb){
        if(event!=='update-status')throw Error('wrong event')
        window.subscriptions++
        window.notify=changes=>cb({payload:{...window.initial,...changes}})
      }},
      core:{async invoke(name,args){
        window.calls.push([name,args])
        if(name==='open_release_page')return
        if(name==='download_installer'){
          if(window.failDownload)throw '安装包校验失败，请重新检查更新。'
          return new Promise(resolve=>{window.completeDownload=resolve})
        }
        if(name!=='update_status')throw Error('unexpected command')
        return {...window.initial,phase:args.refresh?'checking':'current'}
      }}
    }
  })
  await page.reload()
  await page.click('.workspaceSwitch [data-a=home]')
  const press=action=>page.locator(pick(action)).first().click()
  const available={phase:'available',latest_version:'0.5.11',latest:'main-222222222222'}
  await page.fill('#idea','森林里找到 12 只萤火虫')
  await page.click('.creationTools summary')
  for(const change of [
    {phase:'unreachable'},{phase:'pending'},{latest:'main-111111111111'},
    {latest_version:'0.5.9'},{latest_version:'0.5.8'},{latest_version:'0.05.11'},
    {latest_version:'0.5.011'},{current:null}
  ]){
    await page.evaluate(value=>window.notify(value),{...available,...change})
    assert.equal(await page.locator(pick('updates')).innerText(),'检查更新')
    assert.doesNotMatch(await page.locator('#notice').textContent(),/有新版本/)
  }
  await page.evaluate(change=>window.notify(change),available)
  assert.match(await page.locator('#notice').textContent(),/有新版本/)
  assert.equal(await page.locator(pick('updates')).innerText(),'有新版本')
  assert.equal(await page.locator('#idea').inputValue(),'森林里找到 12 只萤火虫')
  assert.equal(await page.locator('dialog[open]').count(),0)
  await press('updates')
  const info=page.locator('#updateInfo')
  assert.match(await info.innerText(),/每 10 分钟/)
  assert.match(await info.innerText(),/main-222222222222/)
  assert.match(await info.innerText(),/v0\.5\.11/)
  assert.match(await info.innerText(),/tb\.jihutuku\.cn/)
  const download=info.locator(pick('downloadInstaller'))
  assert.match(await info.innerText(),/请先保存工程.*自动重启/)
  assert.deepEqual(await download.allInnerTexts(),['更新并重启'])
  await download.click()
  assert.ok(await download.isDisabled())
  assert.ok(await page.locator(pick('refreshUpdate')).isDisabled())
  await page.evaluate(()=>document.querySelector('[data-a="downloadInstaller"]').click())
  assert.equal(await page.evaluate(()=>window.calls.filter(([name])=>name==='download_installer').length),1)
  await page.evaluate(()=>window.completeDownload(false))
  await info.getByText(/已取消/).waitFor()
  assert.ok(await download.isEnabled())
  assert.equal(await page.locator('#idea').inputValue(),'森林里找到 12 只萤火虫')
  await page.evaluate(()=>{window.failDownload=true})
  await download.click()
  await info.getByText(/校验失败/).waitFor()
  await press('refreshUpdate')
  assert.ok(await page.locator(pick('refreshUpdate')).isDisabled())
  assert.equal(await download.count(),0)
  for(const [phase,pattern] of [['pending',/尚未就绪/],['unreachable',/网络/],['current',/已是最新/],['local',/本地构建/],['installed',/已安装此版本/]]){
    await page.evaluate(({phase,available})=>window.notify({...available,phase}),{phase,available})
    assert.match(await info.innerText(),pattern)
    assert.equal(await download.count(),0)
  }
  await press('releasePage')
  await press('cancel')
  await page.evaluate(()=>window.notify({phase:'unreachable'}))
  await press('create')
  await press('guideSkip')
  await press('guideConfirm')
  await page.waitForSelector('#board[data-state=run]')
  await page.evaluate(()=>window.notify({phase:'pending'}))
  assert.equal(await page.locator('#board').getAttribute('data-state'),'run')
  await press('exitGame')
  await page.locator(pick('history')).waitFor()
  await page.fill('#say','保留未提交的编辑')
  await page.evaluate(change=>{window.failDownload=false;window.notify(change)},available)
  assert.equal(await page.locator('#say').inputValue(),'保留未提交的编辑')
  await press('updates')
  await download.click()
  await page.evaluate(()=>window.completeDownload(true))
  await info.getByText(/正在启动安装/).waitFor()
  await page.evaluate(change=>window.notify(change),available)
  assert.equal(await download.count(),0)
  assert.ok(await page.locator(pick('refreshUpdate')).isDisabled())
  assert.deepEqual(await page.evaluate(()=>window.calls),[
    ['update_status',{refresh:false}],
    ['download_installer',{tag:available.latest}],
    ['download_installer',{tag:available.latest}],
    ['update_status',{refresh:true}],['open_release_page',undefined],
    ['download_installer',{tag:available.latest}]
  ])
  assert.equal(await page.evaluate(()=>window.subscriptions),1)
  assert.ok(await page.evaluate(()=>document.querySelector('.studio header .bar').scrollWidth<=innerWidth))
  assert.deepEqual(errors,[])
})

test('PC workspaces separate the prompt from games and keep unfinished input', async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  for(const native of [false,true]){
    const page=await browser.newPage({offline:true,viewport:{width:native?1024:1440,height:760},reducedMotion:'reduce'})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    if(native)await page.addInitScript(()=>{window.__TAURI__={core:{invoke:async()=>null}}})
    await page.goto(url, {timeout:30000})
    const click=a=>page.locator(pick(a)).first().click()
    const area=page.locator('.workspaceSwitch')
    assert.deepEqual(await area.locator('button').allTextContents(),['游戏','创作'])
    assert.equal(await area.locator('[aria-pressed=true]').innerText(),'游戏')
    assert.ok(await page.locator('.gameCatalog').isVisible())
    assert.equal(await page.getByText('游戏目录').count(),0)
    await click('home')
    assert.equal(await page.innerText('.pcCreate h1'),'思无界，造万物')
    assert.ok(await page.locator('.pcCreate').evaluate(el=>getComputedStyle(el).backgroundImage.includes('url(')))
    assert.equal(await page.locator('.pcCreate .composer').count(),1)
    assert.equal(await page.locator('.featured,.friendShelf,header,footer,.samples,.hero').count(),0)
    const box=await area.boundingBox()
    assert.ok(box.x<30&&box.y<25)
    const idea='森林里，30 秒点亮 12 只萤火虫'
    await page.fill('#idea',idea)
    await page.locator('#idea').evaluate(el=>el.setSelectionRange(3,6))
    await click('catalog')
    assert.equal(await page.locator('#idea,.composer,.composeArea').count(),0)
    assert.equal(await page.locator('.gameCatalog > :first-child.friendShelf').count(),1)
    assert.ok(await page.locator('.friendPortrait').count()>=4)
    assert.equal(await area.locator('[aria-pressed=true]').innerText(),'游戏')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.inputValue('#idea'),idea)
    assert.deepEqual(await page.locator('#idea').evaluate(el=>[el.selectionStart,el.selectionEnd,el===document.activeElement]),[3,6,true])
    await click('catalog')
    await click('friendGame')
    if(native)await click('exitGame')
    await click('back')
    assert.ok(await page.locator('.friendRow').isVisible())
    await click('home')
    assert.equal(await page.inputValue('#idea'),idea)
    await page.keyboard.press('Enter')
    await page.waitForSelector('.studio')
    assert.equal(await page.evaluate(()=>newest(project()).target),12)
    assert.deepEqual(errors,[])
    await page.close()
  }
})

async function openPC(t){
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true,viewport:{width:1024,height:700},reducedMotion:'reduce'})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    const calls=window.windowActions=[]
    let maximized=false
    const frame={
      setDecorations:on=>calls.push(['frame',on]),isMaximized:async()=>maximized,
      minimize:()=>calls.push('minimize'),close:()=>calls.push('close'),
      toggleMaximize(){
        calls.push('toggle')
        maximized=!maximized
        window.dispatchEvent(new Event('resize'))
      }
    }
    window.__TAURI__={core:{invoke:async()=>null},window:{getCurrentWindow:()=>frame}}
  })
  await openEditor(page)
  const bar=page.locator('#pcTitlebar'),modes=page.getByRole('combobox',{name:'创作模式'})
  const games=bar.getByRole('button',{name:'游戏',exact:true})
  const create=bar.getByRole('button',{name:'创作',exact:true})
  return {page,bar,modes,games,create,errors}
}

test('PC title bar switches games and creation without replacing the current editor',async t=>{
  const {page,bar,modes,games,create,errors}=await openPC(t)
  const visible=selector=>page.locator(selector).filter({visible:true}).count()
  const click=a=>page.locator(pick(a)).filter({visible:true}).first().click()
  assert.deepEqual(await bar.locator('[aria-pressed]').allTextContents(),['游戏','创作'])
  assert.equal(await games.getAttribute('aria-pressed'),'true')
  assert.equal(await visible('.gameCatalog'),1)
  assert.equal(await page.locator('#app .workspaceSwitch').count(),0)
  await page.setViewportSize({width:840,height:700})
  assert.equal(await visible('.gameCatalog'),1)
  assert.equal(await games.getAttribute('aria-pressed'),'true')
  await page.setViewportSize({width:1024,height:700})
  assert.equal(await page.locator('[data-tauri-drag-region]').count(),1)
  assert.equal(await bar.locator('.pcCaption[data-tauri-drag-region]').count(),1)
  assert.equal(await bar.locator('[data-tauri-drag-region] button, button:not([type=button])').count(),0)
  const box=await games.boundingBox()
  assert.ok(box.x<20&&box.y<12)
  await page.keyboard.press('Tab')
  assert.ok(await games.evaluate(b=>b===document.activeElement))
  await page.keyboard.press('ArrowRight')
  assert.ok(await create.evaluate(b=>b===document.activeElement))
  await page.keyboard.press('ArrowLeft')
  assert.equal(await games.getAttribute('aria-pressed'),'true')
  await page.keyboard.press('ArrowRight')
  assert.equal(await modes.inputValue(),'ai')
  assert.deepEqual(await modes.locator('option').allTextContents(),['AI创作','工作台'])
  assert.equal(await visible('.composer'),1)
  assert.equal(await visible('.workspaceSwitch,.friendShelf,.featured,.hero,.samples,.motifShelf,.preview,.suggest'),0)
  const idea='森林里，30 秒点亮 12 只萤火虫'
  await page.fill('#idea',idea)
  await games.click()
  await create.click()
  assert.equal(await page.inputValue('#idea'),idea)
  await page.press('#idea','Enter')
  await page.waitForSelector('#say')
  assert.equal(await visible('.pcProjects button[aria-current=true]'),1)
  assert.equal(await visible('.pcSessions button'),1)
  assert.equal(await visible('.chatlog'),1)
  assert.equal(await visible('.preview,.studio header,.suggest,.tabs'),0)
  const chat=await page.locator('.assistant').boundingBox()
  const rail=await page.locator('.pcLibrary').boundingBox()
  assert.ok(chat.width>600&&chat.x>=rail.width&&chat.y<60,JSON.stringify(chat))
  const id=await page.evaluate(()=>project().id)
  await page.fill('#say','下次再改目标')
  await modes.focus()
  await page.keyboard.press('ArrowDown')
  assert.equal(await modes.inputValue(),'studio')
  assert.equal(await visible('.preview'),1)
  await click('params')
  const target=page.locator('#params [name=target]')
  await target.fill('9')
  await games.click()
  await create.click()
  assert.equal(await modes.inputValue(),'studio')
  assert.ok(await target.isVisible(),'return to the open workbench panel')
  assert.equal(await target.inputValue(),'9')
  await modes.selectOption('ai')
  assert.equal(await page.inputValue('#say'),'下次再改目标')
  await games.click()
  await create.click()
  assert.equal(await page.inputValue('#say'),'下次再改目标')
  await modes.selectOption('studio')
  assert.equal(await target.inputValue(),'9')
  assert.ok(await target.isVisible())
  assert.deepEqual(await page.evaluate(()=>[project().id,newest(project()).target]),[id,12])
  await click('design')
  const blue=page.locator('#design input[name=tone][value=blue]')
  await blue.evaluate(input=>input.click())
  await modes.selectOption('ai')
  await modes.selectOption('studio')
  assert.ok(await blue.isChecked())
  assert.equal(await page.locator('#app .workspaceSwitch').count(),0)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  for(const name of ['最小化','最大化','关闭'])await bar.getByRole('button',{name,exact:true}).click()
  assert.deepEqual(await page.evaluate(()=>window.windowActions),[['frame',false],'minimize','toggle','close'])
  assert.deepEqual(errors,[])
})

test('PC pointer, window events and text editing do not switch workspaces',async t=>{
  const {page,bar,games,create,modes,errors}=await openPC(t)
  await create.click()
  await page.keyboard.press('ArrowLeft')
  assert.equal(await create.getAttribute('aria-pressed'),'true','mouse clicks must not arm arrow navigation')
  const idea=page.locator('#idea')
  await idea.fill('森林里，30 秒点亮 12 只萤火虫')
  await idea.press('ArrowLeft')
  await idea.evaluate(el=>{el.setSelectionRange(3,6);window.originalIdea=el})
  const caption=bar.locator('.pcCaption')
  const box=await caption.boundingBox()
  await page.mouse.move(box.x+10,box.y+18)
  await page.mouse.down()
  await page.mouse.move(box.x-20,box.y+18,{steps:4})
  await page.mouse.up()
  await caption.dblclick()
  assert.deepEqual(await page.evaluate(()=>window.windowActions),[['frame',false]])
  await bar.getByRole('button',{name:'最大化'}).click()
  await page.setViewportSize({width:1440,height:920})
  await bar.getByRole('button',{name:'还原'}).click()
  await page.setViewportSize({width:940,height:700})
  await page.setViewportSize({width:1024,height:700})
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  assert.equal(await bar.count(),1)
  assert.equal(await page.locator('#app .workspaceSwitch').count(),0)
  assert.equal(await modes.inputValue(),'ai')
  assert.ok(await idea.evaluate(el=>el===window.originalIdea))
  assert.deepEqual(await idea.evaluate(el=>[el.selectionStart,el.selectionEnd]),[3,6])
  await create.focus()
  await page.keyboard.press('Control+ArrowLeft')
  await create.dispatchEvent('keydown',{key:'ArrowLeft',repeat:true})
  await create.dispatchEvent('keydown',{key:'ArrowLeft',isComposing:true})
  assert.equal(await create.getAttribute('aria-pressed'),'true')
  await games.click()
  await page.keyboard.press('ArrowRight')
  assert.equal(await games.getAttribute('aria-pressed'),'true')
  await create.click()
  assert.equal(await idea.inputValue(),'森林里，30 秒点亮 12 只萤火虫')
  assert.deepEqual(errors,[])
})

test('empty PC workbench keeps the unsent idea and reopens a real project and conversation',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:920}})
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.name))
  await page.addInitScript(()=>{
    window.__TAURI__={core:{invoke:async()=>null},window:{getCurrentWindow:()=>({
      setDecorations:async()=>{},isMaximized:async()=>false
    })}}
  })
  await openEditor(page)
  await page.getByRole('button',{name:'创作',exact:true}).first().click()
  const mode=page.getByRole('combobox',{name:'创作模式'})
  const idea='森林里，30 秒点亮 12 只萤火虫'
  await page.fill('#idea',idea)
  await mode.selectOption('studio')
  await page.waitForSelector('.preview .stage')
  const first=await page.evaluate(()=>project().id)
  await page.fill('#say','稍后修改跳跃')
  await mode.selectOption('ai')
  assert.equal(await page.inputValue('#idea'),idea)
  await page.press('#idea','Enter')
  await page.waitForSelector('#say')
  const second=await page.evaluate(()=>project().id)
  assert.notEqual(first,second)
  await page.fill('#say','保留第二条输入')
  const projects=page.locator('.pcProjects button')
  assert.equal(await projects.count(),2)
  await projects.last().click()
  assert.equal(await page.inputValue('#say'),'稍后修改跳跃')
  await projects.first().click()
  assert.equal(await page.inputValue('#say'),'保留第二条输入')
  await page.locator('.pcNew').click()
  assert.equal(await page.inputValue('#idea'),'')
  await page.fill('#idea','下一款游戏还没想好')
  await projects.first().click()
  await page.locator('.pcNew').click()
  assert.equal(await page.inputValue('#idea'),'下一款游戏还没想好')
  await projects.first().click()
  await page.locator('.pcSessions button').first().click()
  assert.equal(await page.evaluate(()=>project().id),second)
  assert.equal(await page.locator('.chatlog .ask').first().innerText(),idea)
  const edit=async prompt=>{
    await page.fill('#say',prompt)
    await page.locator(pick('send')).click()
    await page.locator(pick('confirmAssistant')).click()
  }
  await edit('把数量改成 8 只萤火虫。')
  const sessions=page.locator('.pcSessions button')
  assert.equal(await sessions.count(),2)
  await sessions.last().click()
  await mode.selectOption('studio')
  await mode.selectOption('ai')
  assert.equal(await sessions.last().getAttribute('aria-current'),'true')
  assert.equal(await page.evaluate(()=>newest(project()).target),8)
  await edit('把数量改成 6 只萤火虫。')
  assert.equal(await sessions.count(),3)
  assert.equal(await sessions.first().getAttribute('aria-current'),'true')
  assert.equal(await page.evaluate(()=>newest(project()).target),6)
  assert.deepEqual(errors,[])
})

test('native play opens the selected desktop revision and retains the embedded fallback',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true})
  page.setDefaultTimeout(8000)
  await page.addInitScript(()=>{
    window.launched=[]
    window.__TAURI__={core:{async invoke(command,args){
      if(command==='play_game'){
        window.stateOnLaunch=document.querySelector('#board').dataset.state
        window.launched.push(args)
        return true
      }
      throw new Error('unexpected operation')
    }}}
  })
  await openEditor(page)
  await page.click(pick('catalog'),{timeout:15000})
  await page.click('[data-a=play][data-id=wood]')
  const start=page.locator(pick('nativePlay'))
  assert.equal(await start.count(),1)
  await page.click('#playWindow [data-a=run]')
  await page.waitForSelector('#board[data-state=run]')
  for(const width of [1024,800,640,512,481,480,360,320]){
    await page.setViewportSize({width,height:720})
    const controls=await page.locator('#board .gameControls').boundingBox()
    const hud=await page.locator('#board .hud').boundingBox()
    const remix=await page.locator('#board .remixEntry').boundingBox()
    assert.ok(controls.x>=0&&controls.x+controls.width<=remix.x,'controls fit at '+width)
    assert.ok(controls.x>=hud.x+hud.width||controls.y+controls.height<=hud.y,'HUD visible at '+width)
  }
  assert.equal(await page.getAttribute('#board','data-state'),'run')
  await start.click()
  await page.waitForFunction(()=>window.launched.length===1)
  assert.equal(await page.evaluate(()=>window.stateOnLaunch),'pause')
  assert.deepEqual(await page.evaluate(()=>window.launched[0]),
    await page.evaluate(()=>{const {cfg,title}=lookup(chosen);return {cfg,title}}))
  assert.ok(await page.locator(pick('pause')).count())
  await page.setViewportSize({width:1280,height:720})
  await openEditor(page)
  await page.click(pick('catalog'),{timeout:15000})
  await page.click('[data-a=play][data-id=duo]')
  assert.equal(await start.count(),0)
  assert.ok(await page.locator(pick('pause')).count())
})
