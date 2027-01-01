'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')

const portrait = {width:320,height:568}
const landscape = {width:568,height:320}
const url = pathToFileURL(resolve('outputs/ThinkBeyond.html')).href
const control = (p,action)=>p.locator('#playWindow [data-a='+action+']')
const state = (p,value)=>p.waitForSelector('#playWindow [data-state='+value+']')

let browser
test.before(async()=>{browser=await launchBrowser()})
test.after(()=>browser?.close())

async function openPlayer(t,id='sky'){
  const p=await browser.newPage({
    viewport:portrait,hasTouch:true,isMobile:true,reducedMotion:'reduce',locale:'zh-CN',
  })
  t.after(()=>p.context().close())
  p.setDefaultTimeout(5000)
  const faults=[]
  p.on('pageerror',error=>faults.push(error.message))
  t.after(()=>assert.deepEqual(faults,[]))
  await p.context().setOffline(true)
  // Keep slow test hosts from accidentally triggering the long-frame auto-pause.
  await p.clock.install({time:new Date(0)})
  await p.clock.pauseAt(new Date(60000))
  // Give the bundled editor time to load on busy runners. Keep interactions at 5 s.
  await p.goto(url,{timeout:30000})
  await p.locator('[data-a=play][data-id='+id+']').first().tap()
  await p.click('[data-a=previewFull]')
  await control(p,'run').tap()
  await state(p,'run')
  return p
}

// Observe pointer events committed by Rust, including resets on pause.
async function drag(t){
  const p=await openPlayer(t)
  await p.evaluate(()=>{
    document.querySelector('#surface').addEventListener('pointerdown',e=>{
      if(e.isPrimary)window.dragId=e.pointerId
    })
    window.addEventListener('pointerup',e=>window.secondaryUp=!e.isPrimary)
    window.addEventListener('pointermove',()=>window.moved=true)
  })
  const input=async ()=>{
    await p.clock.runFor(34)
    return p.evaluate(()=>{
      let target=null
      for(const {reset,actions} of game.replay().steps){
        if(reset)target=null
        for(const {device} of actions){
          if(device.kind==='pointer')target=device.phase==='up'?null:{x:device.x,y:device.y}
        }
      }
      return target
    })
  }
  const session=await p.context().newCDPSession(p)
  const send=async(type,...touchPoints)=>{
    // Chromium may coalesce touch moves until the next real display refresh.
    if(type==='touchMove')await p.evaluate(()=>window.moved=false)
    await session.send('Input.dispatchTouchEvent',{type,touchPoints})
    if(type==='touchMove')await p.waitForFunction(()=>window.moved)
  }
  const box=await p.locator('#surface').boundingBox()
  const point=(id,x)=>({id,x:box.x+box.width*x,y:box.y+box.height/2})
  const first=point(1,.5), second=point(2,.75)
  await send('touchStart',point(1,.25))
  await send('touchMove',first)
  const primary=await input()
  assert.ok(Math.abs(primary.x-480)<1&&Math.abs(primary.y-270)<1)
  return {p,input,send,first,second,primary,box}
}

test('a second finger cannot steal or release the active drag',async t=>{
  const {p,send,input,first,second,primary,box}=await drag(t)
  await send('touchStart',first,second)
  const both=await input()
  await send('touchEnd',second)
  assert.equal(await p.evaluate(()=>window.secondaryUp),true)
  const remaining=await input()
  await send('touchMove',{...first,x:first.x+box.width*.1})
  assert.ok(Math.abs((await input()).x-576)<1)
  await send('touchEnd')
  assert.equal(await input(),null)
  assert.deepEqual([both,remaining],[primary,primary])
})

test('a system touch cancellation before rotation pauses the active drag',async t=>{
  const {p,send,input}=await drag(t)
  await send('touchCancel')
  await p.setViewportSize(landscape)
  await state(p,'pause')
  const time=await p.innerText('#time')
  await p.clock.runFor(2500)
  assert.equal(await p.innerText('#time'),time)
  await control(p,'run').tap()
  await state(p,'run')
  assert.equal(await input(),null)
})

test('lifting a finger outside the playfield releases the captured drag',async t=>{
  const {p,send,input,first,box}=await drag(t)
  await send('touchMove',{...first,y:box.y-20})
  assert.equal(await p.locator('#surface').evaluate(el=>el.hasPointerCapture(window.dragId)),true)
  await send('touchEnd')
  assert.equal(await input(),null)
})

test('losing pointer capture clears the drag even while the finger is still on the canvas',async t=>{
  const {p,send,input,first}=await drag(t)
  await p.locator('#surface').evaluate(el=>el.releasePointerCapture(window.dragId))
  await send('touchMove',{...first,x:first.x+25})
  assert.equal(await input(),null)
  await send('touchEnd')
})

