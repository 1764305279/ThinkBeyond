'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const {readFileSync,mkdirSync} = require('node:fs')
const launchBrowser = require('./browser.cjs')

const url = pathToFileURL(resolve('outputs/ThinkBeyond.html')).href
const frozenPlayClocks=new WeakSet()
async function hitFirstTapTarget(page) {
  const box=await page.locator('#surface').boundingBox()
  await page.mouse.click(box.x+290*box.width/960,box.y+280*box.height/540)
  if(frozenPlayClocks.has(page))await page.clock.runFor(40)
  await page.waitForFunction(()=>document.querySelector('#score').textContent.startsWith('1 '))
  assert.match(await page.innerText('#score'),/^1 /)
}
const shot = async (page,name)=>{
  mkdirSync('work/shots',{recursive:true})
  await page.screenshot({path:'work/shots/'+name+'.png'})
}
async function player(t, options={}, file=url, browser=null) {
  if (!browser) {
    browser = await launchBrowser()
    t.after(() => browser.close())
  }
  const p = await browser.newPage({locale:'zh-CN', ...options})
  const faults=[]
  p.on('pageerror', e=>faults.push(e.message))
  t.after(()=>assert.deepEqual(faults,[]))
  // Browser input and rendering can stall on shared Windows runners. Game time
  // in timing-sensitive tests is advanced separately from this action budget.
  p.setDefaultTimeout(15000)
  await launchBrowser.gotoOffline(p,file,{timeout:30000})
  return p
}

// These tests drive clicks, not elapsed time. Keep slow host frames from
// triggering the engine's background-pause guard between pointer events.
async function freezePlayClock(p){
  const time=new Date('2026-01-01T00:00:00Z')
  await p.clock.install({time})
  await p.clock.pauseAt(new Date(time.getTime()+60000))
  frozenPlayClocks.add(p)
}

test('studio undo and redo append revisions, preserve published snapshots and require a fresh playtest',async t=>{
  const p=await player(t,{reducedMotion:'reduce'})
  await freezePlayClock(p)
  const press=action=>p.click('[data-a='+action+']')
  const targets=()=>p.evaluate(()=>project().versions.map(v=>v.cfg.target))
  await p.click('[data-a=home]')
  await p.fill('#idea','森林寻宝，30 秒内点击 12 只萤火虫')
  await press('create')
  assert.ok(await p.isDisabled('[data-a=undo]'))
  await p.fill('#say','目标改为 8 只')
  await press('send')
  await press('confirmAssistant')
  await press('testPlay')
  await p.waitForSelector('#board[data-state=run]')
  await hitFirstTapTarget(p)
  await press('stop')
  await press('publish')
  await p.check('#publishForm [name=confirm]')
  await p.click('#publishForm [type=submit]')
  await press('cancel')
  const before=await p.evaluate(()=>({versions:project().versions,release:current(project())}))
  await p.fill('#say','还没有发送')
  await press('undo')
  assert.deepEqual(await targets(),[12,8,12])
  assert.ok(await p.isDisabled('[data-a=undo]'))
  assert.equal(await p.inputValue('#say'),'还没有发送')
  await p.keyboard.press('Control+Shift+z')
  assert.deepEqual(await targets(),[8,12,8,12])
  assert.equal(await p.innerText('#testCheck'),'当前版本待试玩')
  await press('publish')
  assert.ok(await p.isVisible('[data-a=tryRevision]'))
  await press('cancel')
  await press('history')
  assert.equal(await p.locator('.ver').count(),4)
  await p.click('[data-a=restore][data-id="3"]')
  assert.deepEqual(await targets(),[12,8,12,8,12])
  assert.deepEqual(await p.evaluate(()=>({versions:project().versions.slice(-2),release:current(project())})),before)
  await p.reload()
  await press('rank')
  await p.locator('[data-a=open]').first().click()
  assert.deepEqual(await targets(),[12,8,12,8,12])
  assert.ok(await p.isDisabled('[data-a=undo]'))
  assert.ok(await p.isDisabled('[data-a=redo]'))
  assert.deepEqual(await p.evaluate(()=>current(project())),before.release)
})

test('studio history is per project, protects unapplied edits and restores design as well as rules',async t=>{
  const p=await player(t)
  const press=action=>p.locator('[data-a='+action+']').first().click()
  const state=()=>p.evaluate(()=>[newest(project()).time,project().versions[0].ui.skin,project().versions.length])
  await p.click('[data-a=home]')
  await p.fill('#idea','森林寻宝，30 秒内点击 12 只萤火虫')
  await press('create')
  const first=await p.evaluate(()=>project().id)
  await p.fill('#say','限时 45 秒')
  await press('send')
  await press('confirmAssistant')
  await press('design')
  await p.click('#design [name=skin][value=pixel] + span')
  await p.click('#design [type=submit]')
  assert.deepEqual(await state(),[45,'pixel',3])
  await press('undo')
  assert.deepEqual(await state(),[45,'glass',4])
  await p.keyboard.press('Control+z')
  assert.deepEqual(await state(),[30,'glass',5])
  await press('home')
  await p.fill('#idea','钥匙密室')
  await press('create')
  assert.ok(await p.isDisabled('[data-a=undo]'))
  assert.ok(await p.isDisabled('[data-a=redo]'))
  await press('mine')
  await p.click('[data-a=open][data-id="'+first+'"]')
  await press('params')
  await p.fill('#params [name=time]','50')
  await press('redo')
  assert.equal(await p.inputValue('#params [name=time]'),'50')
  assert.deepEqual(await state(),[30,'glass',5])
  await press('discardParams')
  await press('redo')
  assert.deepEqual(await state(),[45,'glass',6])
  await p.keyboard.press('Control+y')
  assert.deepEqual(await state(),[45,'pixel',7])
  await press('undo')
  await p.fill('#params [name=time]','60')
  await p.click('#params [type=submit]')
  assert.deepEqual(await state(),[60,'glass',9])
  assert.ok(await p.isDisabled('[data-a=redo]'))
})


const click=(p,action)=>p.locator('[data-a='+action+']').first().click()
const run=async p=>{
  await click(p,'run')
  await p.waitForSelector('#board[data-state=run]')
}
async function publish(p,allow,name){
  await click(p,'publish')
  await p.setChecked('#publishForm [name=allow]',allow)
  await p.check('#publishForm [name=confirm]')
  await p.click('#publishForm [type=submit]')
  const [dl]=await Promise.all([p.waitForEvent('download'),click(p,'export')])
  const file=resolve('work/shots',name+'.html')
  await dl.saveAs(file)
  const snapshot=JSON.parse(readFileSync(file,'utf8').match(/<script[^>]*id="gift"[^>]*>(.*?)<\/script>/s)[1])
  assert.equal('versions' in snapshot,false)
  assert.equal('q' in snapshot,false)
  return pathToFileURL(file).href
}

async function digChannel(p,points){
  const box=await p.locator('#surface').boundingBox()
  const [start,...path]=points.map(([x,y])=>({x:box.x+x*box.width/960,y:box.y+y*box.height/540}))
  if(await p.evaluate(()=>navigator.maxTouchPoints>0)){
    // Playwright's touchscreen.tap cannot exercise pointer capture across a drag.
    const client=await p.context().newCDPSession(p)
    const touch=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints})
    try{
      await touch('touchStart',[start])
      for(const point of path)await touch('touchMove',[point])
      await touch('touchEnd',[])
    }finally{await client.detach()}
  }else{
    await p.mouse.move(start.x,start.y)
    await p.mouse.down()
    for(const point of path)await p.mouse.move(point.x,point.y)
    await p.mouse.up()
  }
}

const firstChannel=[[264,100],[660,420]]
const secondChannel=[[720,108],[642,296],[276,360],[276,420]]

test('water puzzle plays from the home card, pauses, retries the current level and clears both springs',async t=>{
  const p=await player(t,{reducedMotion:'reduce'})
  if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
  await p.click('[data-a=play][data-id=spring]')
  await p.click('[data-a=previewFull]')
  await p.waitForSelector('#playWindow [data-a=run]')
  await p.clock.install({time:new Date('2026-01-01T00:00:00Z')})
  await p.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  await run(p)
  await digChannel(p,firstChannel)
  await click(p,'pause')
  await p.clock.runFor(5000)
  assert.equal(await p.innerText('#time'),'60s')
  assert.equal(await p.innerText('#score'),'0 / 30')
  await run(p)
  await p.clock.runFor(5000)
  assert.match(await p.innerText('.result'),/第 1 关完成/)
  await run(p)
  await digChannel(p,secondChannel)
  await p.clock.runFor(3100)
  assert.ok(parseInt(await p.innerText('#score'),10)>0)
  await click(p,'retry')
  assert.equal(await p.innerText('#level'),'第 2 关')
  assert.equal(await p.innerText('#time'),'60s')
  await p.clock.runFor(7000)
  assert.equal(await p.innerText('#score'),'0 / 30')
  await digChannel(p,secondChannel)
  await p.clock.runFor(7000)
  assert.match(await p.innerText('.result'),/第 2 关完成/)
  await run(p)
  for(const x of [192,768]){
    await digChannel(p,[[x,84],[x,308],[480,360],[480,426]])
    await p.clock.runFor(5000)
  }
  assert.match(await p.innerText('.result'),/小水獭泡上温泉/)
  assert.equal(await p.innerText('#score'),'30 / 30')
  await run(p)
  assert.equal(await p.innerText('#level'),'第 1 关')
  assert.equal(await p.innerText('#score'),'0 / 30')
})

