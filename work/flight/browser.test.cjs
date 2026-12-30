'use strict'
const {test,before,after}=require('node:test')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const launch=require('../browser.cjs')
const url=pathToFileURL('outputs/ThinkBeyond-Flight.html').href
let browser
before(async()=>{browser=await launch()})
after(async()=>{await browser?.close()})

async function open(t,width=720,height=424,touch=false) {
  const p=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,locale:'zh-CN'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,140)))
  p.on('request',r=>{if(/^https?:/.test(r.url())) errors.push('network')})
  // Software rendering can queue the last paint behind a full four-player replay.
  p.setDefaultTimeout(30000)
  t.after(async()=>{
    await p.context().close()
    assert.deepEqual(errors,[])
  })
  await p.context().setOffline(true)
  // Deterministic display frames. Keep rendering and WASM intact, including
  // input edge handling on frames longer than a single simulation tick.
  await p.addInitScript(()=>{
    let frame,now=1000
    const raf=window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame=cb=>{
      if(cb.name!=='frame') return raf(cb)
      frame=cb
      return 1
    }
    window.advance=count=>{for(let i=0;i<count;i++) frame(now+=100)}
  })
  await p.goto(url)
  assert.equal(await p.isVisible('#error'),false)
  await tick(p)
  return p
}
const tick=(p,n=1)=>p.evaluate(n=>window.advance(n),n)
const snap=p=>p.evaluate(()=>state)
const press=async(p,key)=>{await p.keyboard.press(key);await tick(p)}
const hold=async(p,key,n)=>{
  await p.keyboard.down(key)
  await tick(p,n)
  await p.keyboard.up(key)
}
const click=async(p,s)=>{await p.locator(s).click({force:true});await tick(p)}

test('one pilot serves twice, dodges both storms, recovers power and lands offline',async t=>{
  const p=await open(t)
  await click(p,'#go')
  assert.equal((await snap(p)).phase,'ready')
  await press(p,'e')
  await tick(p,40)
  let f=await snap(p)
  assert.equal(f.phase,'cruise')
  const direction=f.safeSide===1?'d':'a'
  await hold(p,direction,14)
  await press(p,'3')
  await press(p,'e')
  assert.equal((await snap(p)).served,1)
  await tick(p,116)
  f=await snap(p)
  assert.equal(f.phase,'blackout')
  assert.equal(f.avoided,1)
  await press(p,'e')
  await press(p,'2')
  await press(p,'e')
  await hold(p,'w',14)
  await press(p,'e')
  f=await snap(p)
  assert.equal(f.cart.docked,true,JSON.stringify(f.cart))
  await press(p,'4')
  await press(p,'e')
  assert.equal((await snap(p)).repaired,true)
  await press(p,'1')
  await hold(p,direction==='a'?'d':'a',28)
  await tick(p,133)
  f=await snap(p)
  assert.equal(f.phase,'approach')
  assert.equal(f.avoided,2)
  await hold(p,direction,14)
  await hold(p,'w',54)
  await tick(p,13)
  f=await snap(p)
  assert.ok(f.canLand,JSON.stringify(f))
  await press(p,'e')
  assert.equal((await snap(p)).outcome,'won')
  await tick(p,20)
  assert.equal(await p.innerText('.stars'),'★★★')
  await click(p,'[data-action=begin]')
  assert.equal((await snap(p)).phase,'ready')
  assert.equal((await snap(p)).served,0)
})

test('crew, simultaneous inputs, transfers, pause, help and release',async t=>{
  const p=await open(t,1160,660)
  await click(p,'#sound')
  assert.equal(await p.getAttribute('#sound','aria-pressed'),'false')
  await click(p,'#how')
  assert.equal(await p.locator('#paper tbody tr').count(),4)
  await click(p,'[data-action=back]')
  for (const n of [2,3,4]){
    await click(p,'[data-size="'+n+'"]')
    await click(p,'#go')
    assert.equal(await p.locator('.pane').count(),n)
    await p.keyboard.press('e')
    await p.keyboard.press('Enter')
    await tick(p,3)
    assert.equal((await snap(p)).cart.brake,false)
    await press(p,'q')
    assert.deepEqual((await snap(p)).roles.slice(0,2),['cart','pilot'])
    if(n===4){
      await press(p,'u')
      assert.deepEqual((await snap(p)).roles,['cart','pilot','repair','service'])
      await press(p,'NumpadAdd')
      assert.deepEqual((await snap(p)).roles,['cart','pilot','service','repair'])
    }
    await press(p,'Space')
    const paused=await snap(p)
    await tick(p,5)
    assert.deepEqual(await snap(p),paused)
    await click(p,'[data-action=resume]')
    await tick(p,2)
    assert.ok((await snap(p)).time>paused.time)
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await click(p,'[data-action=menu]')
    assert.equal(await p.isVisible('#home'),true)
    assert.equal(await p.evaluate(()=>session===null),true)
  }
})

