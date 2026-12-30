'use strict'
const {test, before, after} = require('node:test')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')
let browser
before(async () => { browser = await launch() })
after(async () => { await browser?.close() })

async function open(t, width = 1280, height = 720, mobile = false) {
  const p = await browser.newPage({viewport:{width,height}, locale:'zh-CN', isMobile:mobile, hasTouch:mobile})
  const problems = []
  p.on('pageerror',e=>problems.push(e.message.slice(0,100)))
  p.on('request',r=>{ if (/^https?:/.test(r.url())) problems.push('unexpected network request') })
  t.after(async () => {
    await p.context().close()
    assert.deepEqual(problems,[])
  })
  await p.context().setOffline(true)
  p.setDefaultTimeout(5000)
  await p.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window)
    let render, now=100
    window.requestAnimationFrame=callback=>{
      if(callback.name!=='frame')return raf(callback)
      render=callback
      return 1
    }
    window.tick=(n=1)=>{while(n-->0)render(now+=50)}
  })
  await p.goto(pathToFileURL('outputs/ThinkBeyond-Capy.html').href)
  await tick(p)
  return p
}
const tick=(p,n=1)=>p.evaluate(n=>tick(n),n)
const snap=p=>p.evaluate(()=>state)
const click=(p,id)=>p.locator('#'+id).click({force:true})
async function pull(p,x,y) {
  await p.mouse.move(236,423)
  await p.mouse.down()
  await p.mouse.move(236+x,423+y,{steps:3})
  await tick(p)
  await p.mouse.up()
}
async function settle(p) {
  await p.evaluate(()=>{
    for(let n=0;n<125 && (state.phase==='flying'||endTimer>0);n++)tick()
  })
}
async function layout(p) {
  const issues=await p.evaluate(()=>[...document.querySelectorAll('button,nav,dialog,#logo,.sheet,#mobile')].flatMap(el=>{
    const r=el.getBoundingClientRect()
    if(!r.width)return []
    if(r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
      (el.id!=='skill' && el.tagName==='BUTTON' && el.scrollWidth>el.clientWidth+2))
      return [[innerWidth,innerHeight,el.id||el.tagName,r.left,r.top,r.right,r.bottom]]
    return []
  }))
  assert.deepEqual(issues,[])
}

test('mouse campaign, all skills, stars on reload and a second lap offline', async t=>{
  const p=await open(t)
  await p.evaluate(()=>awards(3))
  const cut=await p.evaluate(()=>['logo','target','avatar','award'].filter(id=>{
    const canvas=document.getElementById(id), {width:w,height:h}=canvas
    const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data
    const visible=(x,y)=>pixels[(y*w+x)*4+3]>32
    for(let x=0;x<w;x++)if(visible(x,0)||visible(x,h-1))return true
    for(let y=0;y<h;y++)if(visible(0,y)||visible(w-1,y))return true
    return !pixels.some((n,i)=>i%4===3 && n>32)
  }))
  assert.deepEqual(cut,[])
  const plans=[[[75]],[[20,5]],[[26,12]],[[45]],[[55]],[[40],[65]]]
  for(const [idx,shots] of plans.entries()){
    assert.equal((await snap(p)).level,idx+1)
    for(const [y,skill] of shots){
      await pull(p,-120,y)
      assert.equal((await snap(p)).phase,'flying')
      if(skill){
        await tick(p,skill)
        await p.mouse.click(600,365)
        assert.equal((await snap(p)).skill,false)
      }
      await settle(p)
    }
    const s=await snap(p)
    assert.equal(s.phase,'won','stage '+s.level)
    assert.equal(s.stars,3)
    assert.equal(s.remaining,0)
    await layout(p)
    await click(p,'go')
  }
  assert.equal((await snap(p)).level,1)
  await p.reload()
  await tick(p)
  await click(p,'levels')
  assert.deepEqual(await p.locator('#map span').allTextContents(),Array(6).fill('★★★'))
  await p.locator('#map button').nth(2).click()
  assert.equal((await snap(p)).level,3)
})

test('cancel, keyboard, blur, restart, last shot loss and recovery',async t=>{
  const p=await open(t)
  await layout(p)
  await click(p,'sound')
  assert.equal(await p.getAttribute('#sound','aria-label'),'开启音效')
  await pull(p,0,3)
  assert.equal((await snap(p)).shots,0)
  await p.keyboard.press('ArrowUp')
  await tick(p)
  assert.equal(await p.getAttribute('#game','data-phase'),'aiming')
  await p.keyboard.press('Escape')
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('Space')
  await tick(p,5)
  await p.keyboard.press('Space')
  assert.equal((await snap(p)).skill,false)
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  const paused=await snap(p)
  await tick(p,40)
  assert.equal(await p.getAttribute('#menu','data-page'),'guide')
  assert.deepEqual(await snap(p),paused)
  await click(p,'go')
  await tick(p,2)
  assert.notDeepEqual(await snap(p),paused)
  await click(p,'restart')
  for(let i=0;i<3;i++){
    await pull(p,-30,0)
    await settle(p)
  }
  assert.equal((await snap(p)).phase,'lost')
  await click(p,'go')
  assert.equal((await snap(p)).shots,0)
  assert.equal((await snap(p)).remaining,3)
})

test('real touch drag, rotation, pointer cancellation and responsive menus',async t=>{
  const p=await open(t,390,844,true)
  const client=await p.context().newCDPSession(p)
  const touch=(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x,y,id:1}]})
  await touch('touchStart',252,690)
  await touch('touchMove',176,738)
  await tick(p)
  assert.equal(await p.getAttribute('#game','data-phase'),'aiming')
  await touch('touchCancel')
  assert.equal((await snap(p)).shots,0)
  await touch('touchStart',252,690)
  await touch('touchMove',172,740)
  await touch('touchEnd')
  await settle(p)
  assert.equal((await snap(p)).phase,'won')
  await click(p,'retry')
  for(const [width,height] of [[390,844],[320,568],[844,390],[667,375],[568,320],[1024,768],[1920,1080]]){
    await p.setViewportSize({width,height})
    await tick(p)
    await layout(p)
    await click(p,'pause')
    await layout(p)
    await click(p,'select')
    await layout(p)
    await click(p,'dismiss')
  }
})