test('AI creation offers playable genre and theme combinations and preserves unfinished home input',async t=>{
  const p=await player(t,{},pathToFileURL(resolve('desktop/src-tauri/dist/index.html')).href)
  await p.click('.workspaceSwitch [data-a=home]')
  await p.fill('#idea','收集 8 颗星星')
  await p.click('[data-a=aiCreate]')
  const {genres,styles,cases}=await p.evaluate(async()=>{
    const choices=name=>Array.from(document.querySelectorAll('#creation input[name='+name+']'),input=>input.value)
    const genres=choices('genre'),styles=choices('theme'),cases=[]
    for(const theme of styles){
      const image=new Image()
      image.src=art[theme]
      await image.decode()
      for(const genre of genres){
        const cfg=creationPreset(genre,theme)
        const error=weft.validate(cfg)
        if(error)throw new Error(genre+'/'+theme+' '+error)
        const game=weft.newGame(cfg,1)
        try {
          const item=isScene(cfg)?sceneTask(cfg)[0].kind:cfg.item
          cases.push({genre,theme,actual:cfg.theme,mode:cfg.mode,item,outcome:game.snapshot().outcome})
        } finally {game.free()}
      }
    }
    return {genres,styles,cases}
  })
  const expected={
    shooting:['tap','bullseye'],puzzle:['scene','key'],adventure:['scene','beacon'],
    flight:['collect','star'],treasure:['tap','gem'],survival:['avoid'],
    delivery:['collect','mail'],mining:['collect','gem'],casual:['tap','light']
  }
  assert.deepEqual(genres.sort(),Object.keys(expected).sort())
  assert.deepEqual(styles.sort(),['aurora','egypt','gothic','hellas','ink','modern','neon','orbit','palace','sea','sky','wood'])
  for(const {genre,theme,actual,mode,item,outcome} of cases){
    const [expectedMode,expectedItem]=expected[genre]
    assert.deepEqual([actual,mode,outcome],[theme,expectedMode,'running'],genre+'/'+theme)
    if(expectedItem)assert.equal(item,expectedItem,genre+'/'+theme)
  }
  await p.fill('#creation #idea','限时 60 秒')
  await p.click('[data-a=home]')
  assert.equal(await p.inputValue('#idea'),'收集 8 颗星星')
  assert.equal(await p.locator('#mode').count(),0)
  assert.equal(await p.evaluate(()=>db.projects.length),0)
  // Older releases may have neither the original theme name nor the new one in the title.
  await p.evaluate(()=>db.releases.push({...lookup('neon'),id:'legacy',pid:'legacy',title:'夜行者',intro:'躲开尖刺'}))
  if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
  await p.click('nav [data-a=discover]')
  for(const theme of ['霓虹','赛博朋克']){
    await p.fill('#search',theme)
    assert.equal(await p.locator('#results').getByText('夜行者',{exact:true}).count(),1)
  }
})

test('AI creation plays a shooting draft and applies scene choices only after valid input',async t=>{
  const p=await player(t,{reducedMotion:'reduce',viewport:{width:844,height:390}},pathToFileURL(resolve('desktop/src-tauri/dist/index.html')).href)
  const submit=()=>p.click('#creation [type=submit]')
  const select=(name,value)=>p.click('#creation label:has(input[name='+name+'][value='+value+'])')
  const cursor=()=>p.locator('#surface').evaluate(canvas=>getComputedStyle(canvas).cursor)
  await p.click('[data-a=aiCreate]')
  await p.fill('#creation #idea','目标改为 1 个')
  await submit()
  const shooting=await p.evaluate(()=>newest(project()))
  assert.deepEqual([shooting.mode,shooting.item,shooting.theme,shooting.target],['tap','bullseye','hellas',1])
  assert.notEqual(await cursor(),'crosshair')
  await p.click('[data-a=run]')
  await p.waitForSelector('#board[data-state=run]')
  assert.equal(await cursor(),'crosshair')
  await hitFirstTapTarget(p)
  assert.match(await p.innerText('.result'),/已击中 1 \/ 1/)
  assert.notEqual(await cursor(),'crosshair')
  await p.click('[data-a=exitGame]')
  await p.click('[data-a=home]')
  await p.click('[data-a=aiCreate]')
  await select('genre','survival')
  await p.fill('#creation #idea','目标改为 5 个')
  await submit()
  assert.match(await p.innerText('#creation #err'),/生存玩法/)
  await p.fill('#creation #idea','改成飞行收集')
  await submit()
  assert.match(await p.innerText('#creation #err'),/冲突/)
  await select('genre','puzzle')
  await select('theme','palace')
  await p.fill('#creation #idea','换成森林')
  await submit()
  assert.match(await p.innerText('#creation #err'),/冲突/)
  await p.fill('#creation #idea','限时 0 秒')
  await submit()
  assert.ok((await p.innerText('#creation #err')).trim())
  assert.deepEqual(await p.evaluate(()=>db.projects.map(newest)),[shooting])
  await p.fill('#creation #idea','限时 60 秒')
  await submit()
  assert.deepEqual(await p.evaluate(()=>newest(project())),await p.evaluate(()=>scenePreset('room',3,60,'palace')))
})

test('touch creators can use an adventure preset without a supplement',async t=>{
  const p=await player(t,{hasTouch:true,viewport:{width:390,height:844}},pathToFileURL(resolve('desktop/src-tauri/dist/index.html')).href)
  await p.tap('[data-a=aiCreate]')
  await p.tap('#creation [value=adventure]')
  await p.tap('#creation [value=aurora]')
  assert.match(await p.innerText('.creationPreview'),/极光雪境.*点灯塔求救/)
  await p.tap('#creation [type=submit]')
  assert.deepEqual(await p.evaluate(()=>newest(project())),await p.evaluate(()=>scenePreset('island',2,30,'aurora')))
})

test('seeded water terrain survives publishing and rerolls only on an explicit offline remix',async t=>{
  const author=await player(t,{reducedMotion:'reduce'})
  const browser=author.context().browser()
  await author.click('nav [data-a=home]')
  await author.fill('#idea','挖土引水，随机地形，种子 42')
  await click(author,'create')
  const cfg=await author.evaluate(()=>newest(project()))
  assert.equal(cfg.terrainSeed,42)
  const initial=await author.evaluate(()=>{
    const g=weft.newGame(newest(project()),0)
    try{return g.snapshot()}finally{g.free()}
  })
  const row=initial.drops.filter(p=>p.y===66)
  const x=(row[0].x+row.at(-1).x)/2
  const route=[[initial.bath.x,420],[x,96]]
  await run(author)
  await digChannel(author,route)
  await author.waitForSelector('#board[data-state=cleared]',{timeout:8000})
  await click(author,'exitGame')
  const original=await publish(author,true,'seeded-water')
  const guest=await player(t,{hasTouch:true,viewport:{width:844,height:390},reducedMotion:'reduce'},original,browser)
  assert.deepEqual(await guest.evaluate(()=>gift.cfg),cfg)
  await run(guest)
  await digChannel(guest,route)
  await guest.waitForSelector('#board[data-state=cleared]',{timeout:8000})
  await click(guest,'exitGame')
  await click(guest,'remix')
  await guest.fill('#forkidea','随机地形')
  const preview=await guest.innerText('#forkDiff')
  const seed=Number(preview.match(/地形种子 (\d+)/g).at(-1).split(' ')[1])
  assert.notEqual(seed,42)
  await guest.click('#fork [type=submit]')
  assert.equal(await guest.evaluate(()=>newest(project()).terrainSeed),seed)
  assert.equal(await guest.evaluate(()=>gift.cfg.terrainSeed),42)
})

test('water puzzle requires digging to publish and keeps the original rules and credits after an offline touch remix',async t=>{
  const author=await player(t,{reducedMotion:'reduce'})
  const browser=author.context().browser()
  await author.click('[data-a=home]')
  await author.fill('#idea','小水獭泡温泉，每关 45 秒')
  await click(author,'create')
  await click(author,'params')
  await author.fill('#params [name=target]','24')
  await author.click('#params [type=submit]')
  await run(author)
  await digChannel(author,[[600,209],[680,209]]) // Solid rock.
  await click(author,'exitGame')
  await click(author,'publish')
  await author.waitForSelector('[data-a=tryRevision]')
  await click(author,'tryRevision')
  await digChannel(author,firstChannel)
  await click(author,'exitGame')
  const original=await publish(author,true,'water')
  const mobile={hasTouch:true,viewport:{width:844,height:390},reducedMotion:'reduce'}
  const guest=await player(t,mobile,original,browser)
  const source=await guest.evaluate(()=>gift)
  assert.equal(source.cfg.time,45)
  assert.equal(source.cfg.target,24)
  await run(guest)
  await digChannel(guest,firstChannel)
  await guest.waitForSelector('#board[data-state=cleared]',{timeout:8000})
  assert.equal(await guest.innerText('#score'),'24 / 24')
  await click(guest,'exitGame')
  await click(guest,'remix')
  await guest.fill('#forkidea','从第 2 关开始，目标改为 20 滴')
  await guest.click('#fork [type=submit]')
  await run(guest)
  await digChannel(guest,secondChannel)
  await click(guest,'exitGame')
  const child=await publish(guest,false,'water-child')
  const first=await player(t,mobile,original,browser)
  const second=await player(t,mobile,child,browser)
  assert.deepEqual(await first.evaluate(()=>gift),source)
  const copy=await second.evaluate(()=>gift)
  assert.deepEqual(copy.cfg,{...source.cfg,level:2,target:20})
  assert.deepEqual(copy.line,[{id:source.id,title:source.title,v:source.v,author:source.author}])
  assert.notEqual(copy.author,source.author)
  await run(second)
  assert.equal(await second.innerText('#level'),'第 2 关')
  await digChannel(second,secondChannel)
  await second.waitForSelector('#board[data-state=cleared]',{timeout:8000})
  assert.equal(await second.innerText('#score'),'20 / 20')
})

