'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const launch=require('./browser.cjs')
const url=file=>pathToFileURL(path.resolve(file)).href
const release=url('outputs/ThinkBeyond.html')
const shot=name=>path.join(__dirname,'shots','classic-'+name+'.png')
const modes=['snake','bricks','memory','mole','fish']
const homeIds=['duel','spring','badminton','jump','traps','duo','sky','neon','wood','sea',...modes.map(mode=>'classic-'+mode)].sort()
const names=['贪吃蛇','打砖块','翻牌配对','打地鼠','大鱼吃小鱼']
const errors=[]
const touchPages=new WeakSet()
const pageFor=async(browser,mobile=false,file=release)=>{
  const p=await browser.newPage({locale:'zh-CN',reducedMotion:'reduce',viewport:mobile?{width:390,height:844}:{width:1440,height:920},hasTouch:mobile,isMobile:mobile})
  if(mobile)touchPages.add(p)
  p.setDefaultTimeout(5000)
  p.on('pageerror',err=>errors.push(err.message.slice(0,80)))
  await p.context().setOffline(true)
  await p.goto(file)
  await p.waitForSelector('.board,.cards')
  return p
}
const button=(p,name,id)=>p.locator('[data-a="'+name+'"]'+(id?'[data-id="'+id+'"]':'')).first()
const score=p=>p.locator('#score').textContent()
const board=p=>p.evaluate(()=>window.lastDrawn)
async function start(p){
  const run=button(p,'run')
  if(touchPages.has(p))await run.tap()
  else await run.click()
  await p.waitForSelector('#board[data-state=run]')
}
const exitGame=p=>button(p,'exitGame').click()
async function observe(p){
  await p.clock.install({time:new Date('2026-01-01T10:00:00Z')})
  await p.clock.pauseAt(new Date('2026-01-01T10:00:03Z'))
  // Observe the same public snapshot passed to the real renderer, without altering the engine.
  await p.evaluate(()=>{
    const paint=drawArcade
    drawArcade=(ctx,state,...args)=>{
      window.lastDrawn=state
      if(state.kind==='fish')window.fishState=args.at(-1)
      paint(ctx,state,...args)
    }
  })
}
async function point(p,x,y){
  const rect=await p.locator('#surface').boundingBox()
  return [rect.x+x*rect.width/960,rect.y+y*rect.height/540]
}
async function mobileGames(browser){
  const p=await pageFor(browser,true)
  await observe(p)
  assert.deepEqual((await p.locator('.card').evaluateAll(cards=>cards.map(c=>c.dataset.id))).sort(),
    homeIds)
  await button(p,'classics').tap()
  assert.equal(await p.locator('.card').count(),modes.length)
  for(const [i,mode] of modes.entries()){
    await p.locator('#search').fill(names[i])
    assert.equal(await p.locator('.card').count(),1)
    await button(p,'play','classic-'+mode).tap()
    await p.tap('[data-a=previewFull]')
    await start(p)
    const first=await board(p)
    assert.equal(first.kind,mode)
    await p.locator('#board').screenshot({path:shot(mode+'-mobile')})
    const tap=async tile=>p.touchscreen.tap(...await point(p,tile.x,tile.y))
    if(mode==='fish'){
      assert.equal(await score(p),'0 / 12')
      assert.equal(await p.locator('#life').textContent(),'3')
      await tap(first.school.find(f=>!f.danger))
      await p.clock.runFor(520)
      assert.equal(await score(p),'1 / 12')
      assert.ok((await board(p)).size>first.size)
      const hud=await p.evaluate(()=>['.score','.health'].every(selector=>
        document.querySelector(selector).getBoundingClientRect().right
          <document.querySelector('.time').getBoundingClientRect().left))
      assert.ok(hud,'phone score and timer do not overlap')
    }else if(mode==='snake'){
      await p.clock.runFor(830)
      assert.equal(await score(p),'1 / 8')
      await tap({x:502,y:148})
      await p.clock.runFor(220)
      assert.deepEqual((await board(p)).direction,[0,-1])
    }else if(mode==='bricks'){
      await tap({x:691,y:400})
      assert.ok(Math.abs((await board(p)).paddle-691)<5)
      await p.clock.runFor(1360)
      assert.match(await score(p),/^[1-9]/)
    }else if(mode==='memory'){
      const [a,...others]=first.cards
      const b=others.find(card=>card.face===a.face)
      await p.clock.runFor(3600)
      assert.ok((await board(p)).cards.every(card=>card.face===null))
      await tap(a);await tap(b)
      assert.equal(await score(p),'1 / 6')
    }else{
      const bad=first.holes.find(h=>h.open&&h.bad)
      const good=first.holes.find(h=>h.open&&!h.bad)
      await tap(bad);await tap(bad)
      assert.equal(await p.locator('#life').textContent(),'2')
      await tap(good);await tap(good)
      assert.equal(await score(p),'1 / 16')
    }
    await button(p,'pause').tap()
    const frozen=await board(p)
    await p.clock.runFor(600)
    assert.deepEqual(await board(p),frozen)
    await start(p)
    await button(p,'pause').tap()
    await p.locator('#board [data-a=restart]').tap()
    assert.match(await score(p),/^0 /)
    await exitGame(p)
    await button(p,'back').tap()
    assert.equal(await p.locator('#search').inputValue(),names[i])
  }
  await p.context().close()
  console.log('PASS mobile catalog search, touch controls, pause, restart and scoring in all five games')
}
async function saveClassic(p,browser,mode){
  const pending=p.waitForEvent('download')
  await button(p,'export').click()
  const download=await pending
  const file=path.resolve('outputs','classics',download.suggestedFilename())
  await download.saveAs(file)
  const guest=await pageFor(browser,true,url(file))
  assert.deepEqual(await guest.evaluate(()=>[gift.cfg.mode,gift.author,gift.allow,showList().map(r=>r.id).sort()]),
    [mode,'思无界',true,['chop','bubble',...homeIds].sort()])
  await start(guest)
  assert.ok(await guest.locator('#playWindow [data-a=remix]').isVisible())
  await guest.context().close()
}

