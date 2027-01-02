'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {resolve}=require('node:path')
const {mkdirSync,readFileSync}=require('node:fs')
const {pathToFileURL}=require('node:url')
const launch=require('./browser.cjs')
const url=pathToFileURL(resolve('outputs/ThinkBeyond.html')).href
const click=(p,action)=>p.locator('[data-a='+action+']').first().click()

async function offline(b,t,file=url,mobile=false){
 const p=await b.newPage({offline:true,hasTouch:mobile,reducedMotion:'reduce',
   viewport:mobile?{width:844,height:390}:{width:1280,height:800}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 t.after(()=>assert.deepEqual(errors,[]))
 p.setDefaultTimeout(5000)
 await p.goto(file,{timeout:30000})
 // Deliver exact animation timestamps to the game only. All simulation runs in the real WASM.
 await p.evaluate(()=>{
   const raf=window.requestAnimationFrame.bind(window)
   let frame,now=performance.now()
   window.requestAnimationFrame=fn=>fn.name==='frame'?(frame=fn,0):raf(fn)
   performance.now=()=>now
   // Input can occur between two draws, including on the deadline itself.
   let origin=now
   window.resetTime=()=>{origin=now}
   window.at=(ms,draw=false)=>{
     now=origin+ms
     if(draw&&frame){
       const cb=frame
       frame=null
       cb(now)
     }
   }
   window.ticks=count=>{
     while(count>0){
       const n=Math.min(count,6)
       now+=n*1000/60
       const cb=frame
       frame=null
       cb(now)
       count-=n
     }
   }
 })
 return p
}

test('timing: a single interaction inside a slow frame reaches the same key',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await p.click('[data-a=home]')
 await p.fill('#idea','做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去')
 await click(p,'create')
 await click(p,'run')
 await p.waitForSelector('#board[data-state=run]')
 const scores=await p.evaluate(()=>{
   const key=(type,code,repeat=false)=>document.querySelector('#surface').dispatchEvent(
     new KeyboardEvent(type,{code:'Key'+code.toUpperCase(),key:code,repeat,bubbles:true}))
   return [[10,1095],[30,1095],[60,1095],[120,1095],[10,1195]].map(([hz,ms],i)=>{
     resetTime()
     if(i)game.restart()
     key('keydown','w')
     for(let n=1;n<=hz*1.5;n++){
       if((n-1)*1000/hz<ms&&n*1000/hz>=ms){
         at(ms)
         key('keydown','e')
         key('keydown','e',true)
         key('keyup','e')
       }
       at(n*1000/hz,true)
     }
     key('keyup','w')
     return document.querySelector('#score').textContent
   })
 })
 assert.deepEqual(scores,Array(5).fill('1 / 3'))
})

test('timing: 2D exit depends on click time including the deadline, never the last draw',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await p.click('[data-a=home]')
 await p.fill('#idea','集齐三把钥匙开门，限时 10 秒')
 await click(p,'create')
 await click(p,'run')
 await p.waitForSelector('#board[data-state=run]')
 const results=await p.evaluate(()=>{
   const cfg=newest(project()),surface=document.querySelector('#surface')
   const clickAt=({x,y})=>{
     const r=surface.getBoundingClientRect()
     surface.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,
       clientX:r.left+x*r.width/960,clientY:r.top+y*r.height/540}))
   }
   return [[9900,9995],[9900,10025],[10000,10055],[9900,10000],
           [9900,10000-1000/60],[9900,10000+1000/60]].map(([last,ms],i)=>{
     resetTime()
     if(i)game.restart()
     cfg.entities.slice(0,-1).forEach(clickAt)
     for(let n=100;n<=last;n+=100)at(n,true)
     at(ms)
     clickAt(cfg.entities.at(-1))
     at(10100,true)
     return document.querySelector('.result h2')?.textContent
   })
 })
 assert.deepEqual(results,['挑战成功！','时间到','时间到','挑战成功！','挑战成功！','时间到'])
})

async function startSpatial(p,touch){
 await click(p,'run')
 await p.waitForSelector('#board[data-state=run]')
 await p.evaluate(()=>ticks(1))
 const move=async (key,n)=>{
   if(touch){
     const button=p.locator('[data-move='+key+']')
     const box=await button.boundingBox()
     await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
     await p.mouse.down()
   }else await p.keyboard.down(key)
   await p.evaluate(t=>ticks(t),n)
   if(touch)await p.mouse.up()
   else await p.keyboard.up(key)
 }
 const interact=async()=>{
   if(touch)await p.locator('[data-move=use]').tap()
   else await p.keyboard.press('e')
   await p.evaluate(()=>ticks(1))
 }
 const score=()=>p.innerText('#score')
 return {move,interact,score}
}

