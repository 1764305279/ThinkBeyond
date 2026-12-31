'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')
const url = pathToFileURL(resolve(__dirname,'../../outputs/ThinkBeyond-CowRun.html')).href

// Use the actual standalone release. Advance the browser clock deterministically,
// including the render loop, without adding hooks to the shipped game.
async function play(mobile,check) {
  const browser = await launch()
  const errors = []
  try {
    const page = await browser.newPage({
      viewport: mobile ? {width:390,height:844} : {width:960,height:540},
      isMobile:mobile, hasTouch:mobile, offline:true
    })
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,150))})
    page.on('request',r=>{if(/^https?:/.test(r.url())) errors.push('External request')})
    await page.addInitScript(()=>{
      let callback, clock=0
      window.requestAnimationFrame=cb=>{callback=cb;return 1}
      window.stepFrames=n=>{
        for(let i=0;i<n;i++) callback(clock+=100)
        return window.readFrame()
      }
      window.readFrame=()=>({mode,look,audible,record,...state})
    })
    const step=(n=1)=>page.evaluate(n=>window.stepFrames(n),n)
    await page.goto(url)
    assert.deepEqual(errors,[])
    await check(page,step)
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
  }
}

async function visibleButtons(page) {
  const outside=await page.evaluate(()=>Array.from(document.querySelectorAll('button')).filter(o=>{
    const r=o.getBoundingClientRect()
    if(!r.width) return false
    const target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    return r.left<0 || r.right>innerWidth+1 || r.top<0 || r.bottom>innerHeight+1 || !o.contains(target)
  }).map(o=>o.id||o.dataset.action))
  assert.deepEqual(outside,[])
}

test('offline title, timed jump and slide, shield and boost, pause and saved record',()=>play(false,async(page,step)=>{
  const key=k=>page.keyboard.press(k)
  assert.equal((await step()).mode,'menu')
  await visibleButtons(page)
  await key('ArrowRight')
  assert.equal((await step()).look,1)
  await key('ArrowRight')
  assert.equal((await step()).look,2)
  await page.evaluate(()=>document.getElementById('help').click())
  assert.equal((await step()).mode,'help')
  await key('Escape')
  await key('Space')
  let s=await step(31)
  await visibleButtons(page)
  assert.equal(s.mode,'run')
  assert.match(await page.locator('#prompt').textContent(),/现在跳/)
  await key('Space')
  s=await step(4)
  assert.equal(s.jumps,1)
  assert.ok(s.y>1.9)
  await key('ArrowUp')
  assert.ok((await step(4)).y>4)
  s=await step(20)
  assert.equal(s.hearts,3)
  assert.equal(s.passed,1)
  assert.match(await page.locator('#prompt').textContent(),/滑铲/)
  await key('s')
  assert.ok((await step()).slide)
  s=await step(9)
  assert.equal(s.hearts,3)
  await key('d')
  s=await step(14)
  assert.equal(s.x,1)
  assert.ok(s.shield)
  s=await step(31)
  assert.ok(s.flight && s.coins>=30,JSON.stringify([s.distance,s.coins,s.flight]))
  await key('Escape')
  const frozen=await step(8)
  assert.equal(frozen.mode,'pause')
  assert.equal(frozen.ticks,s.ticks)
  await visibleButtons(page)
  await key('p')
  assert.ok((await step(2)).ticks>frozen.ticks)
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert.equal((await step()).mode,'pause')
  await page.evaluate(()=>document.getElementById('retry').click())
  s=await step()
  assert.equal(s.hearts,3)
  assert.equal(s.coins,0)
  assert.equal(s.distance<1,true)
  s=await step(105)
  assert.equal(s.mode,'over')
  assert.equal(s.hearts,0)
  assert.ok(s.record>110)
  await visibleButtons(page)
  await key('Enter')
  assert.equal((await step()).mode,'run')
  await page.reload()
  const restored=await step()
  assert.equal(restored.look,2)
  assert.equal(restored.record,s.record)
}))

test('touch taps, four swipes, view rotation and disabled storage',()=>play(true,async(page,step)=>{
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
  async function swipe(x,y) {
    await touch('touchStart',[{x:186,y:403,id:1}])
    await touch('touchMove',[{x:186+x,y:403+y,id:1}])
    await touch('touchEnd',[])
    return step(2)
  }
  async function tap(selector) {
    const b=await page.locator(selector).boundingBox()
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
  }
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('disabled')}}))
  await page.reload()
  for(const [width,height] of [[320,568],[768,1024],[844,390],[390,844]]) {
    await page.setViewportSize({width,height})
    await step()
    await visibleButtons(page)
  }
  await tap('#nextLook')
  assert.equal((await step()).look,1)
  await tap('#audio')
  assert.equal((await step()).audible,false)
  await tap('#start')
  assert.equal((await step()).mode,'run')
  await visibleButtons(page)
  assert.equal((await swipe(-80,0)).x,-1)
  assert.equal((await swipe(80,0)).x,0)
  assert.equal((await swipe(0,-90)).jumps,1)
  await tap('[data-action="jump"]')
  assert.equal((await step()).jumps,2)
  assert.ok((await swipe(0,100)).slide)
  await page.setViewportSize({width:844,height:390})
  await step()
  await visibleButtons(page)
  await tap('[data-action="left"]')
  assert.equal((await step(2)).x,-1)
  await tap('#stop')
  assert.equal((await step()).mode,'pause')
  await visibleButtons(page)
  await tap('#home')
  assert.equal((await step()).mode,'menu')
  await tap('#help')
  assert.equal((await step()).mode,'help')
  await visibleButtons(page)
}))

test('slide and recovery ease across frames, stride follows metres and landing settles',()=>play(false,async(page)=>{
  const samples=await page.evaluate(()=>{
    const cow=makeCow(0), body=cow.root.children[0], motion=runnerMotion()
    let previous=null
    const frames=[]
    for(let i=0;i<96;i++) {
      const s={x:0,lane:0,slide:i>=8 && i<48 ? 48-i : 0,y:0,flight:0,jumps:0,
        speed:12,distance:i*.2}
      const m=motion(s,previous,1/60,false)
      cow.pose(m.phase,s,m)
      frames.push([body.position.y,body.rotation.x,body.scale.y,m.slide])
      previous=s
    }
    function runAt(hz,speed) {
      const advance=runnerMotion()
      let prev=null, m, total=0
      for(let i=0;i<=hz;i++) {
        const s={...previous,distance:speed*i/hz,speed}
        const previousPhase=m?.phase || 0
        m=advance(s,prev,1/hz,false)
        total+=(m.phase-previousPhase+TAU)%TAU
        prev=s
      }
      return total
    }
    const touchdown=motion(previous,{...previous,y:.1},1/60,false)
    return {frames,slow:runAt(60,12),fast:runAt(60,22),highRefresh:runAt(144,12),compression:touchdown.land}
  })
  assert.ok(samples.frames[24][3]>.99 && samples.frames[84][3]<.01)
  for(let i=1;i<samples.frames.length;i++) {
    const delta=samples.frames[i].map((v,j)=>Math.abs(v-samples.frames[i-1][j]))
    assert.ok(delta[0]<.46 && delta[1]<.39 && delta[2]<.07)
  }
  assert.ok(samples.compression>0 && samples.fast>samples.slow && samples.slow>14)
  assert.ok(Math.abs(samples.highRefresh-samples.slow)<1e-6)
}))
