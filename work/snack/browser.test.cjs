'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {join} = require('node:path')
const {pathToFileURL} = require('node:url')
const launch = require('../browser.cjs')
const url = pathToFileURL(join(__dirname,'../../outputs/ThinkBeyond-Snack.html')).href

// Observe the real snapshots coming out of the embedded WASM. Drive only the
// public controls, with a deterministic animation clock for long replay tests.
async function setup(t, touch=false) {
  const browser = await launch()
  t.after(()=>browser.close())
  const page = await browser.newPage({offline:true,hasTouch:touch,
    viewport:touch?{width:390,height:844}:{width:960,height:540}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('External request')})
  await page.addInitScript(()=>{
    let seed=92
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const decode=TextDecoder.prototype.decode
    TextDecoder.prototype.decode=function(...args){
      const str=decode.apply(this,args)
      if(str.startsWith('{"stage":'))window.snap=JSON.parse(str)
      return str
    }
    let frame,now=0
    window.requestAnimationFrame=fn=>{frame=fn;return 1}
    window.advance=(n=1)=>{
      for(let i=0;i<n;i++)frame(now+=50)
      return document.querySelector('canvas').dataset.screen
    }
  })
  await page.goto(url)
  assert.deepEqual(errors,[])
  const action=async name=>{
    const xy=await page.getByRole('button',{name,exact:true}).evaluate(b=>{
      const r=b.getBoundingClientRect()
      return [r.x+r.width/2,r.y+r.height/2]
    })
    if(touch)await page.touchscreen.tap(...xy)
    else await page.mouse.click(...xy)
  }
  const step=n=>page.evaluate(n=>window.advance(n),n)
  const snap=()=>page.evaluate(()=>window.snap)
  const shot=async name=>{
    if(process.env.SNACK_SHOTS)await page.screenshot({path:join(__dirname,'../../outputs',name+'.png')})
  }
  page.setDefaultTimeout(4000)
  t.after(()=>assert.deepEqual(errors,[]))
  return {page,action,step,snap,shot}
}

test('offline slingshot, special ammo, keyboard, pause and loss',async t=>{
  const {page,action,step,snap,shot}=await setup(t)
  await shot('title')
  await action('图鉴')
  await shot('guide')
  await action('返回')
  await action('开始营业')
  assert.equal(await step(),'play')
  await shot('battle')
  const inked=await page.evaluate(()=>{
    const ctx=document.querySelector('canvas').getContext('2d')
    return window.snap.enemies.every(({x,y})=>{
      const pixels=ctx.getImageData(x-23,y-23,46,46).data
      let blue=0
      for(let i=0;i<pixels.length;i+=4)if(pixels[i+2]>pixels[i])blue++
      return blue>150
    })
  })
  assert.ok(inked,'the first pigeons must be visible at their simulated positions')
  await page.mouse.move(480,429);await page.mouse.down()
  await page.mouse.move(440,491)
  await step(2)
  await shot('aim')
  await page.mouse.up()
  await step()
  let g=await snap()
  assert.ok(g.shots[0].charged && g.shots[0].vx>0)
  await action('葱明绝顶')
  await page.mouse.click(480,110);await step()
  assert.ok((await snap()).cooldown[1]>3)
  await page.keyboard.press('3')
  await page.keyboard.down('ArrowRight')
  await step(2)
  await page.keyboard.up('ArrowRight')
  await page.keyboard.press('Space')
  await step()
  assert.ok((await snap()).cooldown[2]>4)
  await page.keyboard.press('p')
  g=await snap()
  assert.equal(await step(10),'pause')
  assert.deepEqual(await snap(),g)
  await action('继续营业')
  await action('暂停')
  await action('重开')
  assert.equal((await snap()).score,0)
  assert.equal(await step(420),'end')
  assert.equal((await snap()).outcome,'lost')
  await action('再来一局')
  assert.equal((await snap()).hp,5)
  await action('暂停')
  await action('回首页')
  assert.equal(await step(),'title')
})

test('touch controls survive rotation and unavailable storage',async t=>{
  const {page,action,step,snap,shot}=await setup(t,true)
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('unavailable')}}))
  await page.reload()
  await shot('portrait')
  await action('关闭音效')
  await action('选关')
  await action('深夜干饭街')
  assert.equal((await snap()).stage,2)
  await step()
  await shot('mobile')
  await action('辣么离谱')
  await page.touchscreen.tap(171,255)
  await step()
  assert.ok((await snap()).cooldown[2]>4)
  await page.setViewportSize({width:844,height:390})
  await page.waitForFunction(()=>document.querySelector('canvas').width>document.querySelector('canvas').height,undefined,{polling:30})
  await step()
  await action('暂停')
  await action('继续营业')
  assert.equal(await step(),'play')
  await shot('landscape')
  await page.setViewportSize({width:320,height:568})
  await page.waitForFunction(()=>document.querySelector('canvas').width<document.querySelector('canvas').height,undefined,{polling:30})
  await action('暂停')
  await action('回首页')
  await action('图鉴')
  await action('返回')
  assert.equal(await step(),'title')
})

test('beat all nine waves with pointer events, upgrades and persistent stars',async t=>{
  const {page,action,step,snap,shot}=await setup(t)
  await action('开始营业')
  let pans=0
  for(let stage=0;stage<3;stage++){
    for(let wave=0;wave<3;wave++){
      const result=await page.evaluate(()=>{
        const el=document.querySelector('canvas')
        function pointer(type,x,y){
          el.dispatchEvent(new PointerEvent(type,{clientX:x,clientY:y,button:0,pointerId:1}))
        }
        let pans=0
        for(let i=0;i<1200;i++){
          const s=window.snap
          const target=s.enemies.toSorted((a,b)=>b.y-a.y)[0]
          if(target&&s.energy===100){
            window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyF'}));pans++
          }else if(target&&s.cooldown[0]===0){
            const a=Math.atan2(target.x-480,429-target.y-5)
            // Synthetic events have no browser-owned pointer to capture.
            el.setPointerCapture=()=>{}
            pointer('pointerdown',480,429)
            pointer('pointerup',480-68*Math.sin(a),429+68*Math.cos(a))
          }
          const screen=window.advance()
          if(screen!=='play')return {screen,pans}
        }
        throw Error('Wave never completed')
      })
      pans+=result.pans
      assert.equal(result.screen,wave===2?'end':'pick')
      const s=await snap()
      assert.equal(s.wave,wave)
      if(wave<2){
        if(!wave)await shot('upgrade')
        assert.equal(s.choices.length,3)
        await page.keyboard.press('1')
        assert.equal((await snap()).perks[wave],s.choices[0])
      }else{
        assert.equal(s.outcome,'won')
        assert.ok(s.stars>0)
        assert.ok(s.score>2000)
        await shot('win')
      }
    }
    if(stage<2)await action('下一关')
  }
  assert.ok(pans>0)
  await page.reload()
  assert.equal(await step(),'title')
  await action('选关')
  const records=await page.evaluate(()=>JSON.parse(localStorage.getItem('thinkbeyond.snack.v1')).records)
  assert.ok(records.every(r=>r.stars>0&&r.score>2000))
  await shot('stages')
})