async function solve(p,cfg,touch=false){
  const goal=cfg.rules.find(r=>r.event==='count')
  const exit=cfg.entities.find(e=>e.id===goal.target)
  const targets=cfg.entities.filter(e=>e!==exit).slice(0,goal.value)
  const box=await p.locator('#surface').boundingBox()
  const tap=async({x,y})=>{
    await (touch?p.touchscreen.tap.bind(p.touchscreen):p.mouse.click.bind(p.mouse))(
      box.x+x*box.width/960,box.y+y*box.height/540)
    await p.clock.runFor(34)
  }
  await tap(exit)
  assert.equal(await p.innerText('#score'),'0 / '+targets.length)
  for(const [i,obj] of targets.entries()){
    await tap(obj)
    await tap(obj)
    if(i+1<targets.length){
      await tap(exit)
      assert.equal(await p.innerText('#score'),(i+1)+' / '+targets.length)
      assert.equal(await p.getAttribute('#board','data-state'),'run')
    }
  }
  assert.match(await p.innerText('#score'),/点击/)
  assert.equal(await p.getAttribute('#board','data-state'),'run')
  await tap(exit)
  assert.match(await p.innerText('.result'),/挑战成功/)
  await click(p,'exitGame')
}

test('雾港信号室 requires a separate exit tap after three distinct signals or two in the remix',async t=>{
  const desktop={reducedMotion:'reduce'}
  const author=await player(t,desktop)
  const browser=author.context().browser()
  await author.click('[data-a=ideas]')
  await author.locator('.samples').getByRole('button',{name:'雾港信号室'}).click()
  assert.match(await author.inputValue('#idea'),/集齐三枚信标后再点击出口/)
  assert.equal(await author.evaluate(()=>db.projects.length),0)
  await click(author,'create')
  const cfg=await author.evaluate(()=>newest(project()))
  assert.equal(await author.evaluate(()=>project().title),'雾港信号室')
  assert.equal(await author.evaluate(()=>desc(newest(project()))),'45 秒内收集 3 枚信标，再点击出口')
  assert.deepEqual(cfg.entities.map(e=>e.id),['signal-1','signal-2','signal-3','harbor-exit'])
  assert.deepEqual(cfg.rules.find(r=>r.event==='count'),{event:'count',value:3,target:'harbor-exit',action:'activate'})
  for(const edit of ['改成四枚信标','目标改成两枚信标，增加一个敌人']){
    await author.fill('#say',edit)
    await click(author,'send')
    assert.ok(await author.innerText('#err'))
    assert.deepEqual(await author.evaluate(()=>project().versions.map(v=>v.cfg)),[cfg])
  }
  await freezePlayClock(author)
  await run(author)
  await solve(author,cfg)
  const original=await publish(author,true,'harbor-original')
  const mobile={...desktop,hasTouch:true,isMobile:true,viewport:{width:844,height:390}}
  const guest=await player(t,mobile,original,browser)
  await freezePlayClock(guest)
  await run(guest)
  await solve(guest,cfg,true)
  await click(guest,'remix')
  await guest.fill('#forkidea','目标改成两枚信标')
  await guest.click('#fork [type=submit]')
  const edited=await guest.evaluate(()=>newest(project()))
  assert.deepEqual(edited,{...cfg,rules:cfg.rules.map(r=>r.event==='count'?{...r,value:2}:r)})
  await run(guest)
  await solve(guest,edited,true)
  const child=await publish(guest,false,'harbor-remix')
  const {id,title,v,author:creator}=await author.evaluate(()=>db.releases[0])
  for(const [file,rules,touch] of [[original,cfg,false],[child,edited,true]]){
    const p=await player(t,touch?mobile:desktop,file,browser)
    const snapshot=await p.evaluate(()=>gift)
    assert.deepEqual(snapshot.cfg,rules)
    assert.deepEqual(snapshot.line,touch?[{id,title,v,author:creator}]:[])
    assert.equal(snapshot.allow,!touch)
    assert.equal(await p.locator('[data-a=remix]').count(),touch?0:2)
    assert.ok(!(await p.content()).includes('目标改成两枚信标'))
    await freezePlayClock(p)
    await run(p)
    await solve(p,rules,touch)
  }
})

test('scene playtesting belongs to a revision, exported copies keep separate rules and credits',async t=>{
  const author=await player(t)
  const browser=author.context().browser()
  const controlled=new WeakSet()
  const run=async p=>{
    if(!controlled.has(p)){
      await freezePlayClock(p)
      controlled.add(p)
    }
    await click(p,'run')
    await p.clock.runFor(1000)
    await p.waitForSelector('#board[data-state=run]')
  }
  await author.click('[data-a=home]')
  await author.fill('#idea','集齐三把钥匙开门，限时45秒')
  await click(author,'create')
  await click(author,'publish')
  assert.equal(await author.locator('#publishForm').count(),0)
  await click(author,'tryRevision')
  await author.waitForSelector('#board[data-state=run]')
  // Starting a game, missing the target or touching the locked exit is insufficient.
  await author.locator('#surface').click({position:{x:15,y:75}})
  const board=await author.locator('#surface').boundingBox()
  await author.mouse.click(board.x+803*board.width/960,board.y+282*board.height/540)
  await click(author,'exitGame')
  assert.equal(await author.getAttribute('#board','data-state'),'new')
  await click(author,'publish')
  assert.equal(await author.locator('#publishForm').count(),0)
  await click(author,'cancel')
  await run(author)
  const initial=await author.evaluate(()=>newest(project()))
  await solve(author,initial)
  await author.fill('#say','限时 15 秒，再加一只怪物')
  await click(author,'send')
  assert.match(await author.innerText('#err'),/未应用/)
  assert.deepEqual(await author.evaluate(()=>project().versions.map(v=>v.cfg)),[initial])
  await click(author,'sceneEdit')
  await author.fill('#sceneEditor [name=x]','250')
  await author.fill('#sceneEditor [name=target]','2')
  await shot(author,'scene-editor')
  await author.click('#sceneEditor button[type=submit]')
  const revisions=await author.evaluate(()=>project().versions.map(v=>v.cfg))
  assert.deepEqual(revisions[1],initial)
  assert.equal(revisions[0].entities[0].x,250)
  await click(author,'publish')
  assert.equal(await author.locator('#publishForm').count(),0)
  await click(author,'cancel')
  await run(author)
  await shot(author,'scene-play')
  await solve(author,revisions[0])
  const original=await publish(author,true,'room')
  const mobile={hasTouch:true,viewport:{width:844,height:390}}
  const guest=await player(t,mobile,original,browser)
  await run(guest)
  await solve(guest,revisions[0],true)
  await click(guest,'remix')
  await guest.fill('#forkidea','目标改为 1 个')
  await guest.click('#fork [type=submit]')
  const edited=await guest.evaluate(()=>newest(project()))
  await run(guest)
  await solve(guest,edited,true)
  const child=await publish(guest,false,'room-child')
  const first=await player(t,mobile,original,browser)
  const second=await player(t,mobile,child,browser)
  assert.deepEqual(await first.evaluate(()=>gift.cfg),revisions[0])
  assert.equal(await second.evaluate(()=>sceneGoal(gift.cfg).value),1)
  assert.equal(await second.evaluate(()=>gift.line[0].id),await first.evaluate(()=>gift.id))
  assert.equal(await second.evaluate(()=>gift.line[0].author),await first.evaluate(()=>gift.author))
  await run(second)
  await solve(second,edited,true)
  const island=await player(t,mobile,url,browser)
  await island.click('[data-a=ideas]')
  await island.click('[data-a=sceneHint][data-id="1"]')
  await click(island,'create')
  const rescue=await island.evaluate(()=>newest(project()))
  assert.equal(rescue.entities.at(-1).visible,false)
  await run(island)
  await solve(island,rescue,true)
  await run(island)
  assert.equal(await island.innerText('#score'),'0 / 2')
  await solve(island,rescue,true)
  const rescueFile=await publish(island,true,'rescue')
  const savedIsland=await player(t,mobile,rescueFile,browser)
  assert.deepEqual(await savedIsland.evaluate(()=>gift.cfg),rescue)
  await run(savedIsland)
  await solve(savedIsland,rescue,true)
})