async function play(p,{touch=false,rescue=false,skip=false,photo=''}={}){
 const {move,interact,score}=await startSpatial(p,touch)
 if(photo)await p.screenshot({path:'work/shots/'+photo+'.png'})
 await interact()
 assert.match(await score(),/^0 /)
 await move('w',90)
 await interact()
 await interact()
 assert.match(await score(),/^1 /)
 await click(p,'pause')
 assert.equal(await p.locator('#board').getAttribute('data-state'),'pause')
 await click(p,'run')
 if(!rescue&&!skip){
   await move('d',80)
   await move('s',24)
   await interact()
   assert.equal(await score(),'2 / 3')
   await move('w',24)
   await move('d',52)
 }else await move('d',132)
 await move('s',90)
 await move('d',28)
 await interact()
 assert.equal(await score(),rescue?'前往救援船':'前往大门')
 await move('w',90)
 await interact()
 assert.match(await p.innerText('.result'),/挑战成功/)
 await click(p,'exitGame')
}

async function share(p,name,allow,models){
 await click(p,'publish')
 await p.setChecked('#publishForm [name=allow]',allow)
 await p.check('#publishForm [name=confirm]')
 await p.click('#publishForm [type=submit]')
 const [dl]=await Promise.all([p.waitForEvent('download'),click(p,'export')])
 const file=resolve('work/shots',name+'.html')
 await dl.saveAs(file)
 const html=readFileSync(file,'utf8')
 const json=id=>JSON.parse(html.split('id="'+id+'">')[1].split('</script>')[0])
 const gift=json('gift')
 assert(!('versions' in gift||'q' in gift))
 assert(!html.includes('id="kitData"'))
 assert(!html.includes('GLTFExporter r180')&&!html.includes('私有测试文字'))
 const assets=Object.keys(json('models')).sort()
 const expected=models??(name==='rescue3d'?['actor','beacon','boat','marker','stage']:['actor','door','key','marker','stage'])
 assert.deepEqual(assets,expected.map(s=>s==='floor'?'floor-v'+gift.cfg.stage.version:s+'-v1'))
 return {url:pathToFileURL(file).href,gift}
}

