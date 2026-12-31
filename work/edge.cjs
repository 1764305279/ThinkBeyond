const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url'),assert=require('node:assert/strict')
let b
;(async()=>{
 b=await require('./browser.cjs')()
 const p=await b.newPage({locale:'zh-CN',viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 await p.context().setOffline(true)
 const faults=[];p.on('pageerror',e=>faults.push(e.message))
 await p.goto(pathToFileURL(path.resolve('outputs/ThinkBeyond.html')).href)
 await p.clock.install({time:new Date('2026-01-01T10:00:00Z')})
 await p.clock.pauseAt(new Date('2026-01-01T10:00:03Z'))
 const a=(k,s='')=>p.locator(`[data-a="${k}"]${s}`).first(),doit=(k,s)=>a(k,s).tap({timeout:3500})
 const test=await p.evaluate(()=>{
    let issues=[]
    const cases=[
     ['做一个云海收集游戏，30 秒内收集 8 颗星星，有 3 条命。',{target:8,time:30,lives:3}],
     ['把霓虹城市换成云海',{theme:'sky'}],
     ['把森林换成深海',{theme:'sea'}],
     ['把信封换成星星',{item:'star'}],
     ['把目标从8个改成12个',{target:12}],
     ['增加两条命，延长十秒',{lives:5,time:55}],
     ['做一个森林寻宝游戏，30 秒内点击 12 只萤火虫。',{item:'light',mode:'tap',target:12}],
     ['收集８颗宝石，限时１分钟',{time:60,target:8,item:'gem'}],
     ['改成生存模式，坚持 10 秒，9 条命',{mode:'avoid',time:10,lives:9}],
     ...hints.map((s,i)=>[s,{theme:['sky','neon','wood','sea'][i],mode:['collect','avoid','tap','collect'][i],target:[10,10,12,8][i]}]),
     ...['联网赛车','10秒收集50颗星','0秒收集1个','2分钟收集 0 颗星','给我10条命','点亮60个萤火虫','时间改为130秒','限时-5秒','上帝视角3D探索','两人联机'].map(s=>[s,null])
    ]
    for(const [q,r] of cases){
      const {cfg,error}=decode(q)
      if(r?error||Object.keys(r).some(k=>cfg[k]!==r[k]):!error)issues.push([cases.findIndex(x=>x[0]===q),error?'rejected':'unexpected'])
    }
    return [cases.length,issues]
 })
 console.log('prompt regression',test);assert.deepEqual(test[1],[])
 const pick=id=>doit('guidePick',`[data-id="${id}"]`)
 const revisions=()=>p.evaluate(()=>project().versions.map(v=>v.cfg))
 const forest={theme:'wood',mode:'tap',time:30,target:12,lives:3,speed:2,item:'light'}
 await doit('guided')
 await pick('tap');await doit('guideBack')
 await pick('avoid');await doit('guideSkip')
 assert.equal(await p.locator('#guided [data-id="target"]').count(),0)
 await doit('cancel')
 assert.equal(await p.evaluate(()=>localStorage.getItem(dbkey)),null)
 await doit('guided')
 await pick('tap');await pick('12')
 assert.match(await p.innerText('#guided [data-id="time"]'),/30 秒\s*推荐的/)
 await doit('guideConfirm')
 await p.waitForSelector('#board[data-state=run]')
 assert.deepEqual(await revisions(),[forest])
 await p.clock.runFor(30500)
 assert.match(await p.innerText('.result'),/时间到/)
 await p.tap('#curtain [data-a=adjust]')
 await pick('late');await pick('time')
 await doit('guideConfirm')
 await p.waitForSelector('#board[data-state=run]')
 assert.deepEqual(await revisions(),[{...forest,time:45},forest])
 await doit('exitGame')
 await doit('history');await doit('restore','[data-id="1"]')
 assert.deepEqual(await revisions(),[forest,{...forest,time:45},forest])
 // Simulate an earlier saved draft, without any guide metadata or design.
 await p.evaluate(()=>{
  const data=JSON.parse(localStorage.getItem('weftarc.ui.2'))
  for(const v of data.projects[0].versions)delete v.ui
  localStorage.setItem('weftarc.ui.2',JSON.stringify(data))
 })
 await p.reload()
 await doit('mine');await doit('open')
 assert.equal(await p.locator('#dialog[open]').count(),0)
 await doit('run');await p.waitForSelector('#board[data-state=run]')
 await doit('exitGame')
 assert.deepEqual((await revisions())[0],forest)
 await doit('mine');await doit('home')
 console.log('PASS offline touch-only guide, retry with one change, restore and legacy draft')
 await doit('inspire','[data-id="2"]');await doit('create')
 await p.locator('#say').fill('改成森林点击一只萤火虫，限时10秒')
 await doit('send')
 await doit('run')
 await p.waitForSelector('#board[data-state=run]')
 const r=await p.locator('canvas').boundingBox()
 await p.touchscreen.tap(r.x+290*r.width/960,r.y+280*r.height/540)
 assert.match(await p.locator('.result').innerText(),/挑战成功/)
 await doit('run')
 await p.clock.runFor(11000)
 assert.match(await p.locator('.result').innerText(),/时间到/)
 await doit('exitGame')
 await p.locator('#say').fill('改成生存模式，坚持 10 秒，9 条命')
 await doit('send')
 await doit('run')
 await p.waitForSelector('#board[data-state=run]')
 await p.clock.runFor(10600)
 assert.match(await p.locator('.result').innerText(),/挑战成功/)
 assert.deepEqual(faults,[])
 console.log('PASS mobile creation, touch win, timeout, survival win')
})().catch(e=>{console.log('FAIL',e.message.slice(0,300));process.exitCode=1}).finally(async()=>b?.close())
