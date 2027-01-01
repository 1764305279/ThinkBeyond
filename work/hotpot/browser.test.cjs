'use strict'
const {test, before, after} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')
const runRoute = require('./routes.cjs')
const file = resolve(__dirname, '../../outputs/ThinkBeyond-Hotpot.html')
const html = readFileSync(file, 'utf8')
const wasm = html.match(/const weft = createWeft\('([A-Za-z0-9+/=]+)'\)/)[1]
const bridge = readFileSync(resolve(__dirname, '../src/bridge.js'), 'utf8').replace('/*__WASM__*/', () => wasm)
const weft = new Function(bridge + '\nreturn weft')()
let browser
before(async () => { browser = await launch() })
after(async () => { await browser.close() })

async function open(t, options={}, controlled=false) {
  const page = await browser.newPage({offline:true, viewport:{width:960, height:540}, ...options})
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (!/^(file|data):/.test(request.url())) errors.push(request.url()) })
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  if (controlled) {
    // Drive the public game loop at fixed display times, never change game state.
    await page.addInitScript(() => {
      let next, tick = 0
      window.requestAnimationFrame = cb => {next = cb}
      window.advance = frames => {
        tick += frames
        next(tick*1000/60)
      }
    })
  }
  await page.goto(pathToFileURL(file).href)
  if (controlled) await page.evaluate(()=>window.advance(0))
  return page
}

const button = (page,name) => page.getByRole('button',{name,exact:true})
const scene = page => page.locator('main').getAttribute('data-scene')
async function fits(page) {
  const problem = await page.evaluate(()=>{
    const controls = [...document.querySelectorAll('button')].filter(b => b.offsetWidth)
    for (const b of controls) {
      const r = b.getBoundingClientRect()
      if(r.x < -1 || r.y < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1 ||
         b.scrollWidth > b.clientWidth+2 || b.scrollHeight > b.clientHeight+2 ||
         !b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))) return b.outerHTML.slice(0,170)
    }
    return null
  })
  assert.equal(problem,null)
}

test('offline menu, help, pause, resume, restart, mode change and layout', async t => {
  assert.ok(html.includes(bridge))
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc=|\/\*__(WASM|SOURCE|STYLE)__\*\//i)
  const p = await open(t)
  for(const [width,height] of [[390,844],[844,390],[1280,720],[1440,900]]){
    await p.setViewportSize({width,height})
    await fits(p)
  }
  if (await button(p,'全屏').count()) {
    await button(p,'全屏').click()
    await button(p,'退出全屏').click()
    await button(p,'全屏').waitFor()
  }
  await button(p,'关闭音效').click()
  await button(p,'开启音效').click()
  await button(p,'玩法说明').click()
  await fits(p)
  await button(p,'知道了').click()
  await button(p,'双人开涮').click()
  await fits(p)
  await p.keyboard.down('KeyD')
  await p.keyboard.down('ArrowLeft')
  await p.keyboard.press('Space')
  assert.equal(await scene(p),'pause')
  await fits(p)
  const freeze = () => p.evaluate(()=>document.querySelector('canvas').toDataURL())
  await p.waitForTimeout(130)
  const paused = await freeze()
  await p.waitForTimeout(130)
  assert.ok(paused === await freeze())
  await p.keyboard.up('KeyD')
  await p.keyboard.up('ArrowLeft')
  await button(p,'改为单人').click()
  await p.keyboard.press('Tab')
  assert.match(await p.locator('#status').textContent(), /冻无语/)
  await p.keyboard.press('r')
  await p.keyboard.press('q')
  assert.match(await p.locator('#status').textContent(), /冻无语/)
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert.equal(await scene(p),'pause')
  await button(p,'选关').click()
  await fits(p)
  await button(p,'第6关 全锅的希望').click()
  await button(p,'暂停').click()
  await button(p,'回首页').click()
  assert.equal(await scene(p),'home')
})

test('pause paints before the next animation frame and stays frozen until resume', async t => {
  const p = await open(t, {}, true)
  await p.keyboard.press('2')
  const result = await p.evaluate(() => {
    const snapshot = () => document.querySelector('canvas').toDataURL()
    const toggle = () => window.dispatchEvent(new KeyboardEvent('keydown', {code:'Space'}))
    window.advance(0)
    const playing = snapshot()
    toggle()
    const paused = snapshot()
    window.advance(1)
    window.advance(60)
    const frozen = snapshot() === paused
    toggle()
    window.advance(1)
    return {painted:paused !== playing, frozen, resumed:snapshot() !== paused}
  })
  assert.deepEqual(result, {painted:true, frozen:true, resumed:true})
})

