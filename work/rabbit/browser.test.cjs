'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const launch=require('../browser.cjs')
const html=path.resolve(__dirname,'../../outputs/ThinkBeyond-Rabbit.html')
const url=pathToFileURL(html).href

// Recorded input at 100 ms intervals, independent of any game state or geometry.
const routes=[
  "27:6 63:7 73:4 105:5 106:5 143:6 203:4 219:4 224:7 260:6 270:5 296:7 306:5 328:6 336:4",
  "17:4 47:5 48:5 66:7 93:6 130:6 139:4 140:4 151:5 152:5 165:4 186:6 207:7 214:5 251:6 290:4 291:4 321:7 332:6 336:5",
  "20:6 27:4 37:5 38:5 57:7 70:6 74:4 107:5 123:7 127:4 128:4 148:6 161:7 167:5 168:5 177:4 198:6 202:5 217:4 218:4 230:6 239:7 276:6 301:7 326:6 339:6 343:5 361:7"
]

async function open(mobile,check){
  const browser=await launch()
  const errors=[]
  try{
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1024,height:600},
      isMobile:mobile,hasTouch:mobile,offline:true,deviceScaleFactor:1})
    page.on('pageerror',e=>errors.push(e.message.slice(0,120)))
    page.on('request',r=>{if(/^https?:/.test(r.url())) errors.push('External request')})
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,120))})
    await page.addInitScript(()=>{
      let callback,now=0
      window.requestAnimationFrame=cb=>{callback=cb;return 1}
      window.tick=n=>{
        callback(now)
        while(n>0){const step=Math.min(n,4);callback(now+=step*100);n-=step}
        return {...state}
      }
    })
    await page.goto(url)
    await page.locator('#start').waitFor({timeout:10000})
    const tick=(n=0)=>page.evaluate(n=>window.tick(n),n)
    assert.equal((await tick()).mode,0)
    await check(page,tick)
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}

test('offline GLB validation, three perfect finishes and local unlocks',async()=>{
  const source=fs.readFileSync(html,'utf8')
  assert.ok(!source.includes('GLTFExporter')&&!source.includes('THREE.'))
  assert.ok(!/<(?:img|script|link)\b[^>]*\s(?:src|href)=/i.test(source))
  await open(false,async(p,tick)=>{
    const click=id=>p.locator('#'+id).click()
    await click('map')
    assert.equal(await p.locator('#content button:disabled').count(),2)
    await click('close')
    await click('next')
    assert.equal((await tick()).look,1)
    await click('soundBtn')
    await click('guide')
    await p.locator('#actions .primary').click()
    for(const [level,route] of routes.entries()){
      let last=0
      for(const input of route.split(' ')){
        const [time,key]=input.split(':').map(Number)
        await tick(time-last)
        await p.keyboard.press(['ArrowLeft','ArrowRight','Space','ArrowDown'][key-4])
        last=time
      }
      const g=await tick(520-last)
      assert.equal(g.level,level)
      assert.equal(g.mode,4)
      assert.equal(g.rating,3)
      if(level!==2) await p.locator('#actions .primary').click()
    }
    assert.match(await p.locator('#heading').innerText(),/全通/)
    await p.reload()
    await p.locator('#start').waitFor()
    assert.equal(await p.locator('#total').innerText(),'9 / 9')
    assert.equal((await tick()).look,1)
    assert.ok(await p.locator('body.muted').count())
    await click('map')
    assert.equal(await p.locator('#content button:disabled').count(),0)
    await p.locator('#content button').first().click()
    assert.equal((await tick()).level,0)
    assert.equal(await p.evaluate(()=>{
      const ptr=wasm.reserve(68)
      new Uint8Array(wasm.memory.buffer,ptr,68).fill(0)
      return wasm.load()
    }),0)
  })
})

test('touch controls, swipe, pause, restart and failure on a real offline page',async()=>{
  await open(true,async(p,tick)=>{
    await p.locator('#prev').tap()
    assert.equal((await tick()).look,2)
    await p.locator('#start').tap()
    await p.locator('[data-move="4"]').tap()
    assert.equal((await tick(3)).lane,0)
    const cdp=await p.context().newCDPSession(p)
    for(const [type,x] of [['touchStart',105],['touchMove',204],['touchEnd',0]]){
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:430}]:[]})
    }
    assert.equal((await tick(3)).lane,1)
    await p.locator('[data-move="6"]').tap()
    assert.ok((await tick(2)).y>0)
    await p.locator('[data-move="7"]').tap()
    assert.ok((await tick(2)).slide>0)
    await p.locator('#stop').tap()
    const paused=await tick(1)
    assert.equal(paused.mode,2)
    assert.equal((await tick(20)).ticks,paused.ticks)
    await p.locator('#actions .primary').tap()
    await tick(2)
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
    assert.equal((await tick()).mode,2)
    await p.locator('#actions button').nth(1).tap()
    assert.equal((await tick()).meters,0)
    assert.equal((await tick(145)).mode,3)
    await p.locator('#actions .primary').tap()
    assert.equal((await tick()).hearts,3)
    await p.setViewportSize({width:844,height:390})
    await p.locator('#stop').tap()
    await p.locator('#actions button').last().tap()
    assert.equal((await tick()).mode,0)
  })
})
