'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const launch=require('./browser.cjs')
const url=file=>pathToFileURL(path.resolve(file)).href
const release=url('outputs/ThinkBeyond.html')
const shot=name=>path.join(__dirname,'shots','classic-'+name+'.png')
const modes=['snake','bricks','memory','mole','fish','salvage','garden','link']
const homeIds=['duel','spring','badminton','jump','traps','duo','forest-duo','sky','neon','wood','sea',...modes.map(mode=>'classic-'+mode)].sort()
const names=['贪吃蛇','打砖块','翻牌配对','打地鼠','大鱼吃小鱼','云港打捞','花圃连片','星图连线']
const errors=[]
const touchPages=new WeakSet()
const pageFor=async(browser,mobile=false,file=release)=>{
  const p=await browser.newPage({locale:'zh-CN',reducedMotion:'reduce',viewport:mobile?{width:390,height:844}:{width:1440,height:920},hasTouch:mobile,isMobile:mobile})
  if(mobile)touchPages.add(p)
  p.setDefaultTimeout(15000)
  p.on('pageerror',err=>errors.push(err.message.slice(0,80)))
  await launch.gotoOffline(p,file)
  const landing=mobile?'.cards':'.pcCreate #idea'
  await p.waitForSelector(file===release?landing:'.board')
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
    const tap=async tile=>{
      await p.touchscreen.tap(...await point(p,tile.x,tile.y))
      await p.clock.runFor(34)
    }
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
    }else if(mode==='link'){
      await playLink(p,{target:12},true)
    }else if(mode==='garden'){
      await playGarden(p,{target:120,lives:4},true)
    }else if(mode==='salvage'){
      await playSalvage(p,{target:60},true)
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
  console.log('PASS mobile catalog search, touch controls, pause, restart and scoring in all arcade games')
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
  // Keep the offline launch check independent of real-time game progress on a busy machine.
  await observe(guest)
  await start(guest)
  assert.ok(await guest.locator('#playWindow [data-a=remix]').isVisible())
  await guest.context().close()
}

