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
 await p.tap('#playWindow [data-a=run]')
 const surface=p.locator('#surface'),board=p.locator('#board'),resume=p.locator('#playWindow [data-a=run]')
 await p.waitForSelector('#board[data-state=run]')
 // Read the actual requests sent to WASM. Never substitute a game or a clock step.
 await p.evaluate(()=>{
  const encode=TextEncoder.prototype.encode
  window.steps=[]
  TextEncoder.prototype.encode=function(value){
   if(typeof value==='string'&&value.includes('"op":"step"'))window.steps.push(JSON.parse(value))
   return encode.apply(this,arguments)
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
 async function input(){
  await p.evaluate(()=>window.steps.length=0)
  await p.clock.runFor(50)
  return p.evaluate(()=>window.steps.at(-1))
 }
 const errors=[]
 for(const event of ['visibilitychange','pagehide']){
  const portrait=event==='visibilitychange'
  if(!portrait)await p.setViewportSize({width:839,height:412})
  const box=await surface.boundingBox()
  const x=box.x+box.width*.25,y=box.y+box.height*.75
  await p.keyboard.down('ArrowRight')
  await send('touchStart',x,y)
  const {touch:start,dx}=await input()
  assert.equal(dx,1,'keyboard input held before backgrounding')
  assert.ok(Math.abs(start.x-240)<1&&Math.abs(start.y-405)<1,'logical position after resize')
  // Keep capture while outside. The bridge must only see the nearest canvas edge.
  if(portrait)await send('touchMove',x,box.y-16)
  else await send('touchMove',box.x+box.width+16,y)
  const edge=(await input()).touch
  assert.deepEqual(edge,portrait?{x:start.x,y:0}:{x:960,y:start.y})
  await send('touchMove',x,y)
  assert.deepEqual((await input()).touch,start)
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
  const step=await input()
  assert.deepEqual([step.touch,step.dx,step.dy],[null,0,0])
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
 const p=await b.newPage({locale:'zh-CN',viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 await p.context().setOffline(true)
 const faults=[];p.on('pageerror',e=>faults.push(e.message))
 await p.goto(pathToFileURL(path.resolve('outputs/ThinkBeyond.html')).href)
 await p.clock.install()
 const a=(k,s='')=>p.locator(`[data-a="${k}"]${s}`).first(),doit=(k,s)=>a(k,s).tap({timeout:3500})
 const test=await p.evaluate(()=>{
    let issues=[]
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
     ...hints.map((s,i)=>[s,{theme:['sky','neon','wood','sea'][i],mode:['collect','avoid','tap','collect'][i],target:[10,10,12,8][i]}]),
     ...['联网赛车','10秒收集50颗星','0秒收集1个','2分钟收集 0 颗星','给我10条命','点亮60个萤火虫','时间改为130秒','限时-5秒','上帝视角3D探索','两人联机'].map(s=>[s,null])
    ]
    for(const [q,r] of cases){
      const {cfg,error}=decode(q)
      if(r?error||Object.keys(r).some(k=>cfg[k]!==r[k]):!error)issues.push([cases.findIndex(x=>x[0]===q),error?'rejected':'unexpected'])
    }
    return [cases.length,issues]
 })
 console.log('prompt regression',test);assert.deepEqual(test[1],[])
 await doit('inspire','[data-id="2"]');await doit('create')
 await p.locator('#say').fill('改成森林点击一只萤火虫，限时10秒')
 await doit('send')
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
 await doit('run')
 await p.waitForSelector('#board[data-state=run]')
 await p.clock.runFor(10600)
 assert.match(await p.locator('.result').innerText(),/挑战成功/)
 assert.deepEqual(faults,[])
 console.log('PASS mobile creation, touch win, timeout, survival win')
 await checkTouch(b)
})().catch(e=>{console.log('FAIL',e.message.slice(0,300));process.exitCode=1}).finally(async()=>b?.close())