test('rotating during a drag pauses and resuming does not reuse the old target',async t=>{
  const {p,send,input}=await drag(t)
  await p.setViewportSize(landscape)
  await state(p,'pause')
  // Resume while the first finger is still down. Ending it before resuming
  // could clear a stale target, and a second tap would be a multi-touch gesture.
  const canvas=p.locator('#surface')
  assert.equal(await canvas.evaluate(el=>el.hasPointerCapture(window.dragId)),false)
  await control(p,'run').evaluate(button=>button.click())
  await state(p,'run')
  assert.equal(await input(),null)
  await send('touchEnd')

  // A fresh drag must use the playfield's new landscape coordinates.
  const box=await canvas.boundingBox()
  await send('touchStart',{id:2,x:box.x+box.width*.75,y:box.y+box.height/2})
  const next=await input()
  assert.ok(Math.abs(next.x-720)<1&&Math.abs(next.y-270)<1)
  await send('touchEnd')
  assert.equal(await input(),null)
})

test('backgrounding releases the drag and freezes the timer until manual resume',async t=>{
  const {p,send,input}=await drag(t)
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})))
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  assert.equal(await p.locator('#surface').evaluate(el=>el.hasPointerCapture(window.dragId)),false)
  const time=await p.innerText('#time')
  await p.clock.fastForward(30000)
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
  assert.equal(await p.getAttribute('#board','data-state'),'pause')
  assert.equal(await p.innerText('#time'),time)
  // Resume without sending a touchend that could mask a stale target.
  await control(p,'run').evaluate(el=>el.click())
  await state(p,'run')
  assert.equal(await input(),null)
  await send('touchEnd')
  await p.clock.runFor(1100)
  assert.ok(parseInt(await p.innerText('#time'),10)<parseInt(time,10))
})

test('landscape settings fit the safe area and controls stay clear of fireflies',async t=>{
  const p=await openPlayer(t,'wood')
  await p.setViewportSize(landscape)
  const session=await p.context().newCDPSession(p)
  const insets={top:0,left:44,right:44,bottom:21}
  await session.send('Emulation.setSafeAreaInsetsOverride',{insets})
  await control(p,'settings').tap()
  const sheet=p.locator('.playSettings')
  const {x,y,width,height}=await sheet.boundingBox()
  assert.ok(x>=insets.left && x+width<=landscape.width-insets.right)
  assert.ok(y>=insets.top && y+height<=landscape.height-insets.bottom)
  assert.ok(await sheet.evaluate(el=>el.scrollHeight<=el.clientHeight && el.scrollWidth<=el.clientWidth))
  await sheet.locator('[name=showFps]').tap()
  await sheet.locator('#playPrefs [data-a=cancel]').tap()
  await control(p,'run').tap()
  await p.locator('#fps').waitFor({state:'visible'})
  for(const safe of [insets,{}]){
    await session.send('Emulation.setSafeAreaInsetsOverride',{insets:safe})
    const overlaps=await p.evaluate(()=>{
      const problems=[]
      for(const dock of ['tl','tr','bl','br']){
        game.setDesign({...designDefaults,dock})
        const box=$('#surface').getBoundingClientRect()
        // Classic tap centers span y=100…470 with a 45-unit hit radius.
        const top=box.y+55*box.height/540, bottom=box.y+515*box.height/540
        for(const selector of ['.gameControls','.hud','#fps']){
          const r=$(selector).getBoundingClientRect()
          if(r.bottom>top+.1 && r.top<bottom-.1)problems.push([dock,selector])
        }
      }
      return problems
    })
    assert.deepEqual(overlaps,[])
  }
})

test('small phones can tap, pause, restart, rotate and exit without losing control targets',async t=>{
  const p=await openPlayer(t,'wood')
  const issues=[]
  async function check(...actions){
    for(const action of actions){
      const box=await control(p,action).boundingBox()
      const {width,height}=p.viewportSize()
      if(box.width<44||box.height<44||box.x<0||box.y<0||box.x+box.width>width||box.y+box.height>height)
        issues.push({action,width,height,box})
    }
  }
  for(const viewport of [portrait,landscape]){
    await p.setViewportSize(viewport)
    await state(p,'run')
    await check('pause','settings','exitGame')
    const box=await p.locator('#surface').boundingBox()
    await p.touchscreen.tap(box.x+box.width*290/960,box.y+box.height*280/540)
    await p.clock.runFor(34)
    assert.equal(await p.innerText('#score'),'1 / 12')
    await control(p,'pause').tap()
    await check('run','restart')
    await control(p,'restart').tap()
    await state(p,'run')
    assert.equal(await p.innerText('#score'),'0 / 12')
  }
  await control(p,'exitGame').tap()
  await p.locator('#playWindow').waitFor({state:'hidden'})
  assert.deepEqual(issues,[])
})