test('3D issue navigation and model replacement preserve the last playable draft and the other instances',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await p.setViewportSize({width:320,height:690})
 await p.click('[data-a=home]')
 // Let the responsive home finish laying out before typing into it.
 await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
 await p.fill('#idea','3D 密室')
 await click(p,'create')
 await p.locator('[data-a=sceneEdit]').first().waitFor({state:'visible'})
 const initial=await p.evaluate(()=>newest(project()))
 await click(p,'sceneEdit')
 const field=name=>p.locator('#spatialEditor [name='+name+']')
 const apply=p.locator('#spatialEditor [type=submit]')
 await p.click('[data-spatial-asset]')
 await p.click('[data-spatial-select="1"]')
 assert.ok((await p.innerText('.spatialAssetInfo')).includes(initial.entities[1].id))
 assert.ok(await p.isVisible('.spatialAssetInfo canvas'))
 await field('z').fill('3.2')
 await field('z').press('Tab')
 assert.ok(await apply.isDisabled())
 assert.ok(await p.locator('#dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 await p.click('[data-spatial-select="0"]')
 await p.click('#spatialIssues [data-issue-field=z]')
 assert.equal(await p.evaluate(()=>document.activeElement.name),'z')
 assert.equal(await field('z').inputValue(),'3.2')
 await field('undo').click()
 await field('target').fill('4')
 await field('target').press('Tab')
 await p.click('#spatialIssues [data-issue-field=target]')
 assert.equal(await p.evaluate(()=>document.activeElement.name),'target')
 await field('undo').click()
 await field('model').selectOption('beacon')
 assert.ok((await p.innerText('.assetConfirm')).includes(initial.entities[1].id))
 assert.ok(await p.locator('.assetConfirm').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 await p.keyboard.press('Escape')
 assert.equal(await field('model').inputValue(),'key')
 assert.ok(await field('redo').isEnabled())
 await field('model').selectOption('starlight')
 await p.click('[data-asset-confirm]')
 assert.match(await p.innerText('.spatialAssetInfo'),/星芒钥匙/)
 assert.ok(await apply.isEnabled())
 await field('undo').click()
 assert.equal(await field('model').inputValue(),'key')
 await field('model').selectOption('beacon')
 await p.click('[data-asset-confirm]')
 assert.ok(await field('redo').isDisabled())
 assert.match(await p.innerText('.spatialAssetInfo'),/灯塔/)
 await field('undo').click()
 assert.equal(await field('model').inputValue(),'key')
 await field('redo').click()
 assert.deepEqual(await p.evaluate(()=>project().versions.map(v=>v.cfg)),[initial])
 await apply.click()
 const changed=structuredClone(initial)
 Object.assign(changed.entities[1],{kind:'beacon',model:{id:'beacon',version:1}})
 assert.deepEqual(await p.evaluate(()=>newest(project())),changed)
 await click(p,'undo')
 assert.deepEqual(await p.evaluate(()=>project().versions.map(v=>v.cfg)),[initial,changed,initial])
 await click(p,'redo')
 assert.deepEqual(await p.evaluate(()=>newest(project())),changed)
})

test('3D editing, undo, keyboard, touchscreen, fixed releases and independent offline remix',async t=>{
 mkdirSync('work/shots',{recursive:true})
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await p.click('[data-a=home]')
 await p.fill('#idea','做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去')
 await click(p,'create')
 assert.equal(await p.evaluate(()=>newest(project())?.mode),'scene3d')
 await click(p,'publish')
 assert.equal(await p.locator('#publishForm').count(),0)
 await click(p,'cancel')
 await click(p,'sceneEdit')
 const x=p.locator('#spatialEditor [name=x]')
 await x.fill('-3.9')
 await x.press('Tab')
 await p.click('#spatialEditor [name=undo]')
 assert.equal(await x.inputValue(),'-4')
 await p.click('#spatialEditor [name=redo]')
 assert.equal(await x.inputValue(),'-3.9')
 await p.click('#spatialEditor [type=submit]')
 assert.equal(await p.evaluate(()=>newest(project()).entities[0].x),-39)
 const rejected=await p.evaluate(()=>{
   const raw=document.querySelector('#models'),saved=raw.textContent
   const before=JSON.stringify(project().versions)
   try{
     const broken=JSON.parse(saved)
     broken['key-v1']='AQID'
     raw.textContent=JSON.stringify(broken)
     change('限时 60 秒',{...newest(project()),time:60})
     return {same:before===JSON.stringify(project().versions),error:document.querySelector('#err').textContent}
   }finally{raw.textContent=saved}
 })
 assert.equal(rejected.same,true)
 assert.match(rejected.error,/key.*损坏/)
 await p.fill('#say','目标改为 2 把并加入私有测试文字')
 await click(p,'send')
 assert.match(await p.innerText('#err'),/未应用/)
 assert.equal(await p.evaluate(()=>sceneGoal(newest(project())).value),3)
 await play(p,{photo:'room3d'})
 const original=await share(p,'room3d',true)
 const guest=await offline(b,t,original.url,true)
 await play(guest,{touch:true})
 await click(guest,'remix')
 const hints=await guest.locator('#fork [data-a=forkHint]').allTextContents()
 assert.ok(hints.includes('目标改为 2 把钥匙'),JSON.stringify(hints))
 for(const hint of hints){
   const reply=await guest.evaluate(q=>decode(q,gift.cfg),hint)
   assert.equal(reply.error,'',hint)
   assert.notDeepEqual(reply.cfg,original.gift.cfg)
 }
 await guest.fill('#forkidea','限时 60 秒，目标改为两座')
 await guest.click('#fork [type=submit]')
 assert.match(await guest.innerText('#fork #err'),/未应用/)
 assert.equal(await guest.evaluate(()=>db.projects.length),0)
 await guest.fill('#forkidea','把目标改成两把钥匙，限时四十五秒')
 await guest.click('#fork [type=submit]')
 await click(guest,'sceneEdit')
 assert.deepEqual(await guest.locator('#spatialEditor [name=model] option').evaluateAll(opts=>opts.map(o=>o.value)),['key','door'])
 await guest.click('#dialog [data-a=cancel]')
 await play(guest,{touch:true,skip:true})
 const child=await share(guest,'child3d',false)
 assert.equal(child.gift.line[0].id,original.gift.id)
 assert.equal(child.gift.line[0].author,original.gift.author)
 assert.equal(child.gift.cfg.time,45)
 assert.equal(original.gift.cfg.time,30)
 assert.deepEqual(child.gift.cfg.entities,original.gift.cfg.entities)
 for(const [release,n] of [[original,3],[child,2]]){
   const reopened=await offline(b,t,release.url)
   assert.equal(await reopened.evaluate(()=>sceneGoal(gift.cfg).value),n)
   await play(reopened,{skip:n===2})
   await reopened.close()
 }
})

test('same spatial controls light two beacons, then reach a newly visible boat',async t=>{
 mkdirSync('work/shots',{recursive:true})
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await p.click('[data-a=home]')
 await p.fill('#idea','3D 灯塔救援，限时 30 秒')
 await click(p,'create')
 const hints=p.locator('[data-a=suggest]')
 await hints.filter({hasText:'1 座灯塔'}).click()
 assert.equal(await p.inputValue('#say'),'目标改为 1 座灯塔')
 const before=await p.evaluate(()=>project().versions)
 await p.fill('#say','限时 60 秒，目标改为一把')
 await click(p,'send')
 assert.match(await p.innerText('#err'),/未应用/)
 assert.deepEqual(await p.evaluate(()=>project().versions),before)
 await play(p,{rescue:true,photo:'rescue3d'})
 const release=await share(p,'rescue3d',true)
 await play(await offline(b,t,release.url,true),{rescue:true,touch:true})
})

test('floor material selection, undo and only the selected GLB survive offline remix',async t=>{
 mkdirSync('work/shots',{recursive:true})
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await p.click('[data-a=home]')
 await p.fill('#idea','3D 密室')
 await click(p,'create')
 const initial=await p.evaluate(()=>newest(project()))
 await click(p,'sceneEdit')
 const field=p.locator('#spatialEditor [name=floor]')
 const choices=await field.locator('option').evaluateAll(options=>options.map(o=>o.value))
 const selected=choices.includes('floor-v3')?'floor-v3':'floor-v2'
 const preview=p.locator('#spatialEditor canvas')
 const frame=()=>preview.evaluate(c=>c.toDataURL())
 const classic=await frame()
 await field.selectOption(selected)
 const surface=await frame()
 assert.notEqual(surface===classic,true)
 await p.click('#spatialEditor [name=undo]')
 assert.equal(await field.inputValue(),'floor-v1')
 assert.ok(await frame()===classic)
 await p.click('#spatialEditor [name=redo]')
 assert.ok(await frame()===surface)
 assert.deepEqual(await p.evaluate(()=>newest(project())),initial)
 await p.click('#spatialEditor [type=submit]')
 const stage=await p.evaluate(()=>newest(project()).stage)
 assert.deepEqual(stage,{id:'floor',version:Number(selected.slice(7))})
 await play(p,{photo:'textured-room'})
 const models=['actor','door','floor','key','marker','wall']
 const original=await share(p,'textured-room',true,models)
 const guest=await offline(b,t,original.url,true)
 await play(guest,{touch:true})
 await click(guest,'remix')
 await guest.fill('#forkidea','目标改为两把')
 await guest.click('#fork [type=submit]')
 await click(guest,'sceneEdit')
 const floor=guest.locator('#spatialEditor [name=floor]')
 assert.equal(await floor.inputValue(),selected)
 assert.equal(await floor.locator('option').count(),1)
 await guest.click('#dialog [data-a=cancel]')
 await play(guest,{touch:true,skip:true})
 const child=await share(guest,'textured-remix',false,models)
 assert.deepEqual(child.gift.cfg.stage,stage)
 assert.equal(child.gift.line[0].id,original.gift.id)
 const reopened=await offline(b,t,child.url)
 await play(reopened,{skip:true})
})

test('wall editor upgrades only on edit, rejects overlap and preserves undo history offline',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await p.click('[data-a=home]')
 await p.fill('#idea','3D 密室')
 await click(p,'create')
 const before=await p.evaluate(()=>newest(project()))
 await click(p,'sceneEdit')
 const field=name=>p.locator('#spatialEditor [name='+name+']')
 const change=async(name,value)=>{
   await field(name).fill(value)
   await field(name).press('Tab')
 }
 await change('x','-3.9')
 await field('entity').selectOption('wall')
 await change('z','-0.8')
 assert.match(await p.innerText('#sceneError'),/key-2/)
 assert.equal(await p.isDisabled('#spatialEditor [type=submit]'),true)
 assert.deepEqual(await p.evaluate(()=>newest(project())),before)
 await field('undo').click()
 assert.equal(await field('z').inputValue(),'0')
 await change('x','2.1')
 await field('undo').click()
 assert.equal(await field('x').inputValue(),'0')
 await field('redo').click()
 assert.equal(await field('x').inputValue(),'2.1')
 await p.click('#spatialEditor [type=submit]')
 const after=await p.evaluate(()=>newest(project()))
 assert.equal(after.version,4)
 assert.equal(after.wall.x,21)
 assert.equal(after.entities[0].x,-39)
 assert.equal(before.version,3)
 assert.equal(before.wall,undefined)
 const projectId=await p.evaluate(()=>project().id)
 await p.reload()
 assert.deepEqual(await p.evaluate(id=>newest(db.projects.find(d=>d.id===id)),projectId),after)
})

test('secondary group editor keeps explicit membership, both thresholds and revision history',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await p.click('[data-a=home]')
 await p.fill('#idea','3D 密室')
 await click(p,'create')
 await click(p,'sceneEdit')
 const field=name=>p.locator('#spatialEditor [name='+name+']')
 await field('group2').check()
 assert.match(await p.innerText('#sceneError'),/第一组/)
 await field('target').fill('2')
 await field('target').press('Tab')
 assert.equal(await p.innerText('#sceneError'),'')
 await field('undo').click()
 assert.match(await p.innerText('#sceneError'),/第一组/)
 await field('redo').click()
 await p.click('#spatialEditor [type=submit]')
 const versions=await p.evaluate(()=>project().versions.map(v=>v.cfg))
 assert.deepEqual(versions[0].secondary,{sources:['key-1'],value:1})
 assert.equal(versions[1].version,3)
 assert.equal(versions[1].secondary,undefined)
 await click(p,'sceneEdit')
 assert.equal(await field('group2').isChecked(),true)
 await field('entity').selectOption('1')
 assert.equal(await field('group2').isChecked(),false)
})