test('keyboard replay reaches all six results, saves 18 stars and returns home', {timeout:120000}, async t => {
  const p = await open(t, {viewport:{width:840,height:480}}, true)
  await p.keyboard.press('1')
  for (let level=1;level<=6;level++) {
    const g = weft.newKitchen(level)
    const tape = runRoute(g,level)
    g.free()
    await p.evaluate(({tape,level})=>{
      window.advance(0)
      let who=0, keys=[]
      function send(type,code) {
        document.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}))
      }
      // Reproduce keyboard presses, including the brief jump taps between paints.
      for(let j=0;j<tape.length;){
        const input=tape[j]
        let n=1
        while(n<3 && String(tape[j+n])===String(input)) n++
        const [a,w,b,up]=input
        const target=(a||w)?0:(b||up)?1:who
        const solo=level%2===1
        if(solo && who!==target) {
          send('keydown','Tab');send('keyup','Tab')
          who=target; keys=[]
        }
        const pressed=[]
        if(a)pressed.push(a>0?'KeyD':'KeyA')
        if(b)pressed.push(b>0?'ArrowRight':'ArrowLeft')
        if(w)pressed.push('KeyW')
        if(up)pressed.push('ArrowUp')
        for(const k of keys)if(!pressed.includes(k))send('keyup',k)
        for(const k of pressed)if(!keys.includes(k))send('keydown',k)
        keys=pressed
        window.advance(n)
        j+=n
      }
      for(const k of keys)send('keyup',k)
    },{tape,level})
    assert.equal(await scene(p),'win','level '+level)
    await fits(p)
    await p.keyboard.press('Enter')
    if(level<6){
      await p.keyboard.press('Space')
      await button(p,level%2?'改为双人':'改为单人').dispatchEvent('click')
    }
  }
  assert.equal(await scene(p),'home')
  await p.reload()
  await button(p,'选关').dispatchEvent('click')
  assert.equal(await p.locator('.tile svg:not(.off)').count(),18)
  await fits(p)
})

test('four touches move and jump together, rotate, solo swap and cancel', async t => {
  const p=await open(t,{viewport:{width:844,height:390},isMobile:true,hasTouch:true},true)
  await button(p,'双人开涮').dispatchEvent('click')
  await p.evaluate(()=>window.advance(0))
  await fits(p)
  const session=await p.context().newCDPSession(p)
  const points=await Promise.all(['椒急哥右移','椒急哥跳跃','冻无语左移','冻无语跳跃'].map(async(name,id)=>{
    const r=await button(p,name).boundingBox()
    return {x:r.x+r.width/2,y:r.y+r.height/2,id}
  }))
  const press=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  await press('touchStart',points)
  assert.equal(await p.locator('#touch .down').count(),4)
  await p.evaluate(()=>{for(let i=0;i<16;i++)window.advance(3)})
  await press('touchEnd',[])
  await p.evaluate(()=>window.advance(3))
  assert.equal(await p.locator('#touch .down').count(),0)
  // Both switches turn green only after the two actors land on their own plate.
  const lit=await p.evaluate(()=>{
    const c=document.querySelector('canvas'),ctx=c.getContext('2d')
    return [310,650].map(x=>[...ctx.getImageData((x-4)*c.width/960,366*c.height/540,1,1).data])
  })
  for(const [r,g,b] of lit)assert.ok(g>215 && b<190 && r<160,JSON.stringify(lit))
  await press('touchStart',points.slice(0,1))
  await press('touchCancel',[])
  assert.equal(await p.locator('#touch .down').count(),0)
  await p.setViewportSize({width:390,height:844})
  await fits(p)
  await button(p,'暂停').dispatchEvent('click')
  await button(p,'改为单人').dispatchEvent('click')
  await button(p,'冻无语切换').dispatchEvent('click')
  await fits(p)
  assert.ok(await button(p,'冻无语跳跃').isVisible())
  await p.setViewportSize({width:844,height:390})
  await fits(p)
})