async function createClassic(p){
  await button(p,'create').click()
  const accept=p.getByRole('button',{name:'仅用已覆盖部分创建',exact:true})
  if(await accept.isVisible())await accept.click()
}
async function desktopGames(browser){
  const p=await pageFor(browser)
  await observe(p)
  await button(p,'catalog').click()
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
    await button(p,'catalog').click()
  }
  await button(p,'home').click()
  for(const [i,mode] of modes.entries()){
    await p.locator('#idea').fill('做一个'+names[i]+'，目标改为1')
    await createClassic(p)
    await button(p,'params').click()
    assert.equal(await p.locator('[name="mode"]').inputValue(),mode)
    assert.equal(await p.locator('[name="item"]').isDisabled(),mode!=='snake')
    if(mode==='link'){
      assert.equal(await p.innerText('[data-label=target]'),'对数')
      assert.equal(await p.getAttribute('[name=target]','max'),'16')
      for(const key of ['speed','lives','item'])assert.ok(await p.isDisabled('[name='+key+']'))
      await p.fill('[name=target]','2')
      await p.fill('[name=time]','10')
      await p.selectOption('[name=mode]','tap')
      // The legacy tap template caps its initial goal at 9 for a 10-second game.
      assert.equal(await p.inputValue('[name=target]'),'9')
      assert.ok(await p.isEnabled('[name=speed]'))
      await p.selectOption('[name=mode]','link')
      assert.equal(await p.inputValue('[name=target]'),'2')
      assert.ok(await p.isVisible('#linkNote'))
      await p.click('#params [type=submit]')
    }
    if(mode==='garden'){
      assert.equal(await p.innerText('[data-label=lives]'),'颜色数')
      assert.equal(await p.inputValue('[name=lives]'),'4')
      assert.equal(await p.locator('[name=target]').getAttribute('max'),'360')
      await p.fill('[name=lives]','6')
      await p.selectOption('[name=mode]','tap')
      assert.equal(await p.inputValue('[name=lives]'),'3')
      assert.equal(await p.inputValue('[name=target]'),'10')
      await p.selectOption('[name=mode]','garden')
      assert.equal(await p.inputValue('[name=lives]'),'6')
      assert.equal(await p.inputValue('[name=target]'),'1')
      await p.click('#params [type=submit]')
    }
    await start(p)
    if(mode==='fish'){
      assert.equal(await p.locator('[name="theme"]').inputValue(),'sea')
      assert.equal(await p.locator('[data-label="target"]').innerText(),'吃鱼数量')
      const f=(await board(p)).school.find(f=>!f.danger)
      await p.mouse.click(...await point(p,f.x,f.y))
      await p.clock.runFor(650)
    }else if(mode==='link'){
      assert.equal(await score(p),'0 / 2')
      await p.clock.runFor(10500)
      assert.match(await p.innerText('.result'),/时间到/)
      await start(p)
      await playLink(p,{target:2},false)
    }else if(mode==='garden'){
      await playGarden(p,{target:1,lives:6},false)
    }else if(mode==='salvage'){
      assert.equal(await p.locator('[name=target]').getAttribute('max'),'90')
      assert.equal(await p.innerText('[data-label=target]'),'目标分')
      await p.keyboard.press('Space')
      await advance(p,750)
    }else if(mode==='mole'){
      const tile=(await board(p)).holes.find(h=>h.open&&!h.bad)
      await p.mouse.click(...await point(p,tile.x,tile.y))
    }else if(mode==='memory'){
      await p.clock.runFor(2700)
      for(const tile of (await board(p)).cards)await p.mouse.click(...await point(p,tile.x,tile.y))
    }else await p.clock.runFor(1500)
    if(mode==='mole'||mode==='memory')await p.clock.runFor(34)
    assert.match(await p.locator('.result').innerText(),/挑战成功/)
    await exitGame(p)
    await button(p,'home').click()
  }
  await p.context().close()
  console.log('PASS offline downloads, keyboard, drag, Chinese creation and all playable victories')
}
async function publish(p,allow=true){
  await button(p,'publish').click()
  await p.locator('[name="confirm"]').check()
  await p.locator('[name="allow"]').setChecked(allow)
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
    await p.clock.runFor(34)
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
  await button(p,'catalog').click()
  await button(p,'play','classic-'+mode).click()
  await p.click('[data-a=previewFull]')
  await fork(p,4,unit)
  await p.locator('#say').fill('限时 55 秒 测试私有文本')
  await button(p,'send').click()
  await button(p,'confirmAssistant').click()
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

// Each file is opened in a fresh offline context. Read only the public board
// sent to the canvas and play via real pointer or keyboard events.
async function pressAt(p,tile){
  const input=touchPages.has(p)?p.touchscreen.tap.bind(p.touchscreen):p.mouse.click.bind(p.mouse)
  await input(...await point(p,tile.x,tile.y))
  // Timed players consume pointer input on a Rust step, then draw on RAF.
  // Salvage casts immediately and the snake test advances its own movement clock.
  if(!['salvage','snake'].includes((await board(p)).kind))await p.clock.runFor(34)
}
async function hit(p,tile){
  await pressAt(p,tile)
  // Published games consume queued pointer events on the Rust clock's next frame.
  await p.clock.runFor(34)
}
async function advance(p,ms){
  for(;ms>0;ms-=400)await p.clock.fastForward(Math.min(ms,400))
}
async function playMole(p,cfg,trial){
  const initial=await board(p)
  const bad=initial.holes.find(h=>h.open&&h.bad)
  await hit(p,bad);await hit(p,bad)
  assert.equal(await p.innerText('#life'),String(cfg.lives-1))
  for(let n=1;n<=cfg.target;n++){
    let good=(await board(p)).holes.find(h=>h.open&&!h.bad)
    if(!good){
      await advance(p,initial.period*1000)
      good=(await board(p)).holes.find(h=>h.open&&!h.bad)
    }
    await hit(p,good)
    if(n===1)await hit(p,good)
    assert.equal(await score(p),n+' / '+cfg.target)
    if(trial)return
    assert.equal(await p.getAttribute('#board','data-state'),n===cfg.target?'over':'run')
  }
}
async function playMemory(p,cfg,trial){
  const {cards}=await board(p)
  assert.equal(cards.length,2*cfg.target)
  const a=cards[0],b=cards.find(c=>c.face!==a.face)
  const twin=cards.find(c=>c!==a&&c.face===a.face)
  await advance(p,3600)
  assert.ok((await board(p)).cards.every(c=>c.face===null))
  await hit(p,a);await hit(p,b);await hit(p,twin)
  assert.equal((await board(p)).cards.filter(c=>c.face!==null).length,2)
  assert.equal(await p.innerText('#life'),String(cfg.lives-1))
  await advance(p,800)
  assert.ok((await board(p)).cards.every(c=>c.face===null))
  let pairs=0
  // Finish directly above the replay button on a phone. The same touch must
  // not restart the game when the result replaces the board on pointerdown.
  const last=touchPages.has(p)&&cfg.target===4?cards[5]:cards.at(-1)
  const faces=new Set(cards.filter(c=>c!==last&&c.face!==last.face).map(c=>c.face))
  for(const face of [...faces,last.face]){
    const pair=cards.filter(c=>c.face===face&&c!==last)
    if(face===last.face)pair.push(last)
    for(const tile of pair)await hit(p,tile)
    if(++pairs===1)for(const tile of pair)await hit(p,tile)
    assert.equal(await score(p),pairs+' / '+cfg.target)
    if(trial)return
  }
}
async function playSnake(p,cfg,trial){
  // Seed 832 places the next two stars in the same column, across the top edge.
  const slow=cfg.speed===1
  await p.clock.runFor(slow?1050:830)
  assert.equal(await score(p),'1 / '+cfg.target)
  if(touchPages.has(p))await pressAt(p,{x:502,y:148})
  else await p.keyboard.press('ArrowUp')
  await p.clock.runFor(slow?250:190)
  assert.deepEqual((await board(p)).direction,[0,-1])
  if(trial)return
  await p.clock.runFor(slow?800:580)
  assert.equal(await score(p),'2 / '+cfg.target)
  if(cfg.target===3){
    assert.equal((await board(p)).body[0].y,102)
    await p.clock.runFor(200)
    assert.equal((await board(p)).body[0].y,498)
    await p.clock.runFor(600)
    assert.equal(await score(p),'3 / 3')
  }
}
async function playBricks(p,cfg,trial){
  await hit(p,{x:400,y:460})
  assert.ok(Math.abs((await board(p)).paddle-400)<5)
  await advance(p,1360)
  assert.match(await score(p),/^[1-9]/)
  if(trial)return
  for(let i=0;i<250&&await p.getAttribute('#board','data-state')==='run';i++){
    const {ball}=await board(p)
    await hit(p,{x:ball.x,y:460})
    await advance(p,160)
  }
  assert.equal(await score(p),cfg.target+' / '+cfg.target)
}
async function playSalvage(p,cfg,trial){
  const first=await board(p)
  assert.equal(first.phase,'swing')
  assert.equal(first.parcels.length,5)
  assert.equal(first.cast,null)
  const press=()=>pressAt(p,{x:380,y:320})
  if(touchPages.has(p))await press()
  else await p.keyboard.press('Space')
  assert.equal((await board(p)).phase,'extend')
  await advance(p,350)
  const returning=await board(p)
  assert.equal(returning.phase,'return')
  assert.equal(returning.cast.target,0)
  assert.equal(await score(p),'0 / '+cfg.target)
  await press()
  assert.deepEqual(await board(p),returning)
  await advance(p,400)
  assert.equal((await board(p)).cast.id,1)
  assert.equal(await score(p),'10 / '+cfg.target)
  if(trial)return
  // Both releases play the same 10 + 30 opening. Only the original needs the 20.
  for(const [id,total] of [[2,40],[1,60]]){
    const {x,y}=first.parcels[id]
    const aim=Math.atan2(x-first.origin.x,y-first.origin.y)
    for(let i=0;i<125&&Math.abs((await board(p)).angle-aim)>.045;i++)await advance(p,50)
    await press()
    await advance(p,1650)
    assert.equal((await board(p)).cast.target,id)
    assert.equal(await score(p),total+' / '+cfg.target)
    assert.equal(await p.getAttribute('#board','data-state'),total===cfg.target?'over':'run')
    if(total===cfg.target)break
  }
}
async function playGarden(p,cfg,trial){
  let points=0
  for(let turn=0;turn<18;turn++){
    const {flowers,side,colors,playable}=await board(p)
    assert.equal(side,6)
    assert.equal(colors,cfg.lives)
    assert.equal(flowers.length,36)
    assert.equal(playable,true)
    // Look for an adjacent pair in the visible layout. Rust computes the group.
    const pair=flowers.find(({color},idx)=>flowers[idx+side]?.color===color||
      (idx%side!==side-1&&flowers[idx+1]?.color===color))
    assert.ok(pair)
    await hit(p,pair)
    const next=Number((await score(p)).split(' / ')[0])
    assert.ok(next>=points+20&&next%10===0)
    assert.equal((await board(p)).flowers.length,36)
    assert.equal(await p.getAttribute('#board','data-state'),next>=cfg.target?'over':'run')
    if(trial||next>=cfg.target)return
    points=next
  }
  assert.fail('no harvest result')
}
async function playLink(p,cfg,trial){
  const initial=await board(p)
  const live=stars=>stars.filter(s=>s.pattern!==null)
  assert.equal(initial.version,1)
  assert.equal(live(initial.stars).length,2*cfg.target)
  const [first,...rest]=live(initial.stars)
  await hit(p,first)
  assert.equal((await board(p)).selected,initial.stars.indexOf(first))
  await hit(p,first)
  assert.equal((await board(p)).selected,null)
  const other=rest.find(s=>s.pattern!==first.pattern)
  if(other){
    await hit(p,first)
    await hit(p,other)
    assert.equal((await board(p)).notice,'mismatch')
    assert.equal(await score(p),'0 / '+cfg.target)
  }
  for(let count=1;count<=cfg.target;count++){
    // Try visible matches through the actual controls. Only Rust decides
    // reachability, chooses the path and rearranges stranded stars.
    const visible=live((await board(p)).stars)
    let linked=false
    for(const [i,a] of visible.entries()){
      for(const b of visible.slice(i+1)){
        if(a.pattern!==b.pattern)continue
        await hit(p,a)
        await hit(p,b)
        const next=await board(p)
        if(next.notice==='blocked'){
          assert.equal(await score(p),(count-1)+' / '+cfg.target)
          continue
        }
        assert.ok(next.path.length>=2&&next.path.length<=4)
        assert.equal(next.selected,null)
        assert.equal(live(next.stars).length,2*(cfg.target-count))
        assert.equal(await score(p),count+' / '+cfg.target)
        assert.equal(await p.getAttribute('#board','data-state'),count===cfg.target?'over':'run')
        linked=true
        break
      }
      if(linked)break
    }
    assert.ok(linked,'no playable pair')
    if(trial)return
  }
}
const recipes=[
  {title:'星图连线',prompt:'星图连线，45 秒内连成 12 对星标',play:playLink,
    cfg:{mode:'link',theme:'neon',target:12,time:45,speed:2,lives:3,item:'star'},
    edit:'对数改为六，时限改成三十秒',patch:{target:6,time:30}},
  {title:'花圃连片',prompt:'森林花圃连片，4 种颜色，45 秒内达到 120 分',play:playGarden,
    cfg:{mode:'garden',theme:'wood',target:120,time:45,speed:2,lives:4,item:'star'},
    edit:'颜色数改为三，目标改为六十分',patch:{lives:3,target:60}},
  {title:'云港打捞',prompt:'做一局云港打捞，45 秒内收够 60 分',play:playSalvage,
    cfg:{mode:'salvage',theme:'sky',target:60,time:45,speed:2,lives:3,item:'star'},
    edit:'目标分改为四十分',patch:{target:40}},
  {title:'云田鼹鼠',prompt:'云海打地鼠，25 秒内命中 16 只鼹鼠',play:playMole,
    cfg:{mode:'mole',theme:'sky',target:16,time:25,speed:2,lives:3,item:'star'},
    edit:'命中数改为 8，限时 20 秒',patch:{target:8,time:20}},
  {title:'潮汐图鉴',prompt:'深海翻牌配对，配成 6 对，6 条命，速度慢一点',play:playMemory,seed:417,
    cfg:{mode:'memory',theme:'sea',target:6,time:45,speed:1,lives:6,item:'star'},
    edit:'配对数改为 4，给我 5 条命',patch:{target:4,lives:5}},
  {title:'青芽巡游',prompt:'森林贪吃蛇，吃 3 颗星星，限时 60 秒',play:playSnake,seed:832,
    cfg:{mode:'snake',theme:'wood',target:3,time:60,speed:2,lives:3,item:'star'},
    edit:'速度慢一点，吃到 2 颗星星',patch:{target:2,speed:1}},
  {title:'霓光碎阵',prompt:'霓虹打砖块，击碎 12 块砖，限时 50 秒，4 条命',play:playBricks,seed:417,
    cfg:{mode:'bricks',theme:'neon',target:12,time:50,speed:2,lives:4,item:'star'},
    edit:'砖块数改为 8，生命改为 5',patch:{target:8,lives:5}}
]
async function exportRevision(p,cfg,play,allow){
  await observe(p)
  assert.deepEqual(await p.evaluate(()=>newest(project())),cfg)
  await start(p)
  await play(p,cfg,true)
  await exitGame(p)
  assert.ok(await p.evaluate(()=>playtested.has(project().versions[0])),cfg.mode+' input unlocks publishing')
  await publish(p,allow)
  const pending=p.waitForEvent('download')
  await p.locator('#dialog [data-a=export]').click()
  const file=path.join(__dirname,'shots','classic-'+cfg.mode+(allow?'-original':'-remix')+'.html')
  await (await pending).saveAs(file)
  return url(file)
}
async function independentReleases(browser,{title,prompt,cfg,edit,patch,play,seed}){
  const author=await pageFor(browser)
  await author.click('.creationTools summary')
  await button(author,'ideas').click()
  await author.locator('.samples').getByRole('button',{name:title,exact:true}).click()
  assert.equal(await author.inputValue('#idea'),prompt)
  assert.equal(await author.locator('#mode').count(),0)
  assert.ok(await author.locator('#idea').evaluate(el=>!el.readOnly&&document.activeElement===el))
  assert.equal(await author.evaluate(()=>db.projects.length),0)
  await createClassic(author)
  await author.fill('#say','目标改为 0，限时 10 秒')
  await button(author,'send').click()
  assert.ok(await author.innerText('#err'))
  assert.equal(await author.evaluate(()=>project().versions.length),1)
  if(cfg.mode==='garden'||cfg.mode==='salvage'){
    await author.fill('#say',cfg.mode==='garden'?'颜色数改为 7，目标 90 分':'限时 30 秒，收够 91 分')
    await button(author,'send').click()
    assert.ok(await author.innerText('#err'))
    assert.equal(await author.evaluate(()=>project().versions.length),1)
  }
  if(cfg.mode==='link'){
    await author.fill('#say','时限 60 秒，对数改为 17')
    await button(author,'send').click()
    assert.match(await author.innerText('#err'),/16 对/)
    assert.equal(await author.evaluate(()=>project().versions.length),1)
  }
  const original=await exportRevision(author,cfg,play,true)
  const source=await author.evaluate(()=>db.releases[0])
  assert.equal(source.title,title)
  const guest=await pageFor(browser,true,original)
  await guest.locator('#playWindow [data-a=remix]').tap()
  await guest.fill('#forkidea',edit)
  await guest.tap('#fork [type=submit]')
  const revised={...cfg,...patch}
  const child=await exportRevision(guest,revised,play,false)
  await author.reload()
  assert.deepEqual(await author.evaluate(()=>db.releases),[source])
  await guest.context().close()
  await author.context().close()
  const credit={id:source.id,title,v:source.v,author:source.author}
  for(const [file,rules,allow] of [[original,cfg,true],[child,revised,false]]){
    const p=await pageFor(browser,!allow,file)
    const snap=await p.evaluate(()=>gift)
    assert.equal(await p.evaluate(()=>navigator.onLine),false)
    assert.equal(await p.evaluate(()=>db.projects.length+db.releases.length),0)
    assert.deepEqual(snap.cfg,rules)
    assert.equal(snap.allow,allow)
    assert.deepEqual(snap.line,allow?[]:[credit])
    assert.equal(snap.id===source.id,allow)
    assert.equal(snap.author===source.author,allow)
    assert.equal('versions' in snap||'q' in snap,false)
    assert.ok(!(await p.content()).includes(edit))
    assert.deepEqual(await p.evaluate(()=>JSON.parse(document.querySelector('#models').textContent)),{})
    assert.equal(await p.locator('[data-a=remix]').count(),allow?2:0)
    await observe(p)
    await start(p)
    await advance(p,400)
    await button(p,'pause').click()
    const frozen=await board(p),time=await p.innerText('#time')
    await advance(p,1800)
    assert.equal(await p.innerText('#time'),time)
    assert.deepEqual(await board(p),frozen)
    // Fix only the restart seed in this isolated player, after generating both release IDs.
    if(seed!==undefined)await p.evaluate(value=>{Math.random=()=>value/2**32},seed)
    await p.locator('#board .curtain [data-a=restart]').click()
    assert.equal(await score(p),'0 / '+rules.target)
    if(['salvage','garden','link'].includes(rules.mode))assert.equal(await p.locator('#life').count(),0)
    else assert.equal(await p.innerText('#life'),String(rules.lives))
    const preview=(await board(p)).preview
    assert.equal(await p.innerText('#time'),preview?'记牌 '+Math.ceil(preview)+'s':rules.time+'s')
    await play(p,rules,false)
    assert.match(await p.innerText('.result'),/挑战成功/)
    await p.context().close()
  }
  console.log('PASS '+title+' editable recipe, separate offline wins, private edits and remix attribution')
}

;(async()=>{
  fs.mkdirSync(path.join(__dirname,'shots'),{recursive:true})
  const browser=await launch()
  try{
    for(const recipe of recipes)await independentReleases(browser,recipe)
    await mobileGames(browser)
    await desktopGames(browser)
    await sharing(browser,'memory','对',6)
    await sharing(browser,'fish','条鱼',12)
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})().catch(err=>{console.error(err.stack.slice(0,700));process.exitCode=1})