test('editing the room into a rescue game preserves IDs, playability and the original revision',async t=>{
  const p=await player(t,{reducedMotion:'reduce'})
  await freezePlayClock(p)
  await p.click('[data-a=home]')
  await p.fill('#idea','集齐三把钥匙开门')
  await p.click('[data-a=create]')
  const room=await p.evaluate(()=>newest(project()))
  await p.click('[data-a=sceneEdit]')
  const select=id=>p.click('[data-select="'+id+'"]')
  const choose=(name,value)=>p.selectOption('#sceneEditor [name='+name+']',value)
  await choose('theme','sea')
  await select('key-3')
  await p.click('[data-scene=remove]')
  for(const id of ['key-1','key-2']){
    await select(id)
    await choose('kind','beacon')
    await p.click('[data-asset-confirm]')
    await choose('action','light')
  }
  await select('door')
  await choose('kind','boat')
  await p.click('[data-asset-confirm]')
  await choose('visibility','hidden')
  await p.click('#sceneEditor [type=submit]')
  const [rescue,original]=await p.evaluate(()=>project().versions.map(v=>v.cfg))
  assert.deepEqual(original,room)
  assert.deepEqual(rescue.entities.map(e=>[e.id,e.kind,e.visible]),[
    ['key-1','beacon',true],['key-2','beacon',true],['door','boat',false]
  ])
  assert.match(await p.innerText('.goal'),/点亮 2 座灯塔，再点击救援船/)
  await p.click('[data-a=run]')
  await p.waitForSelector('#board[data-state=run]')
  const b=await p.locator('#surface').boundingBox()
  const tap=async({x,y})=>{
    await p.mouse.click(b.x+x*b.width/960,b.y+y*b.height/540)
    await p.clock.runFor(40)
  }
  const [first,second,exit]=rescue.entities
  await tap(exit)
  await tap(first)
  await tap(first)
  await p.waitForFunction(()=>document.querySelector('#score').textContent==='1 / 2')
  assert.equal(await p.innerText('#score'),'1 / 2')
  await tap(second)
  await p.waitForFunction(()=>document.querySelector('#score').textContent==='点击救援船')
  assert.equal(await p.innerText('#score'),'点击救援船')
  await tap(exit)
  assert.match(await p.innerText('.result'),/挑战成功/)
  await p.click('[data-a=exitGame]')
  await p.click('[data-a=history]')
  await p.click('[data-a=restore][data-id="1"]')
  assert.deepEqual(await p.evaluate(()=>newest(project())),room)
  assert.match(await p.innerText('.goal'),/收集 3 把钥匙，再点击大门/)
  await p.click('[data-a=publish]')
  await p.waitForSelector('[data-a=tryRevision]')
})

test('scene timeout, pause and restart restore the original objects and leave the draft untouched',async t=>{
  const p=await player(t,{reducedMotion:'reduce'})
  await freezePlayClock(p)
  await p.click('[data-a=home]')
  await p.fill('#idea','点亮两座灯塔后出现救援船，限时10秒')
  await p.click('[data-a=create]')
  const before=await p.evaluate(()=>project())
  const run=async()=>{
    await p.click('[data-a=run]')
    await p.clock.runFor(32)
    await p.waitForSelector('#board[data-state=run]')
  }
  await run()
  const light=async()=>{
    const b=await p.locator('#surface').boundingBox()
    await p.mouse.click(b.x+238*b.width/960,b.y+310*b.height/540)
    await p.clock.runFor(34)
    assert.equal(await p.innerText('#score'),'1 / 2')
  }
  await light()
  await p.click('[data-a=pause]')
  const time=await p.innerText('#time')
  await p.clock.runFor(11000)
  assert.equal(await p.innerText('#time'),time)
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  await run()
  await p.clock.runFor(10500)
  assert.match(await p.innerText('.result'),/时间到/)
  await run()
  assert.equal(await p.innerText('#score'),'0 / 2')
  await light()
  await p.clock.fastForward(1100)
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  assert.equal(await p.innerText('#score'),'1 / 2')
  assert.equal(await p.innerText('#time'),'10s')
  await p.click('[data-a=exitGame]')
  assert.deepEqual(await p.evaluate(()=>project()),before)
})

test('assistant previews are private, cancellable, single-use and undo as a new revision',async t=>{
  const p=await player(t,{viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const click=action=>p.locator('[data-a="'+action+'"]').first().tap()
  const state=()=>p.evaluate(()=>({project:project(),stored:localStorage.getItem(dbkey)}))
  await p.click('[data-a=home]')
  await p.fill('#idea','森林寻宝，点击12只萤火虫，限时30秒')
  await click('create')
  const before=await state()
  assert.equal(Object.keys(before.project.versions[0].cfg).length,7)
  assert.match(await p.innerText('.reply'),/已覆盖.*场景.*玩法/)
  await p.fill('#say','限时40秒，梦幻氛围，增加怪物')
  await click('send')
  assert.match(await p.innerText('#err'),/已覆盖 限时。已忽略 梦幻氛围。不支持 增加怪物/)
  assert.deepEqual(await state(),before)
  await p.fill('#say','目标改为8只萤火虫，梦幻氛围')
  await click('send')
  assert.match(await p.innerText('.assistantPreview'),/已忽略 梦幻氛围/)
  assert.match(await p.innerText('.assistantDiff'),/12 个\s*→\s*8 个/)
  assert.equal(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth),true)
  assert.deepEqual(await state(),before)
  await click('cancel')
  assert.deepEqual(await state(),before)
  await click('send')
  await p.evaluate(()=>{const b=document.querySelector('[data-a=confirmAssistant]');b.click();b.click()})
  const applied=await state()
  assert.equal(applied.project.versions.length,2)
  assert.equal(applied.project.versions[0].cfg.target,8)
  assert.deepEqual(applied.project.versions[1],before.project.versions[0])
  assert.equal(JSON.parse(applied.stored).projects[0].versions.length,2)
  await click('undoAssistant')
  const undo=await state()
  assert.equal(undo.project.versions.length,3)
  assert.deepEqual(undo.project.versions[0].cfg,before.project.versions[0].cfg)
  assert.deepEqual(undo.project.versions[0].ui,before.project.versions[0].ui)
  assert.equal(await p.locator('[data-a=undoAssistant]').count(),0)
  await p.fill('#say','限时60秒')
  await click('send')
  await p.evaluate(()=>project().versions.unshift({...project().versions[0],q:'模拟更新'}))
  await click('confirmAssistant')
  assert.match(await p.innerText('dialog [role=alert]'),/失效/)
  assert.equal((await state()).stored,undo.stored)
})

test('scene assistant uses the selected object or region and shares the local undo stack',async t=>{
  const p=await player(t)
  await p.click('[data-a=home]')
  await p.fill('#idea','集齐三把钥匙开门')
  await p.click('[data-a=create]')
  const before=await p.evaluate(()=>project())
  await p.click('[data-a=sceneEdit]')
  const cmd=name=>p.click('[data-scene="'+name+'"]')
  await p.click('[data-select="key-2"]')
  await p.fill('#scenePrompt','把这个改成宝石，移到右上角')
  await cmd('preview')
  assert.match(await p.innerText('#selectionPreview'),/对象 2.*钥匙\s*→\s*宝石/s)
  assert.equal(await p.inputValue('[name=kind]'),'key')
  assert.ok(await p.isDisabled('#sceneEditor [type=submit]'))
  await p.click('[data-select="key-1"]')
  assert.ok(await p.isHidden('#selectionPreview'))
  await p.click('[data-entity="key-2"]')
  await cmd('preview')
  await cmd('confirm')
  assert.equal(await p.inputValue('[name=kind]'),'gem')
  assert.equal(await p.inputValue('[name=x]'),'840')
  await cmd('undo')
  assert.equal(await p.inputValue('[name=kind]'),'key')
  assert.equal(await p.inputValue('[name=x]'),'398')
  await cmd('redo')
  await p.selectOption('#assistantScope','topRight')
  await p.fill('#scenePrompt','把这个区域改成星星')
  await p.press('#scenePrompt','Enter')
  assert.equal(await p.locator('#selectionPreview li').count(),2)
  await cmd('confirm')
  assert.deepEqual(await p.evaluate(()=>project()),before)
  await p.click('#sceneEditor button[type=submit]')
  const edited=await p.evaluate(()=>newest(project()))
  assert.deepEqual(edited.entities.map(e=>e.kind),['key','star','star','door'])
  assert.deepEqual(edited.rules,before.versions[0].cfg.rules)
})

test('classic mixed prompts keep the entire draft and invalid scene edits do not replace it',async t=>{
  const p=await player(t)
  await p.click('[data-a=home]')
  await p.fill('#idea','森林里点击 8 只萤火虫，限时 30 秒')
  await p.click('[data-a=create]')
  const before=await p.evaluate(()=>project())
  for(const q of ['改成深海，加入双人联机','森林里点击萤火虫，每点击一次加时 2 秒','集齐三把钥匙开门并增加怪物']){
    await p.fill('#say',q)
    await p.click('[data-a=send]')
    assert.match(await p.innerText('#err'),/未应用/,q)
    assert.deepEqual(await p.evaluate(()=>project()),before)
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem(dbkey)).projects[0]),before)
  }
})

