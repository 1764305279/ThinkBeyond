'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {openAndroid,openPC}=require('./test-clients.cjs')
const launchBrowser=require('./browser.cjs')
const portrait={width:390,height:844}
const landscape={width:844,height:390}
let browser
test.before(async()=>{browser=await launchBrowser()})
test.after(()=>browser?.close())

async function play(t,id='sky'){
 const p=await browser.newPage({viewport:portrait,hasTouch:true,isMobile:true,reducedMotion:'reduce',locale:'zh-CN'})
 t.after(()=>p.context().close())
 p.setDefaultTimeout(6500)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 t.after(()=>assert.deepEqual(errors,[]))
 await p.context().setOffline(true)
 await p.clock.install({time:new Date(0)})
 await p.clock.pauseAt(new Date(60000))
 await openAndroid(p)
 await p.locator('[data-a=play][data-id='+id+']').tap()
 await p.locator('#board [data-a=run]').tap()
 await p.waitForSelector('#board[data-state=run]')
 // Read the player position returned by the real WASM engine.
 await p.evaluate(()=>{
  const decode=TextDecoder.prototype.decode
  TextDecoder.prototype.decode=function(...args){
   const output=decode.apply(this,args)
   if(output.includes('"player"'))window.pos=JSON.parse(output).player
   return output
  }
 })
 const cdp=await p.context().newCDPSession(p)
 const key=k=>p.locator('.touchPad [data-key='+k+']')
 const point=async(k,id=1)=>{
  const r=await key(k).boundingBox()
  return {id,x:r.x+r.width/2,y:r.y+r.height/2}
 }
 const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 const advance=async(ms=100)=>{
  await p.clock.runFor(ms)
  return p.evaluate(()=>window.pos)
 }
 return {p,cdp,key,point,send,advance}
}

test('two thumbs steer and change speed, slide diagonally, release independently and clear on pause',async t=>{
 const {p,key,point,send,advance}=await play(t)
 const right=await point('right'),a=await point('boost',2),up=await point('up')
 const start=await advance()
 await send('touchStart',right)
 const normal=await advance()
 assert.ok(normal.x>start.x)
 await send('touchStart',right,a)
 assert.equal(await key('boost').getAttribute('aria-pressed'),'true')
 const fast=await advance()
 assert.ok(fast.x-normal.x>normal.x-start.x)
 await send('touchEnd',a)
 assert.equal(await key('right').getAttribute('aria-pressed'),'true')
 assert.equal(await key('boost').getAttribute('aria-pressed'),'false')
 await send('touchMove',{...right,y:up.y})
 await p.waitForSelector('.touchPad [data-key=up][aria-pressed=true]')
 const diagonal=await advance()
 assert.ok(diagonal.y<fast.y&&diagonal.x>fast.x)
 await send('touchMove',up)
 await p.waitForSelector('.touchPad [data-key=right][aria-pressed=false]')
 const vertical=await advance()
 assert.equal(vertical.x,diagonal.x)
 assert.ok(vertical.y<diagonal.y)
 await send('touchCancel')
 await p.waitForSelector('#board[data-state=pause]')
 assert.equal(await p.locator('.touchPad [aria-pressed=true]').count(),0)
 await p.locator('#board [data-a=run]').tap()
 assert.deepEqual(await advance(),vertical)
 await key('left').tap()
 const nudge=await advance()
 assert.ok(nudge.x<vertical.x)
 assert.deepEqual(await advance(),nudge)
 await send('touchStart',right)
 await p.setViewportSize(landscape)
 await p.waitForSelector('#board[data-state=pause]')
 await send('touchEnd')
 assert.equal(await p.locator('.touchPad [aria-pressed=true]').count(),0)
})