test('touch-only actions, landscape rotation, lost power and restart',async t=>{
  const p=await open(t,390,844,true)
  async function tap(selector) {
    await p.locator(selector).tap({force:true})
    await tick(p)
  }
  await tap('#go')
  await tap('[data-cmd=act]')
  await tick(p,33)
  await tap('[data-cmd="2"]')
  await tap('[data-cmd=act]')
  assert.equal((await snap(p)).served,1)
  await p.setViewportSize({width:720,height:360})
  await tick(p,144)
  assert.equal((await snap(p)).phase,'blackout')
  await tap('[data-cmd="3"]')
  await tap('[data-cmd=act]')
  assert.equal((await snap(p)).power,false)
  await tick(p,350)
  assert.equal((await snap(p)).failure,'power')
  assert.match(await p.innerText('dialog'),/备用电源耗尽/)
  await tap('[data-action=begin]')
  assert.equal((await snap(p)).hp,3)
})

test('four players complete the route using their own assigned jobs',async t=>{
  const p=await open(t,980,540)
  await click(p,'[data-size="4"]')
  await click(p,'#go')
  await press(p,'e')
  await tick(p,40)
  // P1 keeps turning while P3 serves the first order.
  const direction=(await snap(p)).safeSide===1?'d':'a'
  await p.keyboard.down(direction)
  await press(p,'o')
  await tick(p,13)
  await p.keyboard.up(direction)
  await tick(p,118)
  await press(p,'o')
  assert.equal((await snap(p)).served,2)
  // P2 pushes and brakes. P4 closes the switch.
  await press(p,'Enter')
  await hold(p,'ArrowUp',14)
  await press(p,'Enter')
  assert.equal((await snap(p)).cart.docked,true)
  await press(p,'Numpad0')
  assert.equal((await snap(p)).repaired,true)
  await hold(p,direction==='a'?'d':'a',28)
  await tick(p,134)
  await hold(p,direction,14)
  await hold(p,'w',53)
  await tick(p,15)
  await press(p,'e')
  const f=await snap(p)
  assert.deepEqual(f.roles,['pilot','cart','service','repair'])
  assert.equal(f.outcome,'won',JSON.stringify(f))
  assert.equal(f.hp,3)
  await tick(p,20)
  assert.match(await p.innerText('#paper',{timeout:90000}),/平安着陆/)
})

test('menu and split-screen controls fit small phones, tablets and desktops',async t=>{
  const p=await open(t,1280,720)
  for(const [width,height] of [[320,568],[390,844],[844,390],[820,1180],[960,540],[1280,720]]){
    await p.setViewportSize({width,height})
    const errors=await p.evaluate(()=>{
      const bad=[]
      function check(root,selector){
        const frame=root.getBoundingClientRect()
        const boxes=[...root.querySelectorAll(selector)].filter(e=>e.offsetWidth)
        for(const [i,node] of boxes.entries()){
          const r=node.getBoundingClientRect()
          if(r.x<frame.x-1 || r.y<frame.y-1 || r.right>frame.right+1 || r.bottom>frame.bottom+1)
            bad.push('outside '+node.className)
          for(const other of boxes.slice(i+1)){
            const s=other.getBoundingClientRect()
            if(Math.min(r.bottom,s.bottom)>Math.max(r.y,s.y)+1 &&
              Math.min(r.right,s.right)>Math.max(r.x,s.x)+1)
              bad.push(node.className+'/'+other.className)
          }
        }
      }
      menu()
      check(home,'.brand,.poster,.boarding,.quote,footer')
      for(const n of [1,2,3,4]){
        size=n
        begin()
        panes.forEach(pane=>{
          pane.update({...state,order:0,gateIn:9})
          check(pane,':scope>div:not(.feedback)')
        })
      }
      return bad
    })
    assert.deepEqual(errors,[],width+' × '+height+' '+errors.join(', '))
  }
})
