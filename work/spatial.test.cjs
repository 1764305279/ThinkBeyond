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
 await p.goto(file)
 // Deliver exact animation timestamps to the game only. All simulation runs in the real WASM.
 await p.evaluate(()=>{
   const raf=window.requestAnimationFrame.bind(window)
   let frame,now=performance.now()
   window.requestAnimationFrame=fn=>fn.name==='frame'?(frame=fn,0):raf(fn)
   performance.now=()=>now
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

async function play(p,{touch=false,rescue=false,skip=false,photo=''}={}){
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

async function share(p,name,allow){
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
 assert(!html.includes('GLTFExporter r180')&&!html.includes('私有测试文字'))
 const assets=Object.keys(json('models')).sort()
 assert.deepEqual(Object.keys(json('modelInfo')).sort(),assets)
 assert.deepEqual(assets,(name==='rescue3d'?['actor','beacon','boat','marker','stage']:['actor','door','key','marker','stage']).map(s=>s+'-v1'))
 return {url:pathToFileURL(file).href,gift}
}

test('3D editing, undo, keyboard, touchscreen, fixed releases and independent offline remix',async t=>{
 mkdirSync('work/shots',{recursive:true})
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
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
 await guest.fill('#forkidea','目标改为两把')
 await guest.click('#fork [type=submit]')
 await play(guest,{touch:true,skip:true})
 const child=await share(guest,'child3d',false)
 assert.equal(child.gift.line[0].id,original.gift.id)
 assert.equal(child.gift.line[0].author,original.gift.author)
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
 await p.fill('#idea','3D 灯塔救援，限时 30 秒')
 await click(p,'create')
 await play(p,{rescue:true,photo:'rescue3d'})
 const release=await share(p,'rescue3d',true)
 await play(await offline(b,t,release.url,true),{rescue:true,touch:true})
})

test('spatial draft preserves invalid input and selection, and rejects stale edits',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t)
 await p.fill('#idea','3D 密室')
 await click(p,'create')
 await click(p,'sceneEdit')
 const form=p.locator('#spatialEditor')
 await form.locator('[data-select=key-2]').click()
 await form.locator('summary').click()
 assert.match(await form.innerText('.sceneAsset'),/key-v1.*v1\s+SHA-256 [a-f0-9]{64}\s+授权信息 · ThinkBeyond original/)
 const z=form.locator('[name=z]')
 await z.fill('0')
 assert.match(await form.innerText('#sceneError'),/墙体/)
 await form.locator('[data-select=door]').click()
 await form.locator('[data-scene=locate]').click()
 assert.equal(await p.evaluate(()=>document.activeElement.name),'z')
 assert.equal(await z.inputValue(),'0')
 await z.fill('-0.85')
 assert.ok(await form.locator('[type=submit]').isDisabled())
 await z.fill('-1.2')
 await form.locator('[name=undo]').click()
 assert.equal(await z.inputValue(),'0')
 await form.locator('[name=redo]').click()
 assert.equal(await z.inputValue(),'-1.2')
 await p.evaluate(()=>localStorage.setItem(dbkey,JSON.stringify({...db,stats:{updated:{}}})))
 await form.locator('[type=submit]').click()
 assert.match(await form.innerText('#sceneError'),/已更新/)
 assert.equal(await p.evaluate(()=>project().versions.length),1)
 assert.equal(await z.inputValue(),'-1.2')
})

test('editor pixels select a visible ID without interacting or testing the revision',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(b,t,url,true)
 await p.fill('#idea','3D 密室')
 await click(p,'create')
 await click(p,'sceneEdit')
 const canvas=p.locator('#spatialEditor canvas')
 const point=await p.evaluate(()=>{
  const cfg=newest(project()),session=weft.spatial(cfg,spatialAssets())
  try{
   const {slots}=session.editorView(640,360)
   // Use an interior pixel so rounding a CSS touch coordinate cannot miss the mesh.
   const i=slots.findIndex((slot,i)=>slot===2&&[-1,1,-640,640,-641,641,639,-639].every(d=>slots[i+d]===2))
   return [i%640,Math.floor(i/640)]
  }finally{session.free()}
 })
 assert.ok(point[0]>=0)
 const bounds=await canvas.boundingBox()
 await p.touchscreen.tap(bounds.x+(point[0]+.5)*bounds.width/640,bounds.y+(point[1]+.5)*bounds.height/360)
 assert.equal(await p.getAttribute('#sceneSelection','data-selected'),'key-2')
 await canvas.tap({position:{x:20,y:20}})
 assert.equal(await p.inputValue('#spatialEditor [name=z]'),'-0.8')
 assert.ok(await p.isDisabled('#spatialEditor [name=undo]'))
 await p.tap('[data-scene=cancel]')
 assert.deepEqual(await p.evaluate(()=>[project().versions.length,playtested.has(project().versions[0])]),[1,false])
 await click(p,'sceneEdit')
 assert.equal(await p.getAttribute('#sceneSelection','data-selected'),'key-2')
})
