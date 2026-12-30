'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const launch=require('./browser.cjs')
const url=file=>pathToFileURL(path.resolve(file)).href
const release=url('outputs/ThinkBeyond.html')
const shot=name=>path.join(__dirname,'shots','classic-'+name+'.png')
const modes=['snake','bricks','memory','mole']
const catalogIds=['sky','neon','wood','sea','jump','traps','duo','chop','bubble',...modes.map(mode=>'classic-'+mode)].sort()
const names=['贪吃蛇','打砖块','翻牌配对','打地鼠']
const errors=[]
const pageFor=async(browser,mobile=false,file=release)=>{
  const p=await browser.newPage({locale:'zh-CN',viewport:mobile?{width:390,height:844}:{width:1440,height:920},hasTouch:mobile,isMobile:mobile})
  p.setDefaultTimeout(10000)
  await p.emulateMedia({reducedMotion:'reduce'})
  p.on('pageerror',err=>errors.push(err.message.slice(0,80)))
  await p.context().setOffline(true)
  await p.goto(file)
  await p.waitForSelector('.board,.cards')
  return p
}
const button=(p,name,id)=>p.locator('[data-a="'+name+'"]'+(id?'[data-id="'+id+'"]':'')).first()
const score=p=>p.locator('#score').textContent()
const board=p=>p.evaluate(()=>window.lastDrawn)
async function observe(p){
  await p.clock.install({time:new Date('2026-01-01T10:00:00Z')})
  await p.clock.pauseAt(new Date('2026-01-01T10:01:00Z'))
  // Observe the same public snapshot passed to the real renderer, without altering the engine.
  await p.evaluate(()=>{
    const paint=drawArcade
    drawArcade=(ctx,state,...args)=>{window.lastDrawn=state;paint(ctx,state,...args)}
  })
}
async function start(p,mobile=false){
  // The player loads automatically, while the editor loads on first play.
  await p.clock.runFor(32)
  if(mobile)await button(p,'run').tap()
  else await button(p,'run').click()
  await p.clock.runFor(32)
  await p.waitForSelector('#board[data-state=run]')
}
async function point(p,x,y){
  const rect=await p.locator('#surface').boundingBox()
  return [rect.x+x*rect.width/960,rect.y+y*rect.height/540]
}
async function mobileGames(browser){
  const p=await pageFor(browser,true)
  await observe(p)
  assert.equal(await p.locator('.classics .card').count(),4)
  assert.equal(await p.locator('.arcadeRow .card').count(),3)
  assert.equal(await p.locator('.card').count(),11)
  assert.deepEqual(await p.locator('.card,.samples [data-a=play]').evaluateAll(items=>items.map(item=>item.dataset.id).sort()),catalogIds)
  await button(p,'classics').tap()
  assert.equal(await p.locator('.card').count(),4)
  for(const [i,mode] of modes.entries()){
    await p.locator('#search').fill(names[i])
    assert.equal(await p.locator('.card').count(),1)
    await button(p,'play','classic-'+mode).tap()
    await start(p,true)
    const first=await board(p)
    assert.equal(first.kind,mode)
    await p.locator('#board').screenshot({path:shot(mode+'-mobile')})
    const tap=async tile=>p.touchscreen.tap(...await point(p,tile.x,tile.y))
    if(mode==='snake'){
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
    await button(p,'run').tap()
    await p.waitForSelector('#board[data-state=run]')
    await button(p,'pause').tap()
    await p.locator('#board [data-a=restart]').tap()
    assert.match(await score(p),/^0 /)
    await button(p,'exitGame').tap()
    await button(p,'back').tap()
    assert.equal(await p.locator('#search').inputValue(),names[i])
  }
  await p.context().close()
  console.log('PASS mobile catalog search, touch controls, pause, restart and scoring in all four games')
}
async function saveClassic(p,browser,mode){
  await p.clock.runFor(32)
  await p.waitForSelector('#board[data-state=new] .intro')
  await button(p,'exitGame').click()
  const pending=p.waitForEvent('download')
  await button(p,'export').click()
  const download=await pending
  const file=path.resolve('outputs','classics',download.suggestedFilename())
  await download.saveAs(file)
  const guest=await pageFor(browser,true,url(file))
  assert.deepEqual(await guest.evaluate(()=>[gift.cfg.mode,gift.author,gift.allow]),[mode,'思无界',true])
  assert.deepEqual(await guest.evaluate(()=>showList().map(game=>game.pid).sort()),catalogIds)
  await button(guest,'run').tap()
  await guest.waitForSelector('#board[data-state=run]')
  await button(guest,'exitGame').tap()
  assert.ok(await button(guest,'remix').isVisible())
  await guest.context().close()
}

async function desktopGames(browser){
  const p=await pageFor(browser)
  await observe(p)
  await p.locator('.classics').screenshot({path:shot('gallery')})
  for(const mode of modes){
    await button(p,'play','classic-'+mode).click()
    await saveClassic(p,browser,mode)
    await start(p)
    await p.clock.runFor(350)
    await p.locator('#board').screenshot({path:shot(mode)})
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
    await button(p,'exitGame').click()
    await button(p,'home').click()
  }
  for(const [i,mode] of modes.entries()){
    await p.locator('#idea').fill('做一个'+names[i]+'，目标改为1')
    await button(p,'create').click()
    await button(p,'params').click()
    assert.equal(await p.locator('[name="mode"]').inputValue(),mode)
    assert.equal(await p.locator('[name="item"]').isDisabled(),mode!=='snake')
    await start(p)
    if(mode==='mole'){
      const tile=(await board(p)).holes.find(h=>h.open&&!h.bad)
      await p.mouse.click(...await point(p,tile.x,tile.y))
    }else if(mode==='memory'){
      await p.clock.runFor(2700)
      for(const tile of (await board(p)).cards)await p.mouse.click(...await point(p,tile.x,tile.y))
    }else await p.clock.runFor(1500)
    assert.match(await p.locator('.result').innerText(),/挑战成功/)
    await button(p,'exitGame').click()
    await button(p,'home').click()
  }
  await p.context().close()
  console.log('PASS four offline game downloads, keyboard, paddle drag, Chinese creation and four playable victories')
}
async function playPairAndPublish(p,count){
  await observe(p)
  await button(p,'publish').click()
  assert.equal(await p.locator('#publishForm').count(),0)
  await button(p,'cancel').click()
  await start(p)
  const [a,...rest]=(await board(p)).cards
  const b=rest.find(card=>card.face===a.face)
  await p.clock.runFor(3800)
  for(const card of [a,b])await p.mouse.click(...await point(p,card.x,card.y))
  assert.equal(await score(p),'1 / '+count)
  await button(p,'exitGame').click()
  await button(p,'publish').click()
  await p.locator('[name="confirm"]').check()
  await p.locator('[name="allow"]').check()
  await p.locator('#publishForm button[type="submit"]').click()
}
async function fork(p,goal){
  await button(p,'remix').click()
  await p.locator('#forkidea').fill('目标改为'+goal+'对')
  await p.locator('#fork button[type="submit"]').click()
}
async function sharing(browser){
  const p=await pageFor(browser)
  await button(p,'play','classic-memory').click()
  await button(p,'exitGame').click()
  await fork(p,4)
  const privatePrompt='限时改为 55 秒，速度舒缓'
  await p.locator('#say').fill(privatePrompt)
  await button(p,'send').click()
  assert.equal(await p.evaluate(()=>project().versions[0].q),privatePrompt)
  await playPairAndPublish(p,4)
  const download=p.waitForEvent('download')
  await button(p,'export').click()
  const file=path.join(__dirname,'shots','classic-gift.html')
  await (await download).saveAs(file)
  const html=fs.readFileSync(file,'utf8')
  assert.ok(!html.includes(privatePrompt))
  const guest=await pageFor(browser,true,url(file))
  assert.equal(await score(guest),'0 / 4')
  await button(guest,'run').tap()
  await guest.waitForSelector('#board[data-state=run]')
  await button(guest,'exitGame').tap()
  await fork(guest,2)
  await playPairAndPublish(guest,2)
  const result=await guest.evaluate(()=>({
    source:lookup('classic-memory').cfg.target,
    saved:gift.cfg.target,
    child:db.releases[0].cfg.target,
    authors:db.releases[0].line.map(r=>r.author)
  }))
  assert.deepEqual(result,{source:6,saved:4,child:2,authors:['思无界','星野']})
  await guest.context().close()
  await p.context().close()
  console.log('PASS offline remix 6 → 4 → 2, retained authors, immutable snapshots and private prompt isolation')
}

;(async()=>{
  fs.mkdirSync(path.join(__dirname,'shots'),{recursive:true})
  const browser=await launch()
  try{
    await mobileGames(browser)
    await desktopGames(browser)
    await sharing(browser)
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})().catch(err=>{console.error(err.stack.slice(0,700));process.exitCode=1})
