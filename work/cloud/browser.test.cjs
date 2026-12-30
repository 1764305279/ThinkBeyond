'use strict'
const {test,before,after}=require('node:test')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const launch=require('../browser.cjs')
let browser
before(async()=>{browser=await launch()})
after(async()=>{await browser?.close()})
async function open(t,mobile=false){
  const p=await browser.newPage({isMobile:mobile,hasTouch:mobile,viewport:{width:960,height:540}})
  const issues=[]
  p.on('pageerror',e=>issues.push(e.message.slice(0,100)))
  p.on('request',r=>{if(/^https?:/.test(r.url()))issues.push('network request')})
  t.after(async()=>{await p.context().close();assert.deepEqual(issues,[])})
  await p.context().setOffline(true)
  p.setDefaultTimeout(4500)
  await p.addInitScript(()=>{
    const real=requestAnimationFrame
    let draw,now=0
    window.requestAnimationFrame=fn=>{
      if(fn.name!=='frame')return real.call(window,fn)
      draw=fn
      return 1
    }
    window.tick=(n=1)=>{while(n-->0)draw(now+=50)}
  })
  await p.goto(pathToFileURL('outputs/ThinkBeyond-Cloud.html').href)
  await p.evaluate(()=>tick())
  return p
}
const get=p=>p.evaluate(()=>({mode,state}))
const tick=(p,n=1)=>p.evaluate(n=>tick(n),n)
async function layout(p){
  const errors=await p.evaluate(()=>[...document.querySelectorAll('button,canvas,#panel')].flatMap(el=>{
    const r=el.getBoundingClientRect()
    if(!r.width)return []
    if(r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
       el.scrollWidth>el.clientWidth+3||el.scrollHeight>el.clientHeight+3)return [[el.id||el.tagName,r.x,r.y,r.width,r.height,innerWidth,innerHeight]]
    return []
  }))
  assert.deepEqual(errors,[])
}
test('offline keyboard staff, pause, technique list, defeat and a fresh start',async t=>{
  const p=await open(t)
  await p.click('#learn');await layout(p)
  await p.keyboard.press('Escape')
  await p.click('#start')
  await p.keyboard.down('d')
  await p.keyboard.down('j')
  await tick(p,26)
  const first=await get(p)
  assert.ok(first.state.hero.x>200 && first.state.best>0)
  await p.keyboard.press('Escape')
  await p.keyboard.up('j')
  await p.keyboard.up('d')
  await tick(p,8)
  assert.equal((await get(p)).mode,'pause')
  assert.deepEqual((await get(p)).state,first.state)
  await p.click('[data-cmd=rules]')
  await p.keyboard.press('Escape')
  await p.click('[data-cmd=retry]')
  await p.evaluate(()=>{for(let i=0;i<1200 && mode!=='lost';i++)advance(.05);paintFrame()})
  assert.equal((await get(p)).mode,'lost')
  await p.click('[data-cmd=retry]')
  assert.equal((await get(p)).state.hero.hp,120)
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert.equal((await get(p)).mode,'pause')
})
test('real embedded combat, blessing, right gate, victory, reload and ordeal unlock',async t=>{
  const p=await open(t)
  await p.click('#select')
  assert.ok(await p.locator('[data-stage="2"]').isDisabled())
  await p.click('[data-stage="1"]')
  for(let level=1;level<=3;level++){
    for(let room=1;room<=3;room++){
      // Drive only movement and skill keys. The WASM engine runs every tick.
      const r=await p.evaluate(room=>{
        const press=(code,down)=>document.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
        for(let n=0;n<6000 && mode==='fight';n++){
          const h=state.hero
          const targets=state.foes.filter(f=>f.hp).sort((a,b)=>Math.abs(a.x-h.x)-Math.abs(b.x-h.x))
          const dx=targets.length?targets[0].x-h.x:500
          const keys=state.phase==='travel'?['KeyD']:['KeyJ',Math.abs(dx)<110?'KeyU':'KeyI']
          if(targets.length&&Math.abs(dx)>75)keys.push(dx<0?'KeyA':'KeyD')
          if(targets.some(f=>f.mode!=='idle' && f.timer===6))keys.push('KeyL')
          if(h.fury===100)keys.push('KeyO')
          for(const key of keys)press(key,true)
          advance(1/60)
          for(const key of keys)press(key,false)
          if(state.room===room && n%70===0)paintFrame()
        }
        tick(16)
        return [mode,state.room,state.level]
      },room)
      assert.deepEqual(r,[room===3?'won':'blessing',room,level])
      await layout(p)
      if(room<3)await p.click('[data-pick="0"]')
    }
    if(level<3)await p.click('[data-cmd=next]')
  }
  await p.reload()
  await tick(p)
  await p.click('#select')
  await p.click('[data-cmd=toggle]')
  await p.click('[data-stage="3"]')
  assert.ok((await get(p)).state.ordeal)
})
test('multi-touch, release and rotation across home, combat and pause',async t=>{
  const p=await open(t,true)
  const client=await p.context().newCDPSession(p)
  const touch=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints})
  for(const [width,height] of [[390,844],[320,568],[844,390],[667,375],[768,768]]){
    await p.setViewportSize({width,height})
    await layout(p)
    await p.tap('#learn')
    await layout(p)
    await p.tap('[data-cmd=back]')
  }
  await p.tap('#start')
  await layout(p)
  const fingers=await p.evaluate(()=>[2,8,4].map((n,id)=>{
    const r=document.querySelector('[data-key="'+n+'"]').getBoundingClientRect()
    return {id,x:r.left+r.width/2,y:r.top+r.height/2}
  }))
  await touch('touchStart',fingers)
  await tick(p,5)
  const {state:s}=await get(p)
  assert.ok(s.hero.x>148 && s.hero.y<408 && s.hero.action>0)
  await touch('touchEnd',[])
  await tick(p,10)
  assert.equal(await p.evaluate(()=>held.size),0)
  await p.setViewportSize({width:390,height:844})
  await layout(p)
  await p.tap('#pause')
  await layout(p)
  await p.tap('[data-cmd=home]')
  assert.equal((await get(p)).mode,'home')
})