async function desktopGames(browser){
  const p=await pageFor(browser)
  await observe(p)
  await p.locator('.classics').screenshot({path:shot('gallery')})
  for(const mode of modes){
    await button(p,'play','classic-'+mode).click()
    await p.locator('.gameDetail').waitFor()
    assert.equal(await p.locator('#playWindow[open]').count(),0)
    await saveClassic(p,browser,mode)
    await p.click('[data-a=previewFull]')
    await start(p)
    await p.clock.runFor(350)
    await p.locator('#board').screenshot({path:shot(mode)})
    if(mode==='fish'){
      const player=()=>p.evaluate(()=>window.fishState.player)
      const before=await player()
      await p.keyboard.down('a');await p.clock.runFor(130);await p.keyboard.up('a')
      assert.ok((await player()).x<before.x)
      assert.equal((await board(p)).right,false)
      await p.mouse.move(...await point(p,170,265));await p.mouse.down()
      await p.mouse.move(...await point(p,440,260))
      await p.clock.runFor(400);await p.mouse.up()
      assert.ok((await player()).x>before.x)
      assert.equal((await board(p)).right,true)
      assert.equal(await score(p),'1 / 12')
      await p.keyboard.press('Space')
      const frozen=await board(p)
      await p.clock.runFor(500)
      assert.deepEqual(await board(p),frozen)
      await p.keyboard.press('Space')
      await p.clock.runFor(65)
      assert.notDeepEqual(await board(p),frozen)
    }
    if(mode==='snake'){
      await p.keyboard.press('ArrowDown')
      await p.clock.runFor(200)
      assert.deepEqual((await board(p)).direction,[0,1])
    }
    if(mode==='bricks'){
      await p.mouse.move(...await point(p,480,470));await p.mouse.down()
      await p.mouse.move(...await point(p,231,463))
      await p.clock.runFor(80)
      await p.mouse.up()
      assert.ok(Math.abs((await board(p)).paddle-231)<5)
      await p.keyboard.down('ArrowRight');await p.clock.runFor(110);await p.keyboard.up('ArrowRight')
      assert.ok((await board(p)).paddle>265)
    }
    await exitGame(p)
    await button(p,'home').click()
  }
  for(const [i,mode] of modes.entries()){
    await p.locator('#idea').fill('做一个'+names[i]+'，目标改为1')
    await button(p,'create').click()
    await button(p,'params').click()
    assert.equal(await p.locator('[name="mode"]').inputValue(),mode)
    assert.equal(await p.locator('[name="item"]').isDisabled(),mode!=='snake')
    await start(p)
    if(mode==='fish'){
      assert.equal(await p.locator('[name="theme"]').inputValue(),'sea')
      assert.equal(await p.locator('[data-label="target"]').innerText(),'吃鱼数量')
      const f=(await board(p)).school.find(f=>!f.danger)
      await p.mouse.click(...await point(p,f.x,f.y))
      await p.clock.runFor(650)
    }else if(mode==='mole'){
      const tile=(await board(p)).holes.find(h=>h.open&&!h.bad)
      await p.mouse.click(...await point(p,tile.x,tile.y))
    }else if(mode==='memory'){
      await p.clock.runFor(2700)
      for(const tile of (await board(p)).cards)await p.mouse.click(...await point(p,tile.x,tile.y))
    }else await p.clock.runFor(1500)
    assert.match(await p.locator('.result').innerText(),/挑战成功/)
    await exitGame(p)
    await button(p,'home').click()
  }
  await p.context().close()
  console.log('PASS five offline game downloads, keyboard, drag, Chinese creation and five playable victories')
}
async function publish(p){
  await button(p,'publish').click()
  await p.locator('[name="confirm"]').check()
  await p.locator('[name="allow"]').check()
  await p.locator('#publishForm button[type="submit"]').click()
}
async function fork(p,goal,unit){
  await p.locator('#playWindow [data-a=remix]').click()
  await p.locator('#forkidea').fill('目标改为'+goal+unit)
  await p.locator('#fork button[type="submit"]').click()
}
async function tryRevision(p,mode){
  await start(p)
  if(mode==='memory'){
    const [a,...others]=(await board(p)).cards
    const b=others.find(card=>card.face===a.face)
    await p.clock.runFor(3600)
    for(const card of [a,b])await p.mouse.click(...await point(p,card.x,card.y))
  }else{
    const fish=(await board(p)).school.find(f=>!f.danger)
    await p.mouse.click(...await point(p,fish.x,fish.y))
    await p.clock.runFor(650)
  }
  assert.match(await score(p),/^1 \//)
  await exitGame(p)
}
async function sharing(browser,mode,unit,source){
  const p=await pageFor(browser)
  await observe(p)
  await button(p,'play','classic-'+mode).click()
  await p.click('[data-a=previewFull]')
  await fork(p,4,unit)
  await p.locator('#say').fill('限时 55 秒 测试私有文本')
  await button(p,'send').click()
  await tryRevision(p,mode)
  await publish(p)
  const download=p.waitForEvent('download')
  await p.locator('#dialog [data-a=export]').click()
  const file=path.join(__dirname,'shots','classic-'+mode+'-gift.html')
  await (await download).saveAs(file)
  const html=fs.readFileSync(file,'utf8')
  assert.ok(!html.includes('测试私有文本'))
  const guest=await pageFor(browser,true,url(file))
  await observe(guest)
  await start(guest)
  assert.equal(await score(guest),'0 / 4')
  await fork(guest,2,unit)
  await tryRevision(guest,mode)
  await publish(guest)
  const result=await guest.evaluate(mode=>({
    mode:db.releases[0].cfg.mode,
    source:lookup('classic-'+mode).cfg.target,
    saved:gift.cfg.target,
    child:db.releases[0].cfg.target,
    authors:db.releases[0].line.map(r=>r.author)
  }),mode)
  assert.deepEqual(result,{mode,source,saved:4,child:2,authors:['思无界','星野']})
  await guest.context().close()
  await p.context().close()
  console.log('PASS '+mode+' offline remix '+source+' → 4 → 2, retained authors, immutable snapshots and private prompt isolation')
}

;(async()=>{
  fs.mkdirSync(path.join(__dirname,'shots'),{recursive:true})
  const browser=await launch()
  try{
    await mobileGames(browser)
    await desktopGames(browser)
    await sharing(browser,'memory','对',6)
    await sharing(browser,'fish','条鱼',12)
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})().catch(err=>{console.error(err.stack.slice(0,700));process.exitCode=1})
