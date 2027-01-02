const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url'),assert=require('node:assert/strict')
const {devices}=require('playwright')

async function checkTouch(browser){
 const p=await browser.newPage({...devices['Pixel 7'],offline:true,reducedMotion:'reduce',locale:'zh-CN'})
 const faults=[]
 p.on('pageerror',e=>faults.push(e.message))
 p.setDefaultTimeout(10000)
 await p.clock.install({time:new Date(0)})
 await p.clock.pauseAt(new Date(60000))
 await p.goto(pathToFileURL(path.resolve('outputs/ThinkBeyond.html')).href)
 await p.tap('[data-a=play][data-id=sky]')
 await p.tap('[data-a=previewFull]')
 await p.tap('#playWindow [data-a=run]')
 const surface=p.locator('#surface'),board=p.locator('#board'),resume=p.locator('#playWindow [data-a=run]')
 await p.waitForSelector('#board[data-state=run]')
 // Observe timed input and real WASM frame results, including both sides of a pause.
 await p.evaluate(()=>{
  const encode=TextEncoder.prototype.encode,decode=TextDecoder.prototype.decode
  window.inputs=[]
  window.steps=[]
  TextEncoder.prototype.encode=function(value){
   if(typeof value==='string'&&value.startsWith('{"op":"input",'))inputs.push(JSON.parse(value).event.device)
   return encode.apply(this,arguments)
  }
  TextDecoder.prototype.decode=function(){
   const value=decode.apply(this,arguments)
   if(value.includes('"tick":')&&value.includes('"state":')){
    const frame=JSON.parse(value)
    if(frame.state?.player)steps.push(frame.state.player)
   }
   return value
  }
  $('#surface').addEventListener('pointerdown',e=>window.activeId=e.pointerId)
  $('#surface').addEventListener('pointermove',()=>window.didMove=true)
 })
 const session=await p.context().newCDPSession(p)
 const send=async(type,x,y)=>{
  if(type==='touchMove')await p.evaluate(()=>window.didMove=false)
  await session.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{id:1,x,y}]})
  if(type==='touchMove')await p.waitForFunction(()=>window.didMove)
 }
 async function pointer(phase){
  await p.clock.runFor(50)
  const event=await p.evaluate(()=>inputs.splice(0).findLast(e=>e.kind==='pointer'))
  assert.equal(event?.phase,phase)
  return {x:event.x,y:event.y}
 }
 const errors=[]
 for(const event of ['visibilitychange','pagehide']){
  const portrait=event==='visibilitychange'
  if(!portrait)await p.setViewportSize({width:839,height:412})
  const box=await surface.boundingBox()
  const x=box.x+box.width*.25,y=box.y+box.height*.75
  await p.keyboard.down('ArrowRight')
  await send('touchStart',x,y)
  assert.ok(await p.evaluate(()=>inputs.some(e=>e.kind==='key'&&e.code==='ArrowRight'&&e.down)))
  const start=await pointer('down')
  assert.ok(Math.abs(start.x-240)<1&&Math.abs(start.y-405)<1,'logical position after resize')
  // Keep capture while outside. The bridge must only see the nearest canvas edge.
  if(portrait)await send('touchMove',x,box.y-16)
  else await send('touchMove',box.x+box.width+16,y)
  const edge=await pointer('move')
  assert.deepEqual(edge,portrait?{x:start.x,y:0}:{x:960,y:start.y})
  await send('touchMove',x,y)
  assert.deepEqual(await pointer('move'),start)
  const time=await p.innerText('#time')
  const transition=hidden=>p.evaluate(({event,hidden})=>{
   if(event==='pagehide'){
    window.dispatchEvent(new PageTransitionEvent(hidden?'pagehide':'pageshow',{persisted:true}))
   }else{
    Object.defineProperty(document,'hidden',{configurable:true,value:hidden})
    document.dispatchEvent(new Event('visibilitychange'))
    if(!hidden)delete document.hidden
   }
  },{event,hidden})
  await transition(true)
  assert.equal(await board.getAttribute('data-state'),'pause')
  assert.equal(await surface.evaluate(el=>el.hasPointerCapture(window.activeId)),false)
  // A queued click in the background must not restart the simulation.
  await resume.evaluate(button=>button.click())
  if(await board.getAttribute('data-state')!=='pause'){
   errors.push([event,'resumed while hidden'])
   await transition(true)
  }
  const before=await p.evaluate(()=>steps.length)
  await p.clock.fastForward(30000)
  await transition(false)
  await p.clock.runFor(1200)
  assert.equal(await board.getAttribute('data-state'),'pause')
  assert.equal(await p.innerText('#time'),time)
  assert.equal(await p.evaluate(()=>steps.length),before)
  await resume.evaluate(button=>button.click())
  await p.clock.runFor(100)
  const positions=await p.evaluate(n=>steps.slice(n-1),before)
  assert.ok(before>0&&positions.length>1,'WASM frames before and after resume')
  for(const position of positions.slice(1))assert.deepEqual(position,positions[0],'no stale keyboard or drag movement')
  await p.keyboard.up('ArrowRight')
  await send('touchEnd')
  await p.clock.runFor(1100)
  assert.ok(parseInt(await p.innerText('#time'))<parseInt(time))
 }
 assert.deepEqual([...errors,...faults],[])
 await p.context().close()
 console.log('PASS portrait and rotated touch mapping, slide-out, visibilitychange and pagehide')
}
let b
;(async()=>{
 b=await require('./browser.cjs')()
 const p=await b.newPage({locale:'zh-CN',viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 await p.context().setOffline(true)
 const faults=[];p.on('pageerror',e=>faults.push(e.message))
 await p.goto(pathToFileURL(path.resolve('desktop/src-tauri/dist/index.html')).href)
 await p.clock.install({time:new Date('2026-01-01T10:00:00Z')})
 await p.clock.pauseAt(new Date('2026-01-01T10:00:03Z'))
 const a=(k,s='')=>p.locator(`[data-a="${k}"]${s}`).first(),doit=(k,s)=>a(k,s).tap()
 const test=await p.evaluate(()=>{
    let issues=[]
    const expected={
      星航采集:{theme:'sky',mode:'collect',target:10},
      深海穿流:{theme:'sea',mode:'avoid',target:10},
      林间微光:{theme:'wood',mode:'tap',target:12},
      珊瑚湾:{theme:'sea',mode:'fish',target:12,time:45},
      雾港信号室:{theme:'sea',mode:'scene',version:2,time:45},
      风铃云阶:{theme:'sky',mode:'jump',target:3,item:'star'},
      霓虹险轨:{theme:'neon',mode:'traps',target:3,lives:5},
      双灯渡桥:{theme:'wood',mode:'duo',target:3,time:90},
      云田鼹鼠:{theme:'sky',mode:'mole',target:16,time:25},
      潮汐图鉴:{theme:'sea',mode:'memory',target:6,lives:6,speed:1},
      青芽巡游:{theme:'wood',mode:'snake',target:3,time:60,speed:2},
      霓光碎阵:{theme:'neon',mode:'bricks',target:12,time:50,lives:4},
      云港打捞:{theme:'sky',mode:'salvage',target:60,time:45},
      花圃连片:{theme:'wood',mode:'garden',target:120,lives:4,time:45},
      星图连线:{theme:'neon',mode:'link',target:12,time:45},
      深海探险:{theme:'sea',mode:'collect',target:8}
    }
    const labels=inspirations.map(e=>e.title||e.label)
    if(labels.length!==Object.keys(expected).length||Object.keys(expected).some(name=>!labels.includes(name)))issues.push('examples')
    const cases=[
     ['做一个云海收集游戏，30 秒内收集 8 颗星星，有 3 条命。',{target:8,time:30,lives:3}],
     ['把霓虹城市换成云海',{theme:'sky'}],
     ['把森林换成深海',{theme:'sea'}],
     ['把信封换成星星',{item:'star'}],
     ['把目标从8个改成12个',{target:12}],
     ['增加两条命，延长十秒',{lives:5,time:55}],
     ['做一个森林寻宝游戏，30 秒内点击 12 只萤火虫。',{item:'light',mode:'tap',target:12}],
     ['收集８颗宝石，限时１分钟',{time:60,target:8,item:'gem'}],
     ['改成生存模式，坚持 10 秒，9 条命',{mode:'avoid',time:10,lives:9}],
     ...hints.map((s,i)=>[s,expected[labels[i]]]),
     ...['联网赛车','10秒收集50颗星','0秒收集1个','2分钟收集 0 颗星','给我10条命','点亮60个萤火虫','时间改为130秒','限时-5秒','上帝视角3D探索','两人联机','云港打捞，限时45秒，收够','打捞91分','花圃7色','花圃连片，颜色数改为，目标分60','星图连线，17 对','连连看，对数改为，限时30秒'].map(s=>[s,null])
    ]
    for(const [q,r] of cases){
      const {cfg,error}=decode(q)
      if(r?error||Object.keys(r).some(k=>cfg[k]!==r[k]):!error)issues.push([cases.findIndex(x=>x[0]===q),error?'rejected':'unexpected'])
    }
    return [cases.length,issues]
 })
 console.log('prompt regression',test);assert.deepEqual(test[1],[])
 const pick=id=>doit('guidePick',`[data-id="${id}"]`)
 const revisions=()=>p.evaluate(()=>project().versions.map(v=>v.cfg))
 const forest={theme:'wood',mode:'tap',time:30,target:12,lives:3,speed:2,item:'light'}
 await doit('guided')
 await pick('tap');await doit('guideBack')
 await pick('avoid');await doit('guideSkip')
 assert.equal(await p.locator('#guided [data-id="target"]').count(),0)
 await doit('cancel')
 assert.equal(await p.evaluate(()=>localStorage.getItem(dbkey)),null)
 await doit('guided')
 await pick('tap');await pick('12')
 assert.match(await p.innerText('#guided [data-id="time"]'),/30 秒\s*推荐的/)
 await doit('guideConfirm')
 await p.waitForSelector('#board[data-state=run]')
 assert.deepEqual(await revisions(),[forest])
 await p.clock.runFor(30500)
 assert.match(await p.innerText('.result'),/时间到/)
 await p.tap('#curtain [data-a=adjust]')
 await pick('late');await pick('time')
 await doit('guideConfirm')
 await p.waitForSelector('#board[data-state=run]')
 assert.deepEqual(await revisions(),[{...forest,time:45},forest])
 await doit('exitGame')
 await doit('history');await doit('restore','[data-id="1"]')
 assert.deepEqual(await revisions(),[forest,{...forest,time:45},forest])
 // Simulate an earlier saved draft, without any guide metadata or design.
 await p.evaluate(()=>{
  const data=JSON.parse(localStorage.getItem('weftarc.ui.2'))
  for(const v of data.projects[0].versions)delete v.ui
  localStorage.setItem('weftarc.ui.2',JSON.stringify(data))
 })
 await p.reload()
 await doit('mine');await doit('open')
 assert.equal(await p.locator('#dialog[open]').count(),0)
 await doit('run');await p.waitForSelector('#board[data-state=run]')
 await doit('exitGame')
 assert.deepEqual((await revisions())[0],forest)
 await doit('mine');await doit('home')
 console.log('PASS offline touch-only guide, retry with one change, restore and legacy draft')
 await doit('inspire','[data-id="2"]');await doit('create')
 await p.locator('#say').fill('改成森林点击一只萤火虫，限时10秒')
 await doit('send')
 await doit('confirmAssistant')
 await doit('run')
 await p.waitForSelector('#board[data-state=run]')
 const r=await p.locator('canvas').boundingBox()
 await p.touchscreen.tap(r.x+290*r.width/960,r.y+280*r.height/540)
 assert.match(await p.locator('.result').innerText(),/挑战成功/)
 await doit('run')
 await p.clock.runFor(11000)
 assert.match(await p.locator('.result').innerText(),/时间到/)
 await doit('exitGame')
 await p.locator('#say').fill('改成生存模式，坚持 10 秒，9 条命')
 await doit('send')
 await doit('confirmAssistant')
 await doit('run')
 await p.waitForSelector('#board[data-state=run]')
 await p.clock.runFor(10600)
 assert.match(await p.locator('.result').innerText(),/挑战成功/)
 assert.deepEqual(faults,[])
 console.log('PASS mobile creation, touch win, timeout, survival win')
 await checkTouch(b)
})().catch(e=>{console.log('FAIL',e.message.slice(0,300));process.exitCode=1}).finally(async()=>b?.close())