test('settings follow the release unless overridden locally, can swap or hide controls, and reset',async t=>{
 const {p}=await play(t,'neon')
 const pad=p.locator('.touchPad')
 const settings=async()=>{
  await p.locator('#board [data-a=settings]').tap()
  await p.locator('.prefsTabs button').last().tap()
 }
 const resume=async()=>{
  await p.locator('#playPrefs [data-a=cancel]').tap()
  await p.locator('#board [data-a=run]').tap()
 }
 await p.evaluate(()=>game.setDesign({pad:'pixel'}))
 assert.equal(await pad.getAttribute('data-pad'),'pixel')
 await settings()
 await p.selectOption('#playPrefs [name=padSide]','right')
 await p.selectOption('#playPrefs [name=padStyle]','glass')
 assert.equal(await p.locator('#playPrefs .padSample').getAttribute('data-pad'),'glass')
 await resume()
 assert.equal(await pad.getAttribute('data-pad'),'glass')
 assert.ok((await pad.locator('.directions').boundingBox()).x>(await pad.locator('.padActions').boundingBox()).x)
 assert.equal(await p.evaluate(()=>readPlayerSettings().padSide),'right')
 assert.equal(await p.evaluate(()=>gameDesign({pad:'unknown'}).pad),'arcade')
 await settings()
 await p.selectOption('#playPrefs [name=padSide]','off')
 await resume()
 assert.equal(await pad.isVisible(),false)
 await settings()
 await p.locator('[data-a=resetPrefs]').tap()
 await resume()
 assert.equal(await pad.getAttribute('data-side'),'left')
 assert.equal(await pad.getAttribute('data-pad'),'pixel')
 assert.ok(await pad.isVisible())
})

test('controls overlay the unchanged playfield and stay clear of the HUD and toolbars',async t=>{
 const {p,cdp}=await play(t)
 for(const [width,height,left=0,bottom=0] of [[320,568],[390,844],[844,390,44,21],[568,320,44,21],[640,360],[768,1024],[480,360],[740,360],[568,320],[844,390]]){
  await p.setViewportSize({width,height})
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,right:left,bottom,left}})
  const issues=await p.evaluate(()=>{
   const issues=[]
   const rect=s=>document.querySelector(s).getBoundingClientRect()
   const overlap=(a,b)=>a.left<b.right-.5&&b.left<a.right-.5&&a.top<b.bottom-.5&&b.top<a.bottom-.5
   const panel=document.querySelector('.touchPad')
   for(const dock of ['tl','tr','bl','br']){
    playerSettings.padSide='off'
    game.setDesign({dock})
    const original=rect('#surface')
    if(!panel.hidden||!original.width||Math.abs(original.width/original.height-16/9)>.01)issues.push([dock,'arena'])
    for(const side of ['left','right']){
     playerSettings.padSide=side
     game.setDesign({dock})
     const board=rect('#board'),arena=rect('#surface')
     if(['x','y','width','height'].some(k=>Math.abs(arena[k]-original[k])>.01))issues.push([dock,side,'shifted'])
     const keys=[...panel.querySelectorAll('button')]
     if(keys.length!==6||panel.hidden)issues.push('missing controls')
     if(document.elementFromPoint(arena.x+arena.width/2,arena.y+arena.height/2)!==document.querySelector('#surface'))issues.push([dock,'blocked center'])
     for(const el of keys){
      const k=el.getBoundingClientRect()
      if(k.width<43.9||k.height<43.9||k.left<board.left-.5||k.top<board.top-.5||k.right>board.right+.5||k.bottom>board.bottom+.5||
       [rect('.gameControls'),rect('.hud')].some(r=>overlap(k,r))||
       document.elementFromPoint(k.x+k.width/2,k.y+k.height/2)?.closest('button')!==el)issues.push([dock,side,el.dataset.key,k.x,k.y])
     }
    }
   }
   return issues
  })
  assert.deepEqual(issues,[],width+'×'+height+' '+JSON.stringify(issues.slice(0,3)))
 }
})

test('tap targets and mouse-only play remain unobstructed',async t=>{
 const {p}=await play(t,'wood')
 assert.equal(await p.locator('.touchPad').count(),0)
 const pc=await browser.newPage()
 t.after(()=>pc.context().close())
 await openPC(pc)
 await pc.evaluate(()=>{chosen='sky';screen='player';render()})
 await pc.waitForSelector('#board')
 assert.equal(await pc.locator('.touchPad').count(),0)
})
