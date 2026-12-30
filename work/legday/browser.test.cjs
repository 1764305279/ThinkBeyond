'use strict'
const {before,after,test}=require('node:test')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const launch=require('../browser.cjs')
let browser
before(async()=>{browser=await launch()})
after(async()=>{await browser?.close()})

async function open(t,width=1280,height=720,mobile=false) {
  const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,120)))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('External request')})
  t.after(async()=>{await p.context().close();assert.deepEqual(errors,[])})
  p.setDefaultTimeout(5000)
  await p.context().setOffline(true)
  // Control the browser clock, never the simulated position or inventory.
  await p.addInitScript(()=>{
    const native=requestAnimationFrame.bind(window)
    let draw,clock=100
    window.requestAnimationFrame=callback=>{
      if(callback.name!=='frame')return native(callback)
      draw=callback
      return 1
    }
    window.advance=(n=1,ms=50)=>{while(n-->0)draw(clock+=ms)}
    Math.random=()=>.42
  })
  await p.goto(pathToFileURL('outputs/ThinkBeyond-LegDay.html').href)
  await tick(p)
  return p
}
const tick=(p,n=1)=>p.evaluate(count=>advance(count),n)
async function fits(p) {
  // Viewport metrics change before the browser delivers its resize event.
  await p.waitForFunction(()=>Math.abs(layout.w*layout.scale-innerWidth)<.1&&
    Math.abs(layout.h*layout.scale-innerHeight)<.1)
  const problems=await p.evaluate(()=>{
    const buttons=document.querySelectorAll(panel.open?'dialog button':'button')
    return [...buttons].filter(b=>{
      const r=b.getBoundingClientRect()
      return r.width&&(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||
        b.scrollWidth>b.clientWidth+2||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
    }).map(b=>b.id)
  })
  assert.deepEqual(problems,[])
}

test('offline selection, keyboard play, pause, retry, loss and saved best', async t=>{
  const p=await open(t)
  await fits(p)
  await p.click('#help')
  await fits(p)
  await p.keyboard.press('Escape')
  await p.click('#sound')
  await p.click('#prev')
  assert.equal(await p.textContent('#name'),'脆皮炸鸡')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Space')
  await tick(p,5)
  await fits(p)
  await p.keyboard.press('Space')
  await tick(p,6)
  assert.ok(await p.evaluate(()=>state.jumps===1&&state.height>100))
  await p.keyboard.press('ArrowUp')
  await tick(p,7)
  assert.ok(await p.evaluate(()=>state.jumps===2&&state.height>200))
  await p.keyboard.press('ArrowDown')
  await tick(p,6)
  assert.ok(await p.evaluate(()=>state.sliding&&state.height===0))
  await p.keyboard.press('p')
  const paused=await p.evaluate(()=>state)
  await tick(p,20)
  assert.deepEqual(await p.evaluate(()=>state),paused)
  await fits(p)
  await p.keyboard.press('p')
  await tick(p,5)
  assert.ok(await p.evaluate(x=>state.distance>x,paused.distance))
  await p.evaluate(()=>dispatchEvent(new Event('blur')))
  await p.click('#retry')
  assert.ok(await p.evaluate(()=>state.distance===0&&state.health===3))
  await tick(p,188)
  assert.equal(await p.evaluate(()=>mode),'result')
  await fits(p)
  const record=await p.evaluate(()=>best)
  assert.ok(record>130)
  await p.click('#accept')
  assert.ok(await p.evaluate(()=>mode==='play'&&state.eggs===0))
  await p.click('#pause')
  await p.click('#home')
  await p.click('#next')
  await p.reload()
  assert.equal(await p.textContent('#best'),record+' m')
  assert.equal(await p.textContent('#name'),'乌鸡鲅鱼')
  assert.equal(await p.getAttribute('#sound','aria-label'),'打开音效')
})

test('input replay clears the tutorial, dashes and enters the night market',async t=>{
  const p=await open(t,960,540)
  await p.click('#sound')
  await p.click('#start')
  const result=await p.evaluate(()=>{
    const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code}))
    const tap=code=>{key('keydown',code);key('keyup',code)}
    const zones=new Set(),seen=new Set()
    let acted=0, boosts=0, slide=false
    for(let i=0;i<950&&mode==='play';i++){
      const o=state.objects.find(o=>o.half>0&&!o.passed)
      if(o){
        const dt=o.x/state.speed
        const duck=o.kind==='sign'&&dt<.5
        if(slide!==duck)key(duck?'keydown':'keyup','ArrowDown')
        slide=duck
        if(o.kind!=='sign'&&(
          (o.id!==acted&&dt<(o.kind==='stack'?.65:.39))||
          (o.kind==='stack'&&dt<.33&&state.jumps===1)
        )){
          tap('Space')
          acted=o.id
        }
        seen.add(o.kind)
      }
      const was=state.boost>0
      advance()
      zones.add(district(state))
      if(!was&&state.boost>0)boosts++
      if(zones.size===3)break
    }
    return {zones:zones.size, kinds:seen.size,boosts,health:state.health,eggs:state.eggs,score:state.score}
  })
  assert.equal(result.health,3,JSON.stringify(result))
  assert.equal(result.kinds,4)
  assert.equal(result.zones,3)
  assert.ok(result.boosts>1&&result.eggs>80&&result.score>2000)
})

test('mobile touch presses, simultaneous controls, rotation and compact dialogs',async t=>{
  const p=await open(t,390,844,true)
  for(const [width,height] of [[320,568],[640,360],[1024,768],[390,844]]){
    await p.setViewportSize({width,height})
    await fits(p)
  }
  await p.tap('#next')
  await p.tap('#start')
  await tick(p,5)
  await fits(p)
  await p.tap('#jump')
  await tick(p,6)
  await p.touchscreen.tap(175,170)
  await tick(p,5)
  assert.ok(await p.evaluate(()=>state.jumps===2&&state.height>180))
  await p.tap('#slide')
  await tick(p,7)
  assert.ok(await p.evaluate(()=>state.sliding))
  await p.setViewportSize({width:844,height:390})
  await fits(p)
  const session=await p.context().newCDPSession(p)
  const points=await p.evaluate(()=>['slide','jump'].map((name,id)=>{
    const r=document.getElementById(name).getBoundingClientRect()
    return {id,x:r.x+r.width/2,y:r.y+r.height/2}
  }))
  const send=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  await send('touchStart',points)
  await tick(p,2)
  assert.ok(await p.evaluate(()=>state.height>0&&slides.size===1&&jumps.size===1))
  await send('touchEnd',[])
  assert.ok(await p.evaluate(()=>!slides.size&&!jumps.size))
  await p.tap('#pause')
  await fits(p)
  await p.tap('#home')
  await p.tap('#help')
  await fits(p)
  await p.tap('#accept')
  await p.tap('#start')
  await tick(p,151)
  assert.equal(await p.evaluate(()=>mode),'result')
  await fits(p)
})

test('disabled local storage still permits a complete round',async t=>{
  const p=await open(t,812,375,true)
  await p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}}))
  await p.reload()
  await p.tap('#start')
  await tick(p,180)
  assert.equal(await p.evaluate(()=>mode),'result')
  await p.tap('#home')
  await fits(p)
})
