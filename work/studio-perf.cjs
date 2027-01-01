'use strict'
// Run after the offline build, on an idle machine. These are real animation
// timestamps in a headless browser, not simulated time or physical phone data.
const assert=require('node:assert/strict')
const {statSync}=require('node:fs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const launch=require('./browser.cjs')
const file=resolve('outputs/ThinkBeyond.html')
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]

async function profile(browser,mobile){
 const viewport=mobile?{width:390,height:844}:{width:1366,height:768}
 const page=await browser.newPage({offline:true,viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  const add=window.addEventListener.bind(window),remove=window.removeEventListener.bind(window)
  const handlers=new Set()
  window.addEventListener=(type,listener,...rest)=>{
   if(type==='keydown')handlers.add(listener)
   return add(type,listener,...rest)
  }
  window.removeEventListener=(type,listener,...rest)=>{
   if(type==='keydown')handlers.delete(listener)
   return remove(type,listener,...rest)
  }
  window.keyCount=()=>handlers.size
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=cb=>cb.name!=='frame'?raf(cb):raf(now=>{
   if(window.measure)window.measure.push(now)
   cb(now)
  })
 })
 await page.goto(pathToFileURL(file).href)
 const metrics=await page.context().newCDPSession(page)
 const heap=async()=>{
  await metrics.send('HeapProfiler.collectGarbage')
  return (await metrics.send('Runtime.getHeapUsage')).usedSize
 }
 const initial=await page.evaluate(mobile=>{
  const cfg=decode(sceneExamples[0]).cfg
  cfg.time=60
  makeProject('密室测试',cfg)
  const selector=$('#previewDevice')
  selector.value=mobile?'portrait':'fit'
  selector.dispatchEvent(new Event('change'))
  window.alive=0
  window.beginRun=()=>{
   // Count successful live handles. Sealing converts a live handle to a replay.
   const test=game.test,open=test.open
        test.open = (cfg,seed,assets,options) => {
          const handle = open(cfg,12345,assets,options)
    let active=true
    window.alive++
    for(const method of ['free','seal']){
     const original=handle[method]
     handle[method]=(...args)=>{
      const result=original(...args)
      if(active){active=false;window.alive--}
      return result
     }
    }
    return handle
   }
   window.measure=[]
   window.started=performance.now()
      game.start(true)
  }
      const target = cfg.entities.find(e => e.kind === 'key' && e.visible)
      return { keys:keyCount(), x:target.x, y:target.y }
 },mobile)
 const startHeap=await heap()
 const runs=[]
 let stops=0,interruptions=0
    const smoke = process.argv.includes('--smoke')
    const samples = smoke ? 1 : 5, duration = smoke ? 1000 : 30000
    while (stops < (smoke ? 2 : 20) || runs.length < samples) {
  await page.bringToFront()
  await page.evaluate(()=>beginRun())
  await page.waitForSelector('#board[data-state=run]')
      if (runs.length < samples) {
   // The run state precedes the first simulation step and preview resize.
   await page.waitForFunction(() => measure.length >= 3, null, {timeout:5000})
   const box=await page.locator('#surface').boundingBox()
        const point = [box.x + box.width * initial.x / 960, box.y + box.height * initial.y / 540]
   if(mobile)await page.touchscreen.tap(...point)
   else await page.mouse.click(...point)
        await page.waitForFunction(() => document.querySelector('#score').textContent.includes('1'),null,{timeout:3000})
        assert.match(await page.innerText('#score'), /1\s*[/／]\s*3/)
        await page.waitForFunction(ms => (measure.length > 1 && measure.at(-1)-measure[0] >= ms) || document.querySelector('#board').dataset.state !== 'run',duration,{timeout:48000})
   const result=await page.evaluate(()=>{
    const deltas=measure.slice(1).map((t,i)=>t-measure[i]).sort((a,b)=>a-b)
    return {frames:deltas.length,first:Math.round(measure[0]-started),
     p95:Number(deltas[Math.ceil(deltas.length*.95)-1]?.toFixed(2)),duration:Math.round(measure.at(-1)-measure[0])}
   })
        if (result.duration >= duration) {
    runs.push(result)
    console.log('run',viewport.width,runs.length,JSON.stringify(result))
   }else{
    console.log('interrupted',viewport.width,JSON.stringify(result),await page.getAttribute('#board','data-state'))
    assert.ok(++interruptions<=4,'Repeated interruption. Run on an idle machine.')
   }
  }
      if (runs.length >= samples && stops >= (smoke ? 1 : 5)) {
   await page.locator('#surface').focus()
   await page.keyboard.press('Space')
   assert.equal(await page.getAttribute('#board','data-state'),'pause')
  }
  const after=await page.evaluate(()=>{
   game.test.stop()
   return {alive,keys:keyCount(),state:$('#board').dataset.state}
  })
  assert.deepEqual(after,{alive:0,keys:initial.keys,state:'new'})
  stops++
 }
 const heapDelta=await heap()-startHeap
 assert.deepEqual(errors,[])
 console.log('profile',JSON.stringify({viewport,stops,interruptions,active:0,keys:initial.keys,
  medianP95:median(runs.map(r=>r.p95)),medianFirst:median(runs.map(r=>r.first)),
  heapDelta,bytes:statSync(file).size}))
 await page.close()
}

;(async()=>{
 const browser=await launch()
 try{
  for(const mobile of [false,true])await profile(browser,mobile)
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,360));process.exitCode=1})
