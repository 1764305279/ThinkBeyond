// Exercise the built offline file. Keep unfinished edits separate from the published rules.
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const path = require('node:path')
const launch = require('./browser.cjs')
const url = pathToFileURL(path.resolve('outputs/ThinkBeyond.html')).href
const forest = '做一个森林寻宝游戏，30 秒内点击 12 只萤火虫。'

async function studio(browser, mobile) {
  const ctx = await browser.newContext({offline:true, reducedMotion:'reduce', locale:'zh-CN', hasTouch:mobile,
    viewport:mobile ? {width:320,height:568} : {width:1366,height:768}})
  try {
    const p = await ctx.newPage(), errors = []
    p.setDefaultTimeout(12000)
    p.on('pageerror', e => errors.push(e.message))
    const el = s => p.locator(s)
    const hit = s => mobile ? el(s).tap() : el(s).click()
    const press = async action => {
      if(action==='run')await p.evaluate(()=>game.setDesign({display:'inline'}))
      await hit((action==='restart'?'.boardBar ':'')+'[data-a="'+action+'"]')
      if(action==='run')await el('#board[data-state=run]').waitFor()
    }
    const versions = () => p.evaluate(() => project().versions.map(v=>v.cfg.target))
    const target = el('#params [name=target]')
    await ctx.clock.install({time:new Date(0)})
    await ctx.clock.pauseAt(new Date(60000))
    await p.goto(url,{timeout:30000})
    // Count active game listeners independently of the controls rendered by the UI.
    await p.evaluate(()=>{
      const listeners = new Map()
      for(const [host,types] of [[window,['keydown','keyup','blur']],[document,['visibilitychange']]]){
        for(const type of types)listeners.set(type,new Set())
        for(const key of ['addEventListener','removeEventListener']){
          const original=host[key]
          host[key]=function(type,listener,...rest){
            if(types.includes(type))listeners.get(type)[key==='addEventListener'?'add':'delete'](listener)
            return original.call(this,type,listener,...rest)
          }
        }
      }
      window.listenerCounts=()=>Array.from(listeners.values(),set=>set.size)
    })
    const handles = async n => assert.deepEqual(
      await p.evaluate(()=>[game.active,...window.listenerCounts()]),[Boolean(n),n,n,n,n])
    await el('#idea').fill(forest)
    await press('create')
    await el('#say').fill('目标改为 8 只')
    await press('params')
    await target.fill('8')
    await press('chat')
    const text = await el('#say').inputValue()
    await press('params')
    const count = await target.inputValue()
    assert.match(await el('#paramDiff').innerText(),/12 .*→ 8 /)
    assert.match(await el('.goal strong').innerText(),/12 只/)
    await handles(0)
    await press('run')
    await p.evaluate(() => {
      const canvas=window.previewCanvas=document.querySelector('canvas')
      const r=canvas.getBoundingClientRect()
      canvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,
        clientX:r.x+290*r.width/960,clientY:r.y+280*r.height/540}))
    })
    assert.equal(await el('#score').innerText(),'1 / 12')
    await press('chat')
    const paused = await el('#curtain').innerText()
    const sameBoard = await p.evaluate(() => window.previewCanvas === document.querySelector('canvas'))
    assert.deepEqual({text,count,sameBoard,paused:/继续/.test(paused),versions:await versions()},
      {text:'目标改为 8 只',count:'8',sameBoard:true,paused:true,versions:[12]})
    await handles(1)
    assert.ok(await el('[data-a=stop]').isVisible())
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await press('send')
    assert.match(await el('#err').innerText(),/先停止/)
    await press('params')
    await hit('#params [type=submit]')
    assert.match(await el('#paramError').innerText(),/先停止/)
    await press('run')
    assert.equal(await el('#score').innerText(),'1 / 12')
    await press('restart')
    assert.equal(await el('#score').innerText(),'0 / 12')
    await handles(1)
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
    assert.match(await el('#curtain').innerText(),/继续/)
    await press('stop')
    await handles(0)
    assert.match(await el('#curtain').innerText(),/开始试玩/)
    assert.equal(await target.inputValue(),'8')
    await press('chat')
    await press('send')
    assert.match(await el('#err').innerText(),/参数还未应用/)
    await press('params')
    await el('#params [name=mode]').selectOption('avoid')
    assert.ok(await target.isDisabled())
    await press('discardParams')
    assert.ok(await target.isEnabled())
    assert.equal(await target.inputValue(),'12')
    assert.ok(await el('.paramReview').isHidden())
    await el('#params [name=time]').fill('10')
    await hit('#params [type=submit]')
    assert.match(await el('#paramError').innerText(),/时间太短/)
    assert.deepEqual(await versions(),[12])
    await press('discardParams')
    await target.fill('8')
    await hit('#params [type=submit]')
    assert.deepEqual(await versions(),[8,12])
    assert.ok(await el('.paramReview').isHidden())
    await press('chat')
    assert.equal(await el('#say').inputValue(),'目标改为 8 只')
    assert.ok(await p.evaluate(()=>!localStorage.getItem(dbkey).includes('目标改为 8 只')))
    await press('send')
    assert.deepEqual(await versions(),[8,12])
    await el('#say').fill('限时 45 秒')
    await press('send')
    assert.deepEqual(await versions(),[8,8,12])
    assert.equal(await el('#say').inputValue(),'')
    await press('run')
    await press('stop')
    await handles(0)
    await press('run')
    await handles(1)
    await press('mine')
    assert.deepEqual(await p.evaluate(()=>window.listenerCounts()),[0,0,0,0])
    assert.deepEqual(errors,[])
  } finally { await ctx.close() }
}

;(async()=>{
  const browser=await launch()
  try {
    await studio(browser,false)
    await studio(browser,true)
    console.log('PASS offline studio on desktop and touch')
  } finally { await browser.close() }
})().catch(e=>{console.error(e.message.slice(0,850),e.stack.split('\n').find(s=>s.includes('studio.test.cjs')));process.exitCode=1})
