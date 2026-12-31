'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')
const url = pathToFileURL(path.resolve(__dirname, '../../outputs/ThinkBeyond-Dorm.html')).href

async function open(t, touch = false) {
  const browser = await launch()
  t.after(() => browser.close())
  const page = await browser.newPage({offline:true, isMobile:touch, hasTouch:touch,
    viewport:touch ? {width:390,height:844} : {width:1280,height:720}})
  const errors = []
  page.setDefaultTimeout(4000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', req => {if (/^https?:/.test(req.url())) errors.push(req.url())})
  t.after(() => assert.deepEqual(errors, []))
  // Manual frame clock for full real-time replays without modifying the WASM state.
  await page.addInitScript(() => {
    let time=0, pending=[]
    performance.now=()=>time
    window.requestAnimationFrame=cb=>pending.push(cb)
    window.advance=ms=>{
      while(ms>0){
        const step=Math.min(125,ms)
        ms-=step; time+=step
        const callbacks=pending;pending=[]
        callbacks.forEach(cb=>cb(time))
      }
    }
    Math.random=()=>.25
  })
  await page.goto(url)
  const step=ms=>page.evaluate(ms=>window.advance(ms),ms)
  const read=()=>page.evaluate(()=>s)
  // Dispatch physical pointer input at the center, even when animation frames are held.
  async function tap(id) {
    const rect=await page.locator('[data-id="'+id+'"]').boundingBox()
    assert.ok(rect,id)
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2
    if(touch)await page.touchscreen.tap(x,y)
    else await page.mouse.click(x,y)
  }
  async function check() {
    const misses=await page.evaluate(()=>Array.from(document.querySelectorAll('button')).filter(b=>{
      const r=b.getBoundingClientRect()
      return r.left<-.1 || r.top<-.1 || r.right>innerWidth+.1 || r.bottom>innerHeight+.1 ||
        document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)!==b
    }).map(b=>b.dataset.id))
    assert.deepEqual(misses,[])
  }
  return {page,step,read,tap,check}
}

test('offline touch, placement, upgrade, sale, pause, rotation, loss and restart',async t=>{
  const {page,tap,read,step,check}=await open(t,true)
  await check(); await tap('help');await check();await tap('back')
  await tap('sound');await tap('start');await check();await tap('night2')
  await step(1000);assert.equal((await read()).tick,0)
  await tap('item3');assert.equal((await read()).gold,105)
  await tap('slot5');await tap('item0')
  assert.equal((await read()).slots[5].item,0)
  await step(3500)
  await tap('slot5');await check();await tap('upgrade')
  assert.equal((await read()).slots[5].level,2)
  await tap('sell')
  assert.equal((await read()).slots[5],null)
  await tap('speed');await step(500);assert.equal((await read()).tick,90)
  await tap('pause');await step(1500);await check()
  assert.equal((await read()).tick,90)
  await tap('help');await tap('back');await tap('resume')
  for(const [width,height] of [[320,568],[844,390],[1024,768],[768,1024],[414,896]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(()=>dispatchEvent(new Event('resize')))
    await check()
    assert.equal((await read()).tick,90)
  }
  await step(12000)
  assert.equal((await read()).outcome,'lost')
  await check();await tap('retry');assert.equal((await read()).stage,2)
  assert.equal((await read()).gold,105)
  await tap('pause');await tap('menu')
  assert.equal(await page.evaluate(()=>game),null)
  await page.reload()
  assert.equal(await page.evaluate(()=>audioOn),false)
})

test('keyboard and mouse win, delivery freezes time, record persists',async t=>{
  const {page,tap,read,step,check}=await open(t)
  for(const k of ['Space','1','b','1'])await page.keyboard.press(k)
  const plan=['u0','door','bed','item2','item1','item3','door','bed','door','u3','u1','u0','u3','u2','door','u0','u3']
  let gifts=0, blocks=0
  for(let i=0;i<250;i++){
    const d=await read()
    if(d.outcome!=='running')break
    if(d.offer.length){
      await check();await step(1500);assert.equal((await read()).tick,d.tick)
      const choice=[3,1,0,2].find(k=>d.offer.includes(k))
      await tap('take'+d.offer.indexOf(choice))
      gifts++
    }
    const id=plan[0]
    if(id){
      const upgrade=id.startsWith('u')
      const cost=upgrade?d.slots[id[1]].next:id.startsWith('item')?d.shop[id[4]]:d['next_'+id]
      if(d.gold>=cost.gold && d.power>=cost.power){
        if(upgrade){await tap('slot'+id[1]);await tap('upgrade');await tap('close')}
        else await tap(id)
        plan.shift()
      }
    }
    if(d.boss&&d.heavy&&d.attack<=18&&!d.block_cd){await page.keyboard.press('e');blocks++}
    if(d.hp<.6*d.max_hp&&!d.repair_cd){await page.keyboard.press('q')}
    await step(500)
  }
  const result=await read()
  assert.equal(result.outcome,'won')
  assert.equal(gifts,2)
  assert.ok(blocks>0)
  assert.equal(result.defeated,5)
  await check()
  await tap('select');await tap('back');await page.reload()
  assert.ok(await page.evaluate(()=>records[0]>=2))
})

test('real animation clock, no storage, audio optional and free on restart',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw Error('disabled')}})
    window.AudioContext=undefined
  })
  await page.goto(url)
  for(const key of ['Space','1','b'])await page.keyboard.press(key)
  await page.waitForFunction(()=>s.tick>=5,null,{timeout:4000})
  await page.keyboard.press('Space')
  const ticks=await page.evaluate(()=>s.tick)
  await page.waitForTimeout(150)
  assert.equal(await page.evaluate(()=>s.tick),ticks)
  await page.locator('[data-id=retry]').click()
  assert.equal(await page.evaluate(()=>s.tick),0)
  assert.deepEqual(errors,[])
})