test('scene controls and FPS stay clear of legal hit areas, including real corner taps',async t=>{
  const p=await player(t,{viewport:{width:568,height:320},hasTouch:true,reducedMotion:'reduce'})
  // Viewport changes may stall a busy host long enough to trigger auto-pause.
  // This test exercises hit geometry. Long frames are covered by the clock tests.
  await freezePlayClock(p)
  const corners=[[60,470],[60,100],[900,100],[900,470]]
  await p.evaluate(points=>{
    playerSettings.showFps=true
    const {cfg}=decode('集齐三把钥匙开门')
    cfg.entities.forEach((e,i)=>{[e.x,e.y]=points[i]})
    makeProject('四角触控',cfg)
  },corners)
  await p.click('[data-a=run]')
  await p.clock.runFor(32)
  await p.waitForSelector('#board[data-state=run]')
  const blocked=[]
  for(const [width,height] of [[320,180],[320,568],[667,375],[844,390],[1280,720],[568,320]]){
    await p.setViewportSize({width,height})
    const failures=await p.evaluate(()=>{
      const misses=[]
      for(const dock of ['tl','tr','bl','br']){
        game.setDesign({...designDefaults,dock})
        const surface=$('#surface'),b=surface.getBoundingClientRect()
        if(!b.width||Math.abs(b.width/b.height-16/9)>.005)misses.push([dock,'aspect ratio'])
        const upper=b.y+56*b.height/540,lower=b.y+514*b.height/540
        for(const selector of ['.gameControls','.hud','#fps']){
          const r=$(selector).getBoundingClientRect()
          if(r.bottom>upper+.1&&r.top<lower-.1)misses.push([dock,selector])
        }
      }
      return misses
    })
    if(failures.length)blocked.push({width,failures})
  }
  assert.deepEqual(blocked,[])
  for(const [i,dock] of ['bl','tl','tr','br'].entries()){
    await p.evaluate(dock=>game.setDesign({...designDefaults,dock}),dock)
    const b=await p.locator('#surface').boundingBox()
    const [x,y]=corners[i]
    await p.touchscreen.tap(b.x+x*b.width/960,b.y+y*b.height/540)
    await p.clock.runFor(34)
    if(i<3)assert.equal(await p.innerText('#score'),i<2?(i+1)+' / 3':'点击大门')
  }
  assert.match(await p.innerText('.result'),/挑战成功/)
})

test('opening a game fills the app, loads without starting the timer and returns to details', async t=>{
  const p=await player(t)
  if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
  await p.click('[data-a=play][data-id=wood]')
  await p.click('[data-a=previewFull]')
  assert.equal(await p.locator('#playWindow[open]').count(),1)
  assert.equal(await p.locator('.gameLoading').isVisible(),true)
  await shot(p,'loading')
  await p.waitForSelector('#playWindow [data-a=run]')
  await shot(p,'intro')
  assert.equal(await p.evaluate(()=>document.fullscreenElement),null)
  assert.deepEqual(await p.locator('#playWindow').boundingBox(),{x:0,y:0,...p.viewportSize()})
  assert.equal(await p.evaluate(()=>stat(lookup('wood'),'plays')),8149)
  await p.click('[data-a=exitGame]')
  await p.click('.detailCommunity [data-a=remix]')
  assert.equal(await p.locator('#fork').isVisible(),true)
})

test('cards offer one-step access to the right version without starting a game',async t=>{
  const p=await player(t,{hasTouch:true,viewport:{width:320,height:568}})
  for(const page of ['.featured','#results']){
    if(page==='#results')await p.tap('[data-a=discover]')
    const cards=p.locator(page)
    const expected=await cards.locator('.gameCard [data-a=play]:not([data-id=sea])').evaluateAll(nodes=>nodes.map(el=>el.dataset.id).sort())
    assert.ok(['sky','neon','wood'].every(id=>expected.includes(id)))
    assert.deepEqual(await cards.locator('[data-a=remix]').evaluateAll(nodes=>nodes.map(el=>el.dataset.id).sort()),expected)
    assert.equal(await cards.locator('[data-a=remix][data-id=sea]').count(),0)
    await cards.locator('[data-a=remix][data-id=wood]').tap()
    assert.equal(await p.getAttribute('#fork','data-id'),'wood')
    assert.equal(await p.locator('#board').count(),0)
    await p.tap('#dialog [data-a=cancel]')
  }
  assert.deepEqual(await p.evaluate(()=>[db.projects.length,db.stats]),[0,{}])
  await p.evaluate(()=>{lookup('neon').ui={display:'inline'}})
  await p.tap('[data-a=play][data-id=neon]')
  const inline=p.locator('.detailCommunity [data-a=remix]')
  await inline.tap()
  assert.equal(await p.getAttribute('#fork','data-id'),'neon')
  await p.tap('#dialog [data-a=cancel]')
  await p.tap('[data-a=previewFull]')
  await p.tap('#playWindow [data-a=remix]')
  assert.equal(await p.getAttribute('#fork','data-id'),'neon')
  await p.tap('#dialog [data-a=cancel]')
  await p.tap('[data-a=exitGame]')
  assert.equal(await inline.count(),1)
  await p.tap('[data-a=back]')
  await p.tap('[data-a=play][data-id=sea]')
  await p.tap('[data-a=previewFull]')
  assert.equal(await p.locator('#playWindow .remixEntry').innerText(),'仅游玩')
  assert.equal(await p.locator('[data-a=remix]').count(),0)
  await p.tap('[data-a=exitGame]')
  assert.match(await p.innerText('.detailCommunity'),/仅游玩/)
})

test('remixing from full screen pauses play, preserves progress on cancel and retains attribution',async t=>{
  const p=await player(t,{reducedMotion:'reduce',hasTouch:true,viewport:{width:390,height:844}})
  await freezePlayClock(p)
  await p.tap('[data-a=play][data-id=wood]')
  await p.click('[data-a=previewFull]')
  await p.waitForSelector('.intro')
  const shortcut=p.locator('#playWindow [data-a=remix]')
  assert.equal(await shortcut.count(),1)
  const atStart=await shortcut.boundingBox()
  await p.tap('[data-a=run]')
  const canvas=await p.locator('#surface').boundingBox()
  await p.touchscreen.tap(canvas.x+canvas.width*290/960,canvas.y+canvas.height*280/540)
  await p.clock.runFor(40)
  assert.equal(await p.innerText('#score'),'1 / 12')
  await shortcut.tap()
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  assert.equal(await p.getAttribute('#fork','data-id'),'wood')
  const time=await p.innerText('#time')
  await p.clock.runFor(2000)
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#dialog').isVisible(),false)
  assert.deepEqual(await shortcut.boundingBox(),atStart)
  assert.equal(await p.innerText('#time'),time)
  assert.equal(await p.innerText('#score'),'1 / 12')
  assert.equal(await p.evaluate(()=>db.projects.length),0)
  await p.tap('[data-a=run]')
  assert.equal(await p.innerText('#score'),'1 / 12')
  await shortcut.tap()
  await p.fill('#forkidea','目标改成8只萤火虫')
  await p.tap('#fork [type=submit]')
  await p.waitForSelector('.studio')
  assert.equal(await p.locator('dialog[open],.remixEntry').count(),0)
  assert.deepEqual(await p.evaluate(()=>[newest(project()).target,lookup('wood').cfg.target,project().line,db.stats.wood]),
    [8,12,[{id:'wood',title:'萤火森语',v:1,author:'青栗'}],{plays:1,forks:1}])
})

test('device settings affect sound, pixels and draw rate without changing simulation or hit testing',async t=>{
  const p=await player(t,{reducedMotion:'reduce',viewport:{width:844,height:390},hasTouch:true})
  // Keep the first target in place while changing preferences and resuming the game.
  await p.clock.install({time:new Date('2026-01-01T00:00:00Z')})
  await p.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  await p.evaluate(()=>{
    window.effects=0
    const make=AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator=function(){effects++;return make.call(this)}
  })
  if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
  await p.click('[data-a=play][data-id=wood]')
  await p.click('[data-a=previewFull]')
  await p.waitForSelector('[data-state=new] .intro')
  await p.click('[data-a=run]')
  await p.waitForFunction(()=>window.effects>0)
  await p.click('[data-a=settings]')
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  const time=await p.innerText('#time')
  await p.clock.runFor(2000)
  assert.equal(await p.innerText('#time'),time)
  await p.focus('[name=volume]')
  await p.keyboard.press('End')
  assert.equal(await p.innerText('#playPrefs output'),'100%')
  await p.check('[name=muted]')
  await p.selectOption('[name=resolution]','1920')
  await p.selectOption('[name=fps]','30')
  await p.check('[name=showFps]')
  const prefs=await p.evaluate(()=>JSON.parse(localStorage.getItem(playerKey)))
  assert.deepEqual(prefs,{volume:100,muted:true,resolution:1920,fps:30,showFps:true})
  assert.deepEqual(await p.locator('#surface').evaluate(c=>[c.width,c.height]),[1920,1080])
  await p.keyboard.press('Escape')
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  const effects=await p.evaluate(()=>window.effects)
  await p.click('[data-a=run]')
  const r=await p.locator('#surface').boundingBox()
  assert.ok(Math.abs(r.width/r.height-16/9)<.001)
  await p.touchscreen.tap(r.x+r.width*290/960,r.y+r.height*280/540)
  await p.clock.runFor(50)
  assert.equal(await p.innerText('#score'),'1 / 12')
  assert.equal(await p.evaluate(()=>window.effects),effects)
  await p.clock.runFor(2100)
  const fps=parseInt(await p.innerText('#fps'),10)
  assert.ok(fps>=27&&fps<=32,'measured rate '+fps)
  assert.ok(parseInt(await p.innerText('#time'),10)<=28)
  await p.keyboard.press('Escape')
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#playWindow').isVisible(),false)
  await p.reload()
  assert.deepEqual(await p.evaluate(()=>playerSettings),prefs)
  if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
  await p.click('[data-a=play][data-id=wood]')
  await p.click('[data-a=previewFull]')
  await p.click('[data-a=settings]')
  await p.click('[data-a=resetPrefs]')
  assert.ok(await p.evaluate(()=>JSON.stringify(playerSettings)===JSON.stringify(playerDefaults)))
  await p.click('#playPrefs [data-a=cancel]')
  assert.equal(await p.locator('#dialog').isVisible(),false)
})