async function openIslandTemplate(p){
 await click(p,'ideas')
 await click(p,'kitStart')
}

test('offline workshop: edit rules, place a local prefab, reject broken geometry and preserve the old revision',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await openIslandTemplate(p)
 const old=await p.evaluate(()=>JSON.stringify(newest(project())))
 assert.equal(JSON.parse(old).behaviors.counters[0].target,3)
 await click(p,'sceneEdit')
 const choose=name=>p.locator('[data-kit="'+name+'"]').click()
 const field=k=>p.locator('[data-k="'+k+'"]')
 const change=async(k,v)=>{
  await field(k).fill(String(v))
  await field(k).press('Tab')
 }
 const ok=()=>p.locator('#kitApply').isEnabled()
 assert.equal(await ok(),true,await p.locator('#kitTip').innerText())
 await choose('状态')
 await change('state.counters.0.target',2)
 await choose('undo')
 assert.equal(await field('state.counters.0.target').inputValue(),'3')
 await choose('redo')
 await choose('事件')
 assert.equal(await field('trigger.trigger').inputValue(),'interact')
 await choose('物体')
 await field('shape').selectOption('circle')
 await change('radius',0)
 assert.equal(await ok(),false)
 await choose('undo')
 await choose('预制件')
 await choose('save')
 await choose('place-0')
 assert.equal(await ok(),true,await p.locator('#kitTip').innerText())
 await choose('资源')
 assert.match(await p.locator('#kitFields').innerText(),/key-v1/)
 await p.click('#kitApply')
 const curr=await p.evaluate(()=>newest(project()))
 assert.equal(curr.behaviors.counters[0].target,2)
 assert.equal(curr.entities.length,9)
 assert.equal(curr.entities[8].components.collider.radius,4)
 assert.equal(curr.behaviors.events.at(-1).trigger.entity,curr.entities[8].id)
 assert.equal(await p.evaluate(()=>JSON.stringify(project().versions[1].cfg)),old)
})

