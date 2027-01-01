'use strict'
const assert=require('node:assert/strict')

// Drive the embedded engine offline, holding the second preview until the first
// is actually playable. No timing assumptions about the model or the host.
module.exports=async function checkLivePreview(browser,url) {
 for(const viewport of [{width:1366,height:768},{width:320,height:568}]){
  const mobile=viewport.width===320
  const context=await browser.newContext({viewport,hasTouch:mobile,offline:true,reducedMotion:'reduce'})
  try{
   const page=await context.newPage()
   page.setDefaultTimeout(7500)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(()=>{
    // Count allocations at the bridge boundary before its API is frozen.
    const freeze=Object.freeze
    window.activeGames=0
    Object.freeze=object=>{
     if(typeof object?.newGame==='function'&&typeof object?.splitPreview==='function'){
      Object.freeze=freeze
      const create=object.newGame
      object.newGame=(...args)=>{
       const session=create(...args),free=session.free
       window.activeGames++
       session.free=()=>{window.activeGames--;free()}
       window.previewSession=session
       return session
      }
     }
     return freeze(object)
    }
   })
   const now=new Date('2026-01-01T00:00:00Z')
   await page.clock.install({time:now})
   await page.clock.pauseAt(new Date(now.getTime()+10000))
   await page.goto(url+'#create',{timeout:30000})
   const press=key=>page.click('[data-a="'+key+'"]')
   const choose=key=>page.click('[data-live="'+key+'"]')
   const send=async text=>{await page.fill('#say',text);await press('send')}
   const current=()=>page.evaluate(()=>project().versions.map(v=>[v.cfg.target,v.cfg.time,v.ui.tone]))
   const saved=()=>page.evaluate(()=>localStorage.getItem(dbkey))
   await page.fill('#idea','做一个森林寻宝游戏，30 秒内点击 12 只萤火虫。')
   await press('create')
   const before=await saved()
   const prompt='把开场按钮换成天蓝，目标改成 8 只，时间别动。'
   await page.evaluate(prompt=>{
    window.releaseStep=null
    const base=newest(project()),plan=previewPlan(prompt,base)
    const remote={run:()=>new Promise(resolve=>{
     window.releaseStep=()=>resolve({cfg:decode(plan.rules,base).cfg,receipt:'模拟任务 · 0 积分'})
    })}
    startPreview({kind:'edit',prompt,plan,base,remote})
   },prompt)
   assert.deepEqual(errors,[])
   assert.equal(await page.locator('#chatPanel .livePanel').count(),1)
   assert.equal(await page.getAttribute('#board','data-tone'),'blue')
   assert.equal(await page.textContent('#score'),'0 / 12')
   assert.equal(await page.evaluate(()=>{
    const button=document.querySelector('[data-a=run]')
    const r=button.getBoundingClientRect()
    return getComputedStyle(button).backgroundColor==='rgb(131, 217, 255)'&&
     button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
   }),true)
   const run=async()=>{
    await page.click('[data-a=run]')
    await page.waitForSelector('#board[data-state=run]')
   }
   const hit=async()=>{
    await page.evaluate(()=>{
     const target=window.previewSession.snapshot().objects.find(o=>!o.bad)
     const canvas=document.querySelector('#surface'),box=canvas.getBoundingClientRect()
     canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerId:1,pointerType:'mouse',
      clientX:box.left+target.x*box.width/960,clientY:box.top+target.y*box.height/540}))
    })
    // Rust consumes queued pointer input on the next simulation frame.
    await page.clock.runFor(34)
   }
   await run()
   await hit()
   await page.evaluate(()=>window.releaseStep())
   await page.waitForSelector('.liveStatus:has-text("新版已就绪")')
   assert.equal(await page.textContent('#score'),'1 / 12')
   assert.equal(await saved(),before)
   await choose('end')
   assert.equal(await page.textContent('#score'),'0 / 8')
   assert.equal(await page.textContent('#time'),'30s')
   assert.equal(await page.locator('.preview .goal').count(),1)
   assert.equal(await page.locator('.preview .status').count(),1)
   assert.match(await page.textContent('.goal strong'),/8/)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
   await page.screenshot({path:'work/shots/live-'+viewport.width+'.png',fullPage:true,timeout:20000})
   for(const goal of [8,12]){
    if(goal===12)await choose('original')
    await run()
    for(let i=1;i<=goal;i++){
     if(!await page.evaluate(()=>window.previewSession.snapshot().objects.some(o=>!o.bad)))await page.clock.runFor(1600)
     await hit()
     if(i<goal)assert.equal(await page.getAttribute('#board','data-state'),'run')
    }
    assert.match(await page.textContent('.result'),/挑战成功/)
    await choose('end')
   }
   await choose('latest')
   await page.focus('#say')
   await page.keyboard.press('Escape')
   assert.equal(await page.locator('.studio.folded').count(),0)
   await page.focus('[data-live=latest]')
   await page.keyboard.press('Control+z')
   assert.equal(await page.locator('.livePanel').count(),1)
   await page.uncheck('[data-field=tone]')
   assert.equal(await page.getAttribute('#board','data-tone'),'mint')
   assert.equal(await saved(),before)
   await page.fill('#say','尚未发送')
   await choose('apply')
   assert.deepEqual(await current(),[[8,30,'mint'],[12,30,'mint']])
   assert.equal(await page.evaluate(()=>storedDrafts===localStorage.getItem(dbkey)),true)
   assert.equal(await page.isEnabled('[data-a=undo]'),true)
   assert.equal(await page.inputValue('#say'),'尚未发送')
   assert.equal(await page.evaluate(()=>playtested.has(project().versions[0])),false)
   assert.deepEqual(await page.evaluate(()=>historyFor(project()).undo),[1])
   await press('undoAssistant')
   assert.deepEqual((await current())[0],[12,30,'mint'])
   const checkpoint=await saved()
   const savedHistory=await page.evaluate(()=>historyFor(project()))
   assert.equal(JSON.parse(checkpoint).projects[0].versions[0].cfg.target,12)
   assert.equal(await page.evaluate(()=>volatile),false)
   await send(prompt)
   await page.clock.runFor(80)
   await page.waitForSelector('[data-field=target]')
   await send('颜色换回去，8 只保留')
   assert.equal(await page.locator('[data-field=tone]').count(),0)
   assert.equal(await page.textContent('#score'),'0 / 8')
   await page.evaluate(()=>{
    const old=Storage.prototype.setItem
    Storage.prototype.setItem=function(...args){Storage.prototype.setItem=old;throw new DOMException('quota','QuotaExceededError')}
   })
   const history=()=>page.evaluate(()=>historyFor(project()))
   const beforeQuota=await history()
   await choose('apply')
   assert.match(await page.textContent('.liveStatus'),/保存失败/)
   assert.deepEqual(await history(),beforeQuota)
   assert.equal(await saved(),checkpoint)
   assert.deepEqual(await history(),savedHistory)
   await choose('discard')
   await page.evaluate(()=>{
    for(let i=0;i<20;i++){
     localStudioEdit('目标改成 8 只')
     endPreview(live)
    }
   })
   assert.equal(await page.evaluate(()=>window.activeGames),0)
   assert.equal(await saved(),checkpoint)
   // An edit saved by another tab before this preview must also survive.
   const newer=await page.evaluate(()=>{
    const other=JSON.parse(localStorage.getItem(dbkey))
    other.projects[0].title='另一页面保存的作品'
    localStorage.setItem(dbkey,JSON.stringify(other))
    return localStorage.getItem(dbkey)
   })
   await send(prompt)
   await page.clock.runFor(80)
   await choose('apply')
   assert.match(await page.textContent('.liveStatus'),/其他页面|已更新/)
   assert.equal(await saved(),newer)
   assert.equal((await current())[0][0],12)
   assert.deepEqual(errors,[])
   console.log('PASS live preview',viewport.width)
  }finally{await context.close()}
 }
}