test('design-only versions survive publish, offline export and remix independently of player preferences',async t=>{
  const p=await player(t)
  const click=action=>p.locator('[data-a='+action+']').first().click()
  const select=(k,v)=>p.locator('#design input[name='+k+'][value='+v+']+span').click()
  await p.click('[data-a=home]')
  await p.fill('#idea','在森林中点击12只萤火虫，限时30秒')
  await click('create')
  await click('design')
  const ui={skin:'pixel',tone:'gold',dock:'bl',align:'right',loader:'dots',display:'fill'}
  for(const [k,v] of Object.entries(ui))await select(k,v)
  await shot(p,'design')
  await click('previewIntro')
  await p.waitForSelector('.gameLoading')
  await click('exitGame')
  await p.waitForTimeout(900)
  assert.equal(await p.getAttribute('#board','data-state'),'new')
  assert.equal(await p.evaluate(()=>project().versions.length),1)
  await p.click('#design [type=submit]')
  assert.deepEqual(await p.evaluate(()=>project().versions[0].ui),ui)
  await click('history')
  await click('restore')
  assert.ok(await p.evaluate(()=>project().versions[0].ui.skin==='glass'))
  await click('history')
  await click('restore')
  assert.deepEqual(await p.evaluate(()=>project().versions[0].ui),ui)
  await p.fill('#say','目标改为8只萤火虫')
  await click('send')
  await click('confirmAssistant')
  assert.deepEqual(await p.evaluate(()=>project().versions[0].ui),ui)
  await click('settings')
  await p.selectOption('[name=fps]','120')
  await p.check('[name=muted]')
  await shot(p,'settings')
  await p.click('#playPrefs [data-a=cancel]')
  await click('run')
  await p.waitForSelector('#board[data-state=run]')
  await hitFirstTapTarget(p)
  await click('pause')
  await click('exitGame')
  await click('publish')
  await p.check('[name=allow]')
  await p.check('[name=confirm]')
  await p.click('#publishForm [type=submit]')
  const [download]=await Promise.all([p.waitForEvent('download'),click('export')])
  const file=resolve('work/shots/design-gift.html')
  await download.saveAs(file)
  const html=readFileSync(file,'utf8')
  const snap=JSON.parse(html.match(/<script type="application\/json" id="gift">([^<]+)<\/script>/)[1])
  assert.deepEqual(snap.ui,ui)
  assert.equal(snap.cfg.target,8)
  assert.ok(!html.includes('目标改为8只萤火虫'))
  assert.doesNotMatch(JSON.stringify(snap),/volume|muted|fps|resolution|showFps/)
  await p.goto(pathToFileURL(file).href)
  await p.waitForSelector('#playWindow [data-a=run]')
  const controls=await p.locator('.gameControls').boundingBox()
  assert.ok(controls.x<60&&controls.y>600)
  assert.equal(await p.getAttribute('#board','data-tone'),'gold')
  await p.click('#playWindow [data-a=remix]')
  await p.click('#fork button[type=submit]')
  assert.deepEqual(await p.evaluate(()=>project().versions[0].ui),ui)
  await click('design')
  await click('resetDesign')
  await select('display','inline')
  await select('loader','off')
  await p.click('#design [type=submit]')
  await click('run')
  await p.waitForSelector('.gameSlot [data-state=run]')
  assert.equal(await p.locator('#playWindow').isVisible(),false)
  await click('pause')
  assert.equal(await p.evaluate(()=>project().versions[0].ui.skin),'glass')
  assert.deepEqual(await p.evaluate(()=>gift.ui),ui)
  assert.equal(await p.evaluate(()=>project().line[0].author),snap.author)
})

const examples=[
  {
    file:'stars',title:'星航采集',prompt:'在天空收集 10 颗星星，限时 45 秒',
    cfg:{theme:'sky',mode:'collect',time:45,target:10,lives:3,speed:2,item:'star'},
    edited:'在天空收集 6 颗星星，限时 45 秒',edit:'目标改成6颗星星',patch:{target:6}
  },
  {
    file:'survival',title:'深海穿流',prompt:'深海躲避挑战，30 秒，3 条命',
    cfg:{theme:'sea',mode:'avoid',time:30,target:10,lives:3,speed:2,item:'star'},
    edited:'深海躲避挑战，20 秒，3 条命',edit:'时长改为20秒',patch:{time:20}
  },
  {
    file:'fireflies',title:'林间微光',prompt:'森林里点击 12 只萤火虫，限时 30 秒',
    cfg:{theme:'wood',mode:'tap',time:30,target:12,lives:3,speed:2,item:'light'},
    edited:'森林里点击 8 只萤火虫，限时 30 秒',edit:'目标改为8只萤火虫',patch:{target:8}
  },
  {
    file:'reef',title:'珊瑚湾',prompt:'珊瑚湾，目标吃掉 12 条鱼，限时 45 秒',
    cfg:{theme:'sea',mode:'fish',time:45,target:12,lives:3,speed:2,item:'star'},
    edited:'珊瑚湾，吃掉 8 条鱼，限时 35 秒',edit:'目标改为8条鱼，限时35秒',patch:{target:8,time:35}
  }
]

for(const {title,prompt,cfg,edited,patch} of examples)
test(title+' fills an editable prompt and creates only the edited rules',async t=>{
  const p=await player(t,{hasTouch:true,isMobile:true,viewport:{width:375,height:667}})
  await p.tap('nav [data-a=home]')
  await p.tap('[data-a=create]')
  assert.match(await p.innerText('#err'),/写下游戏想法/)
  assert.equal(await p.locator('#guided').count(),0)
  await p.tap('nav [data-a=rank]')
  await p.tap('[data-a=ideas]')
  assert.equal(await p.evaluate(()=>db.projects.length),0)
  await p.locator('.samples').getByRole('button',{name:title}).tap()
  const idea=p.locator('#idea')
  assert.equal(await idea.inputValue(),prompt)
  assert.ok(await idea.isEditable())
  assert.ok(await idea.evaluate(el=>document.activeElement===el))
  assert.equal(await p.locator('#mode').count(),0)
  assert.equal(await p.innerText('#err'),'')
  assert.equal(await p.evaluate(()=>db.projects.length),0)
  await idea.fill(edited)
  await p.tap('[data-a=create]')
  const draft=await p.evaluate(()=>project().versions[0])
  assert.equal(draft.q,edited)
  assert.deepEqual(draft.cfg,{...cfg,...patch})
})

// Aim at a visible firefly pixel on the live canvas. Only Rust decides if the tap scores.
async function hitVisibleFirefly(p,touch){
  const point=await p.locator('#surface').evaluate(canvas=>{
    const rect=canvas.getBoundingClientRect()
    const {width,height}=canvas
    const {data}=canvas.getContext('2d').getImageData(0,0,width,height)
    const light=parseInt(palettes.light[2].slice(1),16)
    for(let i=0;i<data.length;i+=4){
      if((data[i]<<16|data[i+1]<<8|data[i+2])!==light)continue
      const x=rect.left+(i/4%width+.5)*rect.width/width
      const y=rect.top+(Math.floor(i/4/width)+.5)*rect.height/height
      if(document.elementFromPoint(x,y)===canvas)return {x,y}
    }
  })
  assert.ok(point,'expected a visible firefly')
  if(touch)await p.touchscreen.tap(point.x,point.y)
  else await p.mouse.click(point.x,point.y)
}

async function playFireflies(p,target,mobile){
  await hitFirstTapTarget(p)
  await p.click('[data-a=pause]')
  await p.clock.runFor(1000)
  assert.equal(await p.innerText('#score'),'1 / '+target)
  await p.click('#board .curtain [data-a=restart]')
  assert.equal(await p.innerText('#score'),'0 / '+target)
  for(let hit=1;hit<=target;hit++){
    await p.clock.runFor(672)
    await hitVisibleFirefly(p,mobile)
    await p.clock.runFor(40)
    assert.equal(await p.innerText('#score'),hit+' / '+target)
    assert.equal(await p.getAttribute('#board','data-state'),hit===target?'over':'run')
  }
}

async function holdDirection(p,collect,mobile){
  if(!mobile){
    const key=collect?'ArrowRight':'ArrowUp'
    await p.keyboard.down(key)
    return ()=>p.keyboard.up(key)
  }
  const session=await p.context().newCDPSession(p)
  const box=await p.locator('#surface').boundingBox()
  const [x,y]=collect?[915,267]:[200,57]
  const point={id:1,x:box.x+x*box.width/960,y:box.y+y*box.height/540}
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  return async()=>{
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await session.detach()
  }
}

async function playFlight(p,cfg,mobile){
  const collect=cfg.mode==='collect'
  // Render fewer frames without skipping Rust's fixed steps or triggering the >500 ms pause guard.
  const advance=async ms=>{
    for(;ms>0;ms-=400)await p.clock.fastForward(Math.min(ms,400))
  }
  await advance(1600)
  await p.click('[data-a=pause]')
  const time=await p.innerText('#time')
  assert.equal(time,(cfg.time-1)+'s')
  await p.clock.runFor(1000)
  assert.equal(await p.innerText('#time'),time)
  // Only fix the seed in the isolated player, after all publishing and ID generation.
  await p.evaluate(seed=>{Math.random=()=>seed/2**32},collect?5:42)
  await p.click('#board .curtain [data-a=restart]')
  assert.equal(await p.innerText('#time'),cfg.time+'s')
  assert.equal(await p.innerText('#life'),'3')
  assert.equal(await p.innerText('#score'),collect?'0 / '+cfg.target:'0s')
  const release=await holdDirection(p,collect,mobile)
  if(collect){
    await advance(10000)
    assert.equal(await p.innerText('#score'),'6 / '+cfg.target)
    assert.equal(await p.getAttribute('#board','data-state'),cfg.target===6?'over':'run')
    if(cfg.target===10){
      await advance(13000)
      assert.equal(await p.innerText('#life'),'2')
      assert.equal(await p.innerText('#score'),'9 / 10')
      assert.equal(await p.getAttribute('#board','data-state'),'run')
      await advance(2000)
      assert.equal(await p.innerText('#score'),'10 / 10')
    }
  }else{
    await advance(20100)
    assert.equal(await p.innerText('#score'),'20s')
    assert.equal(await p.getAttribute('#board','data-state'),cfg.time===20?'over':'run')
    if(cfg.time===30)await advance(10000)
    assert.equal(await p.innerText('#time'),'0s')
    assert.equal(await p.innerText('#score'),cfg.time+'s')
    assert.ok(Number(await p.innerText('#life'))>0)
  }
  await release()
}