async function escapeIsland(p,keys,touch=false){
 const {move,interact,score}=await startSpatial(p,touch)
 const use=async (key,ticks)=>{await move(key,ticks);await interact()}
 await use('w',40)
 assert.ok((await score()).includes('1/'+keys))
 await use('w',40)
 await move('w',20)
 await move('d',40)
 if(keys===3)await interact()
 assert.ok((await score()).includes(keys+'/'+keys))
 await use('d',40) // Unlock the door, then pick up the battery.
 await use('d',40)
 assert.match(await score(),/10s/)
 await use('d',40)
 assert.match(await score(),/1\/2/)
 await use('s',50)
 assert.match(await score(),/救援船/)
 await use('s',50)
 assert.match(await p.innerText('.result'),/挑战成功/)
 await click(p,'exitGame')
}

test('island escape: publish, remix three keys to two offline and finish both isolated releases',async t=>{
 mkdirSync('work/shots',{recursive:true})
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await openIslandTemplate(p)
 await p.evaluate(()=>{project().versions[0].q='私有测试文字'})
 const before=await p.evaluate(()=>newest(project()))
 await escapeIsland(p,3)
 const models=['actor','beacon','boat','door','floor','key','marker','wall']
 const original=await share(p,'island-original',true,models)
 assert.deepEqual(original.gift.cfg,before)
 assert.deepEqual(original.gift.line,[])
 const guest=await offline(b,t,original.url,true)
 await escapeIsland(guest,3,true)
 await click(guest,'remix')
 await guest.click('#fork [type=submit]')
 await click(guest,'sceneEdit')
 await guest.click('[data-kit="状态"]')
 const target=guest.locator('[data-k="state.counters.0.target"]')
 await target.fill('2')
 await target.press('Tab')
 await guest.click('#kitApply')
 const after=structuredClone(before)
 after.behaviors.counters[0].target=2
 after.behaviors.events.find(e=>e.id==='use-door').conditions[0].value=2
 assert.deepEqual(await guest.evaluate(()=>project().versions.map(v=>v.cfg)),[after,before])
 await escapeIsland(guest,2,true)
 const child=await share(guest,'island-remix',false,models)
 const {id,title,v,author}=original.gift
 assert.notEqual(child.gift.id,id)
 assert.notEqual(child.gift.pid,original.gift.pid)
 assert.deepEqual(child.gift.line,[{id,title,v,author}])
 for(const [release,cfg,keys] of [[original,before,3],[child,after,2]]){
   const reopened=await offline(b,t,release.url)
   assert.deepEqual(await reopened.evaluate(()=>gift.cfg),cfg)
   assert.equal(await reopened.isVisible('[data-a=remix]'),keys===3)
   if(release===child){
     const source=await reopened.innerText('.meta .lineage')
     assert.ok(source.includes(title+' · v'+v)&&source.includes(author))
   }
   await escapeIsland(reopened,keys)
   await reopened.close()
 }
})

