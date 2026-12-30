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
  p.setDefaultTimeout(4500)
  // Control timestamps, leaving the browser events and the WASM simulation intact.
  await p.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window)
    let render,time=10
    window.requestAnimationFrame=fn=>{
      if(fn.name!=='frame')return raf(fn)
      render=fn
      return 1
    }
    window.advance=(n=1)=>{while(n-->0)render(time+=1000/60)}
  })
  await p.goto(pathToFileURL('outputs/ThinkBeyond-Chick.html').href)
  await p.evaluate(()=>Promise.all([...pilots,...food].map(img=>img.decode())))
  return p
}
async function fits(p){
  assert.deepEqual(await p.evaluate(()=>{
    const issues=[]
    for(const b of document.querySelectorAll(panel.open?'dialog button':'button')){
      const r=b.getBoundingClientRect()
      if(!r.width)continue
      if(r.x<-.5||r.y<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||
        b.scrollWidth>b.clientWidth+2||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))){
        issues.push(b.id||b.textContent)
      }
    }
    return issues
  }),[])
}
test('offline hangar, keyboard and drag, focus loss, release and settings persistence',async t=>{
  const p=await open(t)
  await fits(p)
  await p.click('#audio')
  await p.click('#next')
  assert.equal(await p.textContent('#modelName'),'乌鸡鲅鱼')
  await p.click('#help')
  await fits(p)
  await p.keyboard.press('Escape')
  await p.click('#start')
  await p.keyboard.down('ArrowRight')
  await p.evaluate(()=>advance(10))
  await p.keyboard.up('ArrowRight')
  assert.ok(await p.evaluate(()=>state.plane.x>294&&state.plane.hull===1&&state.shots.length>0))
  await p.mouse.move(650,395);await p.mouse.down()
  await p.mouse.move(530,330);await p.evaluate(()=>advance(12));await p.mouse.up()
  assert.ok(await p.evaluate(()=>state.plane.x<200&&state.plane.y<640))
  await p.keyboard.press('Escape')
  await fits(p)
  assert.equal(await p.evaluate(()=>{const t=state.tick;advance(30);return mode==='pause'&&state.tick===t}),true)
  await p.keyboard.press('Escape')
  await p.evaluate(()=>advance(10))
  assert.equal(await p.evaluate(()=>mode),'play')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await p.getByText('返回机库',{exact:true}).click()
  assert.ok(await p.evaluate(()=>mode==='home'&&game===null))
  await p.reload()
  assert.equal(await p.textContent('#modelName'),'乌鸡鲅鱼')
  assert.equal(await p.getAttribute('#audio','aria-label'),'打开音效')
})
test('portrait touch flight, pause and compact viewports',async t=>{
  const p=await open(t,390,844,true)
  for(const [width,height] of [[320,568],[360,800],[768,1024],[844,390],[568,320],[390,844]]) {
    await p.setViewportSize({width,height})
    await fits(p)
    await p.tap('#help')
    await fits(p)
    await p.tap('#close')
  }
  await p.tap('#prev');await p.tap('#start')
  await fits(p)
  const cdp=await p.context().newCDPSession(p)
  const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
  await touch('touchStart',[{x:135,y:530}])
  await touch('touchMove',[{x:208,y:458}])
  await p.evaluate(()=>advance(14))
  await touch('touchEnd',[])
  assert.ok(await p.evaluate(()=>state.plane.x>320&&state.plane.y<594&&state.plane.hull===2))
  await p.tap('#pause')
  assert.equal(await p.evaluate(()=>mode),'pause')
  await fits(p)
  await p.getByText('继续飞',{exact:true}).tap()
  assert.equal(await p.evaluate(()=>mode),'play')
})
test('actual defeat, one continuation, charged special, settlement and clean retry',async t=>{
  const p=await open(t,375,667,true)
  await p.tap('#start')
  const lose=()=>p.evaluate(()=>{
    for(let i=0;i<5000&&state.phase!=='lost';i++)state=game.step(0.05)
    advance()
    return mode
  })
  assert.equal(await lose(),'result')
  await fits(p)
  await p.locator('#choices button').first().tap()
  assert.ok(await p.evaluate(()=>state.revived&&state.plane.hp===3))
  const cdp=await p.context().newCDPSession(p)
  const r=await p.locator('#burst').boundingBox()
  const finger={x:100,y:480,id:1}
  const thumb={x:r.x+r.width/2,y:r.y+r.height/2,id:2}
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  await touch('touchStart',[finger])
  await touch('touchStart',[finger,thumb])
  await touch('touchEnd',[thumb])
  await touch('touchEnd',[])
  assert.ok(await p.evaluate(()=>{advance(5);return state.plane.blast>0&&!state.bullets.length}))
  assert.equal(await lose(),'result')
  assert.equal(await p.locator('#choices button').count(),2)
  await p.getByText('重新起飞',{exact:true}).tap()
  assert.ok(await p.evaluate(()=>state.plane.hp===5&&!state.revived&&state.tick===0&&state.score===0))
  await p.reload()
  assert.ok(Number(await p.textContent('#high'))>0)
})
test('embedded game reaches all three bosses and victory with guided flight',async t=>{
  const p=await open(t)
  await p.click('#prev')
  await p.click('#start')
  const result=await p.evaluate(()=>{
    const stages=new Set()
    for(let i=0;i<14500;i++){
      if(state.phase==='won')break
      if(state.phase==='lost'){
        if(state.revived)break
        state=game.revive()
      }
      const e=state.enemies.filter(t=>t.y<625).sort((a,b)=>b.y-a.y)[0]
      let x=e?.x??240
      if(e?.kind>=4){
        if(!stages.has(e.kind)){paint(state,1);stages.add(e.kind)}
        x+=Math.cos(e.age/54)*53
      }
      const prize=state.prizes.find(t=>t.y>420&&t.y<710)
      if(prize)x=prize.x
      let best=Infinity,chosen=0
      for(let d=30;d<455;d+=12){
        const danger=state.bullets.some(b=>{
          for(let j=0;j<8;j++){
            if((b.x+b.vx*j-d)**2+(b.y+b.vy*j-664)**2<=576)return true
          }
        })
        const cost=Math.trunc(Math.abs(d-x))+Math.trunc(Math.abs(d-state.plane.x)*.45)+(danger?300:0)
        if(cost<best){best=cost;chosen=d}
      }
      state=game.step(1/60,{goal:[chosen,664],boom:state.plane.charge===100})
    }
    advance()
    return [[...stages],state.phase,mode,game===null]
  })
  assert.deepEqual(result,[[4,5,6],'won','result',true])
  await fits(p)
  await p.getByText('返回机库',{exact:true}).click()
  assert.ok(Number(await p.textContent('#high'))>=30000)
})
