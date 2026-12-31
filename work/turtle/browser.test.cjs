'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const path = require('node:path')
const fs = require('node:fs')
const launch = require('../browser.cjs')
const file = pathToFileURL(path.resolve('outputs/ThinkBeyond-Turtle.html')).href

async function setup(browser,mobile) {
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},
    isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  page.setDefaultTimeout(5000)
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('request',r=>{if(!r.url().startsWith('file:'))issues.push(r.url().split(':')[0])})
  await page.context().setOffline(true)
  // Advance only the animation clock. All world updates still go through the embedded WASM.
  await page.addInitScript(()=>{
    const native=window.requestAnimationFrame.bind(window)
    let now=500, frame
    window.requestAnimationFrame=cb=>{
      if(cb.name!=='tick')return native(cb)
      frame=cb
      return 1
    }
    window.paint=(n=1)=>{
      for(let i=0;i<n;i++)frame(now+=50)
    }
  })
  await page.goto(file)
  await page.waitForFunction(()=>!document.body.inert && typeof state==='object')
  const tap=id=>mobile?page.locator('#'+id).tap():page.locator('#'+id).click()
  const paint=n=>page.evaluate(count=>window.paint(count),n)
  const read=()=>page.evaluate(()=>state)
  const shot=name=>page.screenshot({path:path.resolve('work/shots/turtle-'+name+'.png')})
  return {page,tap,paint,read,shot,issues}
}

test('offline desktop, help, input, pause, loss, retry, checkpoints, finish and personal best',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const {page,tap,paint,read,shot,issues}=await setup(browser,false)
  await paint(6)
  await shot('title')
  await tap('help')
  assert.match(await page.locator('dialog').textContent(),/二段|空中再跳/)
  await page.keyboard.press('Escape')
  await tap('right')
  assert.equal(await page.locator('#nickname').textContent(),'蛋定哥')
  await tap('right')
  await shot('banana')
  await page.keyboard.press('ArrowRight')
  await tap('start')
  await paint(6)
  await page.keyboard.press('Space')
  await paint(5)
  const first=await read()
  assert.ok(first.y>65)
  await page.keyboard.press('ArrowUp')
  await paint(4)
  assert.equal((await read()).jumps,2)
  await page.keyboard.press('ArrowDown')
  await paint(3)
  assert.ok((await read()).roll)
  await page.keyboard.press('p')
  const paused=await read()
  await paint(20)
  assert.deepEqual(await read(),paused)
  await tap('continue')
  await paint(300)
  assert.equal((await read()).phase,'lost')
  await tap('continue')
  await paint(30)
  await shot('run')
  assert.equal((await read()).hearts,3)
  // Use keyboard events for the full run. Fail deliberately after the first sign.
  const play=()=>page.evaluate(()=>{
    let boost=false
    for(let i=0;i<1650 && (state.phase==='run'||state.phase==='splash');i++){
      const item=state.items.find(o=>o.kind!=='star' && o.x>0)
      if(item && item.x<138 && !state.roll && !state.jumps && state.phase==='run') {
        document.body.dispatchEvent(new KeyboardEvent('keydown',{
          bubbles:true,code:state.cooldown?'Space':'ArrowDown'
        }))
      }
      boost ||= state.turbo>0
      window.paint()
      if(state.section===1 && !window.passed){window.passed=true;break}
    }
    return {phase:state.phase,score:state.score,sector:state.section,boost}
  })
  const bank=await play()
  assert.equal(bank.sector,1)
  await paint(600)
  assert.equal((await read()).phase,'lost')
  await tap('continue')
  assert.equal((await read()).score,bank.score)
  const finish=await play()
  assert.ok(finish.boost||bank.boost)
  assert.equal(finish.phase,'won')
  await shot('won')
  await tap('return')
  await page.reload()
  assert.equal(Number(await page.locator('#best').textContent()),finish.score)
  assert.deepEqual(issues,[])
})

test('touch controls and layout in portrait, landscape, tablet and narrow windows',async t=>{
  const browser=await launch()
  t.after(()=>browser.close())
  const {page,tap,paint,read,shot,issues}=await setup(browser,true)
  for(const [width,height] of [[320,568],[844,390],[768,1024],[1024,768],[390,844]]) {
    await page.setViewportSize({width,height})
    // A resized viewport can expose its new width before the resize event paints.
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    await paint(5)
    const offscreen=await page.evaluate(()=>[...document.querySelectorAll('button')].filter(b=>{
      const r=b.getBoundingClientRect()
      return r.width && (r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1)
    }).map(b=>b.id))
    assert.deepEqual(offscreen,[])
  }
  await shot('mobile')
  await tap('left')
  await tap('audio')
  await page.reload()
  assert.equal(await page.locator('#nickname').textContent(),'蕉虑青年')
  assert.equal(await page.locator('#audio').getAttribute('aria-label'),'开启音效')
  await tap('start')
  await paint(28)
  await page.touchscreen.tap(179,411)
  await paint(2)
  assert.equal((await read()).jumps,1)
  await tap('up')
  await paint(4)
  assert.equal((await read()).jumps,2)
  await shot('touch')
  await tap('dash')
  await paint(4)
  assert.ok((await read()).roll)
  await tap('pause')
  await tap('restart')
  assert.equal((await read()).distance,0)
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert.equal((await read()).phase,'pause')
  await tap('return')
  assert.equal((await read()).phase,'menu')
  assert.deepEqual(issues,[])
  assert.ok(fs.statSync(path.resolve('outputs/ThinkBeyond-Turtle.html')).size<2*1024*1024)
})