// Replay the same swim in both exports. Only the seed is fixed, all taps go to the canvas.
async function playReef(p,target,mobile){
  const {x,y,width,height}=await p.locator('#surface').boundingBox()
  const tap=mobile?p.touchscreen.tap.bind(p.touchscreen):p.mouse.click.bind(p.mouse)
  const route=[[135,133],[325,256],[185,379],[141,284],[457,213],[401,215],[440,330],[374,438],
    [267,189],[334,173],[249,128],[525,126],[403,325],[336,329]]
  for(const [i,[u,v]] of route.entries()){
    await tap(x+u*width/960,y+v*height/540)
    await p.clock.runFor(500)
    if(i===2||i===7)assert.equal(await p.innerText('#score'),(i===2?3:8)+' / '+target)
    if(i===7){
      assert.equal(await p.getAttribute('#board','data-state'),target===8?'over':'run')
      if(target===8)break
    }
  }
  assert.equal(await p.innerText('#score'),target+' / '+target)
}

for(const {file:stem,title,prompt,cfg,edit,patch} of examples)
test(title+' keeps independent rules and credit in separately reopened offline releases',async t=>{
  const author=await player(t,{reducedMotion:'reduce'})
  const browser=author.context().browser()
  const touch={hasTouch:true,viewport:{width:844,height:390},reducedMotion:'reduce'}
  const click=(p,action)=>p.locator('[data-a='+action+']').first().click()
  const frozen=new WeakSet()
  const tryGame=async (p,rules)=>{
    if(!frozen.has(p)){await freezePlayClock(p);frozen.add(p)}
    assert.deepEqual(await p.evaluate(()=>project()?newest(project()):gift.cfg),rules)
    await click(p,'run')
    await p.waitForSelector('#board[data-state=run]')
    assert.equal(await p.innerText('#score'),rules.mode==='avoid'?'0s':'0 / '+rules.target)
    assert.equal(await p.innerText('#time'),rules.time+'s')
    if(rules.mode==='tap')await hitFirstTapTarget(p)
    else{
      const release=await holdDirection(p,rules.mode==='collect',p!==author)
      await p.clock.runFor(500)
      await release()
    }
    await click(p,'pause')
    await click(p,'exitGame')
  }
  const publishFile=async (p,allow)=>{
    await click(p,'publish')
    await p.setChecked('[name=allow]',allow)
    await p.check('[name=confirm]')
    await p.click('#publishForm [type=submit]')
    const [download]=await Promise.all([p.waitForEvent('download'),click(p,'export')])
    // Browser-managed downloads have no extension. Reopen the actual HTML file.
    const file=resolve('work/shots',stem+(allow?'-original.html':'-remix.html'))
    await download.saveAs(file)
    return pathToFileURL(file).href
  }
  const remixed={...cfg,...patch}
  await author.click('[data-a=ideas]')
  await author.locator('.samples').getByRole('button',{name:title}).click()
  assert.equal(await author.inputValue('#idea'),prompt)
  await click(author,'create')
  await tryGame(author,cfg)
  const original=await publishFile(author,true)
  const source=await author.evaluate(()=>db.releases[0])
  assert.equal(source.title,title)
  const guest=await player(t,touch,original,browser)
  await tryGame(guest,cfg)
  await click(guest,'remix')
  await guest.fill('#forkidea',edit)
  await guest.click('#fork [type=submit]')
  await tryGame(guest,remixed)
  const child=await publishFile(guest,false)
  await author.reload()
  assert.deepEqual(await author.evaluate(()=>db.releases),[source])
  await browser.close()
  const credit={id:source.id,title:source.title,v:source.v,author:source.author}
  for(const [file,rules] of [[original,cfg],[child,remixed]]) {
    const mobile=file===child
    const p=await player(t,mobile?touch:{reducedMotion:'reduce'},file)
    assert.equal(await p.evaluate(()=>navigator.onLine),false)
    const snap=await p.evaluate(()=>gift)
    assert.equal(await p.evaluate(()=>db.projects.length+db.releases.length),0)
    assert.deepEqual(snap.cfg,rules)
    assert.equal(snap.allow,file===original)
    assert.deepEqual(snap.line,file===original?[]:[credit])
    if(file===child) {
      assert.notEqual(snap.id,source.id)
      assert.notEqual(snap.author,source.author)
    }else{
      assert.equal(snap.id,source.id)
      assert.equal(snap.author,source.author)
    }
    // The example itself is public. Private edits, drafts and 3D assets stay out.
    assert.ok(!(await p.content()).includes(edit))
    assert.equal('q' in snap || 'versions' in snap,false)
    assert.deepEqual(await p.evaluate(()=>JSON.parse(document.querySelector('#models').textContent)),{})
    await freezePlayClock(p)
    if(rules.mode==='fish')await p.evaluate(()=>{Math.random=()=>7/0x100000000})
    await click(p,'run')
    await p.waitForSelector('#board[data-state=run]')
    if(rules.mode==='tap')await playFireflies(p,rules.target,mobile)
    else if(rules.mode==='fish')await playReef(p,rules.target,mobile)
    else await playFlight(p,rules,mobile)
    assert.match(await p.innerText('.result'),/挑战成功/)
    await click(p,'exitGame')
    const entries=p.locator('[data-a=remix]')
    assert.equal(await entries.count(),snap.allow?2:0)
    if(snap.allow){
      for(const area of ['.boardBar','.meta']){
        assert.equal(await p.locator(area+' [data-a=remix]').getAttribute('data-id'),snap.id)
      }
    }
    await p.context().browser().close()
  }
})

test('damaged storage keeps the original bytes and still opens intact drafts',async t=>{
  const p=await player(t)
  const good=await p.evaluate(()=>{
    makeProject('旧草稿',defaults)
    delete project().versions[0].ui
    save()
    return JSON.parse(localStorage.getItem(dbkey))
  })
  const mixed={...good,projects:[{...good.projects[0],versions:[]},...good.projects],
    releases:[null],imports:{},stats:null}
  for(const raw of ['{"projects":','null',JSON.stringify(mixed)]){
    await p.evaluate(raw=>localStorage.setItem(dbkey,raw),raw)
    await p.reload()
    await p.click('[data-a=mine]')
    if(raw===JSON.stringify(mixed)){
      assert.equal(await p.locator('[data-a=open]').count(),1)
      await p.click('[data-a=open]')
      assert.equal(await p.evaluate(()=>project().versions[0].q),'旧草稿')
    }
    await p.evaluate(()=>{
      countUp(seeds[0],'plays')
      makeProject('临时作品',defaults)
    })
    assert.equal(await p.evaluate(()=>localStorage.getItem(dbkey)),raw)
    assert.match(await p.innerText('[role=alert].storageWarning'),/本机.*未覆盖/)
    assert.match(await p.innerText('.saved'),/仅本次会话/)
  }
  await p.evaluate(raw=>localStorage.setItem(dbkey,raw),JSON.stringify(good))
  await p.reload()
  await p.evaluate(()=>makeProject('恢复后',defaults))
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(dbkey)).projects.length),2)
})

test('a storage read error cannot overwrite unseen drafts and is isolated to its key',async t=>{
  const p=await player(t)
  const result=await p.evaluate(()=>{
    makeProject('保留的访客草稿',defaults)
    const raw=localStorage.getItem(dbkey)
    const read=Storage.prototype.getItem
    try{
      Storage.prototype.getItem=()=>{throw new DOMException('test','SecurityError')}
      loadDrafts()
    }finally{Storage.prototype.getItem=read}
    makeProject('临时草稿',defaults)
    const protectedGuest=volatile&&localStorage.getItem(guestKey)===raw
    dbkey=guestKey+'.account.example'
    loadDrafts()
    makeProject('模拟账号草稿',defaults)
    const saved=!volatile&&JSON.parse(localStorage.getItem(dbkey)).projects.map(p=>p.versions[0].q)
    dbkey=guestKey
    loadDrafts()
    return [protectedGuest,saved,db.projects.map(p=>p.versions[0].q)]
  })
  assert.deepEqual(result,[true,['模拟账号草稿'],['保留的访客草稿']])
})

test('play counters from two pages are combined without blocking edits',async t=>{
  const browser=await launchBrowser()
  t.after(()=>browser.close())
  const context=await browser.newContext({offline:true})
  const p=await context.newPage(),other=await context.newPage()
  await Promise.all([p.goto(url),other.goto(url)])
  await p.evaluate(()=>countUp(seeds[0],'plays'))
  // Wait for the other renderer to see the write, not just the first page to return.
  const observed=n=>JSON.parse(localStorage.getItem(dbkey))?.stats[seeds[0].id]?.plays===n
  await other.waitForFunction(observed,1)
  await other.evaluate(()=>countUp(seeds[0],'plays'))
  await p.waitForFunction(observed,2)
  await p.evaluate(()=>makeProject('计数更新后的新作',defaults))
  assert.deepEqual(await p.evaluate(()=>{
    const data=JSON.parse(localStorage.getItem(dbkey))
    return [data.stats[seeds[0].id].plays,data.projects.length,volatile]
  }),[2,1,false])
})