test('3D orbit redraws the entire stage, restores exact pixels and works with touch',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 for(const touch of [false,true]){
  const p=await offline(b,t,url,touch)
  await p.click('[data-a=home]')
  await p.fill('#idea','做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去')
  await click(p,'create')
  await startSpatial(p,touch)
  const image=()=>p.locator('#board canvas').first().evaluate(c=>c.toDataURL())
  const press=async selector=>{
   const control=p.locator(selector)
   if(touch)await control.tap()
   else await control.click()
  }
  const turn=action=>press('[data-orbit='+action+']')
  const home=await image()
  await press('[data-orbit-toggle]')
  await turn('left')
  assert.ok(await image()!==home,'rotation changes the board')
  await turn('right')
  assert.ok(await image()===home,'the opposite step exactly restores the board')
  await turn('closer')
  assert.ok(await image()!==home,'zoom in changes the projection')
  await turn('reset')
  assert.ok(await image()===home,'reset restores the original colour and depth')
  await turn('farther')
  assert.ok(await image()!==home,'zoom out changes the projection')
  await press('[data-orbit-toggle]')
  assert.equal(await p.locator('.orbitPanel').isVisible(),false)
  // Repeated camera input must not starve the simulation and trigger a long-frame pause.
  await p.evaluate(()=>{
   document.querySelector('[data-orbit-toggle]').click()
   for(let i=0;i<6;i++){
    document.querySelector('[data-orbit=left]').click()
    ticks(6)
   }
   ticks(1)
  })
  assert.equal(await p.locator('#board').getAttribute('data-state'),'run')
  await p.close()
 }
})
