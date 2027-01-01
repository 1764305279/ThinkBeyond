'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const launch=require('../browser.cjs')
const file=pathToFileURL(path.resolve(__dirname,'../../outputs/ThinkBeyond-Clockout.html')).href

test('offline GLB, builds, pause, skills, replay, touch rotation and saved stars', {timeout:170000},async()=>{
  const browser=await launch()
  try{
    const p=await browser.newPage({viewport:{width:1280,height:720},hasTouch:true})
    await p.context().setOffline(true)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('external request')})
    // Advance the real Rust clock deterministically, drawing the last frame of each interval.
    await p.addInitScript(()=>{
      const real=WebAssembly.Instance
      WebAssembly.Instance=class extends real{constructor(...args){super(...args);window.api=this.exports}}
      window.requestAnimationFrame=f=>{window.draw=f}
      window.progress=()=>{
        const text=new TextDecoder()
        for(let i=0;i<420;i++){
          for(let j=0;j<10;j++)api.advance(100)
          const ptr=api.snapshot()
          const snap=JSON.parse(text.decode(new Uint8Array(api.memory.buffer,ptr,api.len())))
          if(snap.phase!=='Fight')break
        }
        draw(performance.now()+45)
        // An input refreshes the view even when a terminal state freezes the clock.
        document.querySelector('#stage').click()
      }
    })
    await p.goto(file)
    const click=cmd=>p.locator('[data-cmd="'+cmd+'"]:visible').first().click({timeout:5000})
    const slot=i=>p.locator('.plot').nth(i)
    const card=i=>p.locator('.card').nth(i)
    const phase=()=>p.locator('#stage').getAttribute('data-phase')
    const progress=()=>p.evaluate(()=>progress())
    assert.equal(await phase(),'Menu')
    await click('help');await click('back')
    await click('play')
    await slot(0).click();await card(0).click()
    assert.equal(await p.locator('#cash').textContent(),'200')
    await slot(0).click();await click('upgrade');await click('sell')
    assert.equal(await p.locator('#cash').textContent(),'226')
    await click('wave');await click('pause')
    assert.equal(await p.evaluate(()=>api.advance(100)),0)
    await p.locator('#modal [data-cmd=pause]').click()
    await click('stamp');await p.mouse.click(247,233)
    assert.equal(await p.locator('#stamp').isDisabled(),true)
    await click('sleep');await click('speed')
    await progress()
    for(let n=0;n<6&&await phase()==='Ready';n++){await click('wave');await progress()}
    assert.equal(await phase(),'Lost')
    await click('play')
    for(let level=0;level<3;level++){
      const plan=[[1,0],[4,2],[0,3],[5,1],[1,4],[4,4],[1,4],[4,4],[6,0],[6,4],[6,4],[5,4],[0,4],[2,2]]
      const spent=[70,90,110,80],ranks=Array(8).fill(0),kinds=[]
      for(let wave=0;wave<6;wave++){
        while(plan.length){
          const [i,k]=plan[0],cost=k===4?spent[kinds[i]]+35*ranks[i]:spent[k]
          if(Number(await p.locator('#cash').textContent())<cost)break
          await slot(i).click()
          if(k===4){await click('upgrade');await click('cancel')}
          else{await card(k).click();kinds[i]=k}
          ranks[i]++;plan.shift()
        }
        await click('wave');await progress()
      }
      assert.equal(await phase(),'Won')
      assert.equal(await p.locator('#life').textContent(),'10')
      if(level<2)await click('forward')
    }
    await p.reload()
    assert.equal(await p.locator('#best span').first().textContent(),'★★★')
    await p.setViewportSize({width:390,height:844})
    await p.locator('#start').tap()
    await card(1).tap();await slot(4).tap()
    assert.equal(await p.locator('#cash').textContent(),'180')
    await p.setViewportSize({width:844,height:390})
    await p.locator('#send').tap();assert.equal(await phase(),'Fight')
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})
