'use strict'
const {test,before,after} = require('node:test')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')
let browser
before(async()=>{browser=await launch()})
after(async()=>{await browser?.close()})

async function open(t,width=1280,height=720,mobile=false) {
  const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,100)))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
  t.after(async()=>{await p.context().close();assert.deepEqual(errors,[])})
  await p.context().setOffline(true)
  p.setDefaultTimeout(6000)
  // Control only animation timestamps. All state still comes from the
  // embedded WASM, with rendering and DOM keyboard listeners intact.
  await p.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window)
    let draw,time=10
    window.requestAnimationFrame=fn=>{
      if(fn.name!=='frame')return raf(fn)
      draw=fn
      return 1
    }
    window.advance=(n=1)=>{while(n-->0)draw(time+=1000/60)}
  })
  await p.goto(pathToFileURL('outputs/ThinkBeyond-Starfall.html').href)
  await tick(p)
  return p
}
const tick=(p,n=1)=>p.evaluate(n=>advance(n),n)
async function fits(p) {
  const issues=await p.evaluate(()=>{
    const buttons=[...document.querySelectorAll(panel.open?'dialog button':'button')].filter(b=>b.getBoundingClientRect().width)
    const failures=[]
    for (const b of buttons) {
      const r=b.getBoundingClientRect()
      if(r.x<-.5||r.y<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||b.clientWidth+2<b.scrollWidth)
        failures.push(b.id||b.textContent)
      if(!b.disabled && !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) failures.push('covered '+b.id)
    }
    return failures
  })
  assert.deepEqual(issues,[])
}
test('offline keyboard play, pause, revive, restart, exit, help and settings',async t=>{
  const p=await open(t)
  await fits(p)
  await p.click('#help')
  await fits(p)
  await p.keyboard.press('Escape')
  await p.click('#audio')
  await p.click('#levels')
  assert.equal(await p.locator('#chapters :disabled').count(),4)
  await p.locator('#chapters button').first().click()
  await p.keyboard.down('d')
  await p.keyboard.down('j')
  await tick(p,24)
  assert.ok(await p.evaluate(()=>state.hero.x>175 && state.coins===3 && state.hero.combo===2))
  await p.keyboard.up('d')
  await p.keyboard.up('j')
  await p.keyboard.press('Space')
  await tick(p,15)
  assert.ok(await p.evaluate(()=>state.hero.vy<0 && state.hero.y<330))
  await p.keyboard.press('w')
  await tick(p)
  assert.ok(await p.evaluate(()=>state.hero.vy<-610))
  await p.keyboard.press('Escape')
  await fits(p)
  const time=await p.evaluate(()=>state.ticks)
  await tick(p,20)
  assert.equal(await p.evaluate(()=>state.ticks),time)
  await p.getByText('重玩本关',{exact:true}).click()
  assert.ok(await p.evaluate(()=>state.ticks===0 && state.coins===0))
  await p.keyboard.down('d')
  await p.evaluate(()=>{for(let i=0;i<1600 && mode==='play';i++)advance()})
  await p.keyboard.up('d')
  assert.equal(await p.evaluate(()=>state.phase),'dead')
  await fits(p)
  await p.click('#options button:first-child')
  assert.equal(await p.evaluate(()=>state.hero.hp),6)
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await p.getByText('回到标题',{exact:true}).click()
  assert.equal(await p.evaluate(()=>game),null)
  await p.reload()
  assert.equal(await p.locator('#audio').getAttribute('aria-label'),'开启声音')
})
test('five guardians, 15 gems and stored chapter unlocks from keyboard events',async t=>{
  const p=await open(t,1152,648)
  await p.keyboard.press('Enter')
  for(let level=1;level<=5;level++) {
    const summary=await p.evaluate(()=>{
      const down=new Set()
      const set=(code,on)=>{
        if(down.has(code)===on)return
        if(on) down.add(code)
        else down.delete(code)
        window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}))
      }
      advance()
      let next=0
      for(let i=0;i<3000 && state.phase==='play';i++) {
        const h=state.hero
        let dx=1,jump=false,magic=false
        if(state.battle) {
          const d=state.enemies.at(-1).x-h.x
          dx=Math.abs(d)>85||d*h.face<0?Math.sign(d):0
          magic=h.energy===100 && Math.abs(d)<275 && !down.has('KeyK')
        } else if(!state.clear) {
          const crystal=state.objects.find(o=>o.kind==='gem')
          const floor=state.platforms.some(p=>p.x<=h.x+60 && p.x+p.w>=h.x+60 && !p.shelf)
          const spikes=state.objects.some(o=>o.kind==='spikes' && o.x>=h.x && o.x-h.x<114)
          if(crystal && crystal.x-h.x<218) {
            dx=Math.abs(crystal.x-h.x)<=14?0:Math.sign(crystal.x-h.x)
            jump=h.y>crystal.y+76 && (h.grounded||h.vy>-174)
          } else jump=(!floor||spikes)&&h.grounded || !floor&&h.vy>104
          magic=h.energy===100 && !down.has('KeyK') && state.enemies.some(e=>e.hp>0 && e.kind!=='boss' && e.x>=h.x && e.x-h.x<280)
        }
        jump=jump && i>=next
        if(jump)next=i+8
        set('KeyA',dx<0)
        set('KeyD',dx>0)
        set('KeyK',magic)
        set('KeyJ',true)
        set('Space',jump)
        advance()
      }
      for(const code of down)set(code,false)
      advance(35)
      return [mode,state.level,state.phase,state.gems,state.clear]
    })
    assert.deepEqual(summary,['result',level,'won',3,true])
    await fits(p)
    if(level!==5)await p.click('#options button:first-child')
  }
  assert.match(await p.textContent('#heading'),/夺回星冠/)
  await p.reload()
  await p.click('#levels')
  assert.equal(await p.locator('#chapters :disabled').count(),0)
  assert.match(await p.textContent('#details'),/15 \/ 15/)
  await p.locator('#chapters button').nth(3).click()
  assert.equal(await p.evaluate(()=>state.level),4)
})
test('touch, simultaneous run, jump and sword, rotate and cancel',async t=>{
  const p=await open(t,390,844,true)
  await fits(p)
  await p.tap('#start')
  await tick(p)
  await fits(p)
  const client=await p.context().newCDPSession(p)
  const points=await p.evaluate(()=>['right','jump','attack'].map((key,id)=>{
    const {x,y,width,height}=document.querySelector('[data-key='+key+']').getBoundingClientRect()
    return {x:x+width/2,y:y+height/2,id:id+1}
  }))
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points})
  await tick(p,13)
  assert.ok(await p.evaluate(()=>state.hero.x>130 && state.hero.y<350 && state.hero.slash>0))
  await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
  await tick(p,12)
  assert.ok(await p.evaluate(()=>state.hero.vx===0 && touches.size===0))
  for(const [width,height] of [[844,390],[640,360],[320,568],[768,1024],[915,412]]) {
    await p.setViewportSize({width,height})
    await p.waitForFunction(()=>screenArt.width===Math.max(380,Math.round(270*innerWidth/innerHeight)))
    await tick(p)
    await fits(p)
  }
  await p.tap('#pause')
  await fits(p)
  await p.getByText('回到标题',{exact:true}).tap()
  for(const [width,height] of [[568,320],[320,568],[912,600],[1024,768]]) {
    await p.setViewportSize({width,height})
    await tick(p)
    await fits(p)
    for(const id of ['levels','help']) {
      await p.tap('#'+id)
      await fits(p)
      await p.tap('#close')
    }
  }
})
