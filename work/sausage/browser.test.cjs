'use strict'
const {test,before,after}=require('node:test')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const launch=require('../browser.cjs')
let browser
before(async()=>{browser=await launch()})
after(async()=>{await browser?.close()})
const url=pathToFileURL('outputs/ThinkBeyond-Sausage.html').href

async function open(t,mobile=false) {
  const p=await browser.newPage({
    viewport:mobile?{width:390,height:844}:{width:1280,height:720},
    isMobile:mobile,hasTouch:mobile,locale:'zh-CN'
  })
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,100)))
  p.on('request',r=>{if(/^https?:/.test(r.url())) errors.push('external request')})
  t.after(async()=>{await p.context().close();assert.deepEqual(errors,[])})
  await p.context().setOffline(true)
  p.setDefaultTimeout(3000)
  await p.addInitScript(()=>{
    let step, now=100
    const raf=requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>{
      if(fn.name!=='frame') return raf(fn)
      step=fn
      return 1
    }
    window.advance=n=>{
      for(let i=0;i<n;i++) step(now+=50)
    }
  })
  await p.goto(url)
  await p.evaluate(()=>advance(1))
  return p
}
const click=(p,id)=>p.locator('#'+id).click()
const tick=(p,n)=>p.evaluate(n=>advance(n),n)
const snap=p=>p.evaluate(()=>state)
async function layout(p) {
  await p.waitForFunction(()=>portrait===(innerHeight>innerWidth*1.15) &&
    Math.abs(canvas.clientWidth-Math.min(innerWidth,innerHeight*W/H))<1)
  const bad=await p.evaluate(()=>Array.from(document.querySelectorAll('button,canvas')).filter(el=>{
    const r=el.getBoundingClientRect()
    return r.x<-.5||r.y<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||
      (el.id && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)!==el)
  }).map(el=>el.id||el.tagName))
  assert.deepEqual(bad,[])
}
test('offline deployment in either order, sell, upgrade, focus, skill and pause',async t=>{
  const p=await open(t)
  await layout(p)
  await click(p,'guide'); await layout(p); await click(p,'back')
  await click(p,'slot1'); await click(p,'buy0')
  await click(p,'slot1'); await click(p,'upgrade')
  await click(p,'maps'); await click(p,'map2'); await click(p,'cancel'); await click(p,'back')
  assert.equal((await snap(p)).map,0)
  assert.equal((await snap(p)).nests[1].tower.level,2)
  await click(p,'slot1'); await click(p,'sell')
  await click(p,'buy3'); await click(p,'slot1')
  assert.equal((await snap(p)).gold,40)
  await click(p,'slot2'); await click(p,'buy2')
  assert.equal((await snap(p)).nests[2].tower,null)
  await click(p,'start')
  await tick(p,20)
  await click(p,'enemy1')
  assert.equal((await snap(p)).focus,1)
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  const before=await snap(p)
  await tick(p,20); assert.deepEqual(await snap(p),before)
  await click(p,'resume'); await click(p,'chili')
  assert.equal((await snap(p)).kills,1)
  await click(p,'chili'); assert.equal((await snap(p)).chili,24)
  await p.keyboard.press('Space'); await click(p,'restart')
  await click(p,'back'); await click(p,'restart')
  await click(p,'confirm'); assert.equal((await snap(p)).gold,240)
})
test('touch layouts, orientation change, map selection, loss and restart',async t=>{
  const p=await open(t,true)
  const tap=id=>p.locator('#'+id).tap()
  for(const [width,height] of [[390,844],[844,390],[640,360],[768,1024],[360,800]]){
    await p.setViewportSize({width,height}); await layout(p)
    await tap('maps'); await layout(p); await tap('map1')
    assert.equal((await snap(p)).map,1)
    await layout(p); await tap('maps'); await tap('map2'); await layout(p)
    await tap('maps'); await tap('map0')
  }
  await tap('buy2'); await tap('slot3')
  await p.setViewportSize({width:844,height:390}); await layout(p)
  for(const i of [0,3,9]) {await tap('slot'+i); await tap('sell')}
  await tap('speed'); await tap('speed'); await tap('start')
  await tick(p,310)
  assert.equal((await snap(p)).phase,'lost')
  await layout(p); await tap('again')
  assert.equal((await snap(p)).lives,6)
})
test('all 21 waves via player controls, final score persists offline',async t=>{
  const p=await open(t)
  const order=[[1,2,6,7],[2,4,3,6],[0,1,9,8,2]]
  const kinds=[0,3,3,1,0,0,2,3,1,0]
  for(let m=0;m<3;m++){
    await click(p,'speed'); await click(p,'speed')
    for(let wave=1;wave<=6+m;wave++){
      for(const slot of order[m]){
        let s=await snap(p)
        if(!s.nests[slot].tower){
          if(s.gold<s.cost[kinds[slot]]) break
          await click(p,'buy'+kinds[slot]); await click(p,'slot'+slot)
        }
        s=await snap(p)
        let tower=s.nests[slot].tower
        while(tower.price&&tower.price<=s.gold){
          await click(p,'slot'+slot); await click(p,'upgrade')
          s=await snap(p); tower=s.nests[slot].tower
        }
        if(tower.price) break
      }
      await click(p,'start')
      await p.evaluate(()=>{
        for(let i=0;i<600&&state.phase==='running';i++){
          advance(1)
          if(state.chili===0&&state.enemies.length>=6) document.getElementById('chili').click()
        }
      })
      assert.equal((await snap(p)).phase,wave===6+m?'won':'ready','map '+m+', wave '+wave)
    }
    await layout(p)
    if(m<2) await click(p,'next')
  }
  await p.reload()
  assert.ok(await p.evaluate(()=>best.every(n=>n>0)))
})