test('a stale page cannot overwrite a newer draft or restore a cleared library',async t=>{
  const browser=await launchBrowser()
  t.after(()=>browser.close())
  const context=await browser.newContext({offline:true})
  const p=await context.newPage()
  await p.goto(url)
  await p.evaluate(()=>makeProject('初稿',defaults))
  const other=await context.newPage()
  await other.goto(url)
  await other.evaluate(()=>makeProject('另一页的新作',defaults))
  const latest=await other.evaluate(()=>localStorage.getItem(dbkey))
  await p.waitForFunction(raw=>localStorage.getItem(dbkey)===raw,latest)
  await p.evaluate(()=>change('当前页修改',{...newest(project()),time:30}))
  assert.equal(await p.evaluate(()=>localStorage.getItem(dbkey)),latest)
  assert.match(await p.innerText('.storageWarning'),/其他页面/)
  assert.equal(await p.evaluate(()=>newest(project()).time),30)
  await p.evaluate(()=>localStorage.removeItem(dbkey))
  await other.waitForFunction(()=>localStorage.getItem(dbkey)===null)
  await other.evaluate(()=>countUp(seeds[0],'plays'))
  assert.equal(await p.evaluate(()=>localStorage.getItem(dbkey)),null)
})

test('a failed publish offers a public export and retries without phantom versions',async t=>{
  const p=await player(t)
  const before=await p.evaluate(()=>{
    makeProject('不应导出的测试对话',defaults)
    playtested.add(project().versions[0])
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(key,value){
      if(key===dbkey)throw new DOMException('test','QuotaExceededError')
      return write.call(this,key,value)
    }
    window.restoreWrite=()=>{Storage.prototype.setItem=write}
    publish()
    return localStorage.getItem(dbkey)
  })
  await p.fill('#publishForm [name=title]','纸船试航')
  await p.check('#publishForm [name=confirm]')
  const submit=p.locator('#publishForm button[type=submit]').first()
  await submit.click()
  assert.equal(await p.locator('#publishForm').count(),1)
  assert.match(await p.innerText('#publishForm #err'),/未发布/)
  assert.match(await p.innerText('.saved'),/仅本次会话/)
  assert.equal(await p.evaluate(()=>JSON.stringify(db)),before)
  assert.equal(await p.evaluate(()=>localStorage.getItem(dbkey)),before)
  await p.fill('#publishForm [name=title]','纸船出发')
  await p.check('#publishForm [name=allow]')
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#publishForm [name=exportOnly]')])
  const file=resolve('outputs/storage-export.html')
  await download.saveAs(file)
  const html=readFileSync(file,'utf8')
  assert.ok(!html.includes('不应导出的测试对话'))
  const opened=await player(t,{},pathToFileURL(file).href,p.context().browser())
  assert.deepEqual(await opened.evaluate(()=>[gift.title,gift.v,gift.allow]),['纸船出发',1,true])
  assert.equal(await p.evaluate(()=>JSON.stringify(db)),before)
  await p.evaluate(()=>window.restoreWrite())
  await submit.click()
  assert.match(await p.innerText('#dialog h2'),/已发布/)
  assert.match(await p.innerText('.saved'),/已保存到本机/)
  assert.equal(await p.locator('.storageWarning').count(),0)
  assert.equal(await p.innerText('.projectName strong'),'纸船出发')
  await p.reload()
  assert.deepEqual(await p.evaluate(()=>[db.projects[0].title,...db.releases.map(r=>r.v)]),['纸船出发',1])
})

test('older drafts, invalid preferences, failed decoding and interrupted loads remain playable',async t=>{
  const p=await player(t)
  await freezePlayClock(p)
  await p.evaluate(()=>{
    makeProject('离线测试',defaults)
    delete project().versions[0].ui
    save()
    localStorage.setItem(playerKey,JSON.stringify({resolution:-32,volume:900,muted:'false',fps:'bad',showFps:1}))
  })
  await p.reload()
  assert.deepEqual(await p.evaluate(()=>playerSettings),await p.evaluate(()=>playerDefaults))
  await p.click('[data-a=mine]')
  await p.click('[data-a=open]')
  assert.equal(await p.getAttribute('#board','data-skin'),'glass')
  await p.click('[data-a=run]')
  // Interrupt the actual loading screen before the 850 ms intro can finish.
  assert.equal(await p.getAttribute('#board','data-state'),'loading')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await p.clock.runFor(900)
  await p.waitForSelector('[data-state=new] .intro')
  await p.click('[data-a=run]')
  await p.waitForSelector('#board[data-state=run]')
  await p.click('[data-a=exitGame]')
  assert.equal(await p.getAttribute('#board','data-state'),'new')
  await p.click('[data-a=design]')
  await p.evaluate(()=>{
    const original=Image.prototype.decode
    Image.prototype.decode=function(){
      Image.prototype.decode=original
      return Promise.reject(new Error('test image'))
    }
  })
  await p.click('[data-a=previewIntro]')
  await p.clock.runFor(900)
  await p.waitForSelector('.curtain [role=alert]')
  await p.click('[data-a=run]')
  await p.clock.runFor(900)
  await p.waitForSelector('#board[data-state=run]')
  await p.click('[data-a=pause]')
  await p.click('#playWindow [data-a=restart]')
  await p.waitForSelector('#playWindow [data-state=run]')
  await p.click('[data-a=exitGame]')
  assert.equal(await p.getAttribute('#board','data-state'),'new')
  await p.click('[data-a=previewIntro]')
  await p.click('[data-a=exitGame]')
  await p.click('[data-a=mine]')
  await p.clock.runFor(950)
  assert.equal(await p.evaluate(()=>game===null&&!$('#playWindow').open),true)
})

test('small portrait and landscape windows keep the controls, title and play surface in bounds',async t=>{
  const p=await player(t,{reducedMotion:'reduce',hasTouch:true})
  await freezePlayClock(p)
  await p.evaluate(()=>{
    seeds[2].title='测试长标题'.repeat(5).slice(0,24)
    go('player','wood')
    $('[data-a=previewFull]').click()
  })
  await p.waitForSelector('[data-state=new] .intro')
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1024,700],[1440,900]]){
    await p.setViewportSize({width,height})
    const issues=await p.evaluate(()=>{
      const problems=[]
      const rect=s=>$(s).getBoundingClientRect()
      const intersects=(a,b)=>a.right>b.left&&b.right>a.left&&a.bottom>b.top&&b.bottom>a.top
      const c=rect('canvas')
      if(Math.abs(c.width/c.height-16/9)>.001||Math.min(c.left,c.top)<-1)problems.push('canvas')
      for(const dock of Object.keys(designOptions.dock)){
        for(const align of Object.keys(designOptions.align)){
          game.setDesign({dock,align})
          const controls=rect('.gameControls'),shortcut=rect('#playWindow .remixEntry')
          if(shortcut.height<44||shortcut.width<44||shortcut.right>innerWidth||shortcut.top<0||
             innerWidth-shortcut.right>27||shortcut.top>27||intersects(controls,shortcut))problems.push(['shortcut',dock])
          for(const el of ['.introText h2','.playGuide','.playPrimary','.gameMode','.introText p']){
            const r=rect(el)
            if(r.width&&(r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1||intersects(r,controls)||intersects(r,shortcut)))problems.push([el,dock,align])
          }
        }
      }
      game.settings()
      if($('#playPrefs').scrollWidth>$('#playPrefs').clientWidth+1)problems.push('preferences')
      $('#dialog').close()
      return problems
    })
    assert.deepEqual(issues,[],width+' × '+height)
  }
  await p.evaluate(()=>{playerSettings.showFps=true;game.start()})
  await p.waitForSelector('#playWindow [data-state=run] #fps')
  for(const [width,height] of [[320,568],[390,844],[481,320],[568,320],[741,375],[844,390],[1280,720]]){
    await p.setViewportSize({width,height})
    const issues=await p.evaluate(()=>{
      const problems=[]
      $('#score').textContent='49 / 50';$('#time').textContent='120s';$('#fps').textContent='144 FPS'
      for(const dock of Object.keys(designOptions.dock)){
        game.setDesign({dock})
        const items=['.remixEntry','.gameControls','.hud','#fps'].map(s=>$('#board').querySelector(s).getBoundingClientRect())
        for(const [i,a] of items.entries()){
          if(!a.width||a.left<0||a.top<0||a.right>innerWidth||a.bottom>innerHeight)problems.push([dock,i,'outside'])
          if(i>1)continue // The frame rate readout belongs to the HUD.
          for(const b of items.slice(i+1)){
            if(a.right>b.left&&b.right>a.left&&a.bottom>b.top&&b.bottom>a.top)problems.push([dock,i,'overlap'])
          }
        }
      }
      return problems
    })
    assert.deepEqual(issues,[],width+' × '+height)
  }
})

test('the embedded favicon matches the editable vector source',()=>{
  const svg=readFileSync(resolve('work/art/ThinkBeyond.svg'))
  const html=readFileSync(resolve('outputs/ThinkBeyond.html'),'utf8')
  assert.ok(html.includes('data:image/svg+xml;base64,'+svg.toString('base64')))
})
