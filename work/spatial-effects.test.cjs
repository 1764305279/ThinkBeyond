'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {mkdirSync,readFileSync,writeFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const launch=require('./browser.cjs')
const output=resolve('outputs/spatial-effects')
const editor=resolve('outputs/ThinkBeyond.html')
const press=(p,name)=>p.locator('[data-a='+name+']').first().click()
const draft=p=>p.evaluate(()=>newest(project()))
const gallery='dialog.spatialFx'
const keys={version:1,interact:{style:'nova',asset:'fx-ps-coin-pickup-glint'},
 unlock:{style:'orbit',asset:'fx-ps-arcane-magic-ring'}}
const beacons={version:1,interact:{style:'helix',asset:'fx-ps-level-up-pillar'},
 unlock:{style:'fountain',asset:'fx-ps-water-splash'}}

async function offline(t,b,file=editor,options={}){
 const p=await b.newPage({offline:true,viewport:{width:1280,height:800},...options})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('unexpected network request')})
 t.after(()=>assert.deepEqual(errors,[]))
 p.setDefaultTimeout(10000)
 await p.goto(pathToFileURL(file).href,{timeout:60000})
 return p
}

async function select(p,event,{style,asset}){
 const d=p.locator(gallery)
 await d.locator('[data-trigger]').selectOption(event)
 await d.locator('[data-style='+style+']').click()
 await d.locator('input[type=search]').fill(asset)
 await d.locator('[data-motif="'+asset+'"]').click()
 await d.locator('.motifStage canvas[data-asset="'+asset+'"]').waitFor()
}

// A procedural flash alone would still pass the motion check. Verify the
// selected WebP sheets also affect the pixels in an isolated player.
async function verifyAtlases(p){
 const sampled=await p.evaluate(async()=>{
  const session=weft.spatial(gift.cfg,spatialAssets())
  try{
   const events=['interact','unlock']
   const draw=event=>session.previewEffect(event,.4,false,640,360)
   const fallback=events.map(event=>draw(event).slice())
   await loadSpatialEffects(session,gift.cfg)
   return events.map((event,i)=>draw(event).some((value,j)=>value!==fallback[i][j]))
  }finally{session.free()}
 })
 assert.deepEqual(sampled,[true,true])
}

// Control the timestamps of the game loop. Movement, interaction, timing and
// rendering all run through the same WASM path as an ordinary playing session.
async function play(p,{rescue=false,remix=false,touch=false,save=''}={}){
 await p.evaluate(()=>{
  const raf=window.requestAnimationFrame.bind(window),clock=performance.now.bind(performance)
  let draw,now=clock()
  window.requestAnimationFrame=fn=>fn.name==='frame'?(draw=fn,0):raf(fn)
  performance.now=()=>now
  window.restoreTime=()=>{window.requestAnimationFrame=raf;performance.now=clock}
  window.ticks=n=>{
   while(n>0){
    const count=Math.min(n,6),cb=draw
    draw=null
    now+=count*1000/60
    cb(now)
    n-=count
   }
  }
 })
 await press(p,'run')
 await p.waitForSelector('#board[data-state=run]')
 await p.evaluate(()=>ticks(1))
 async function move(key,n){
  if(touch){
   const r=await p.locator('[data-move='+key+']').boundingBox()
   await p.mouse.move(r.x+r.width/2,r.y+r.height/2)
   await p.mouse.down()
  }else await p.keyboard.down(key)
  await p.evaluate(count=>ticks(count),n)
  if(touch)await p.mouse.up()
  else await p.keyboard.up(key)
 }
 async function use(){
  if(touch)await p.tap('[data-move=use]')
  else await p.keyboard.press('e')
  await p.evaluate(()=>ticks(1))
 }
 // After a successful action the object state is permanent. Compare the flash
 // and its settled frame in that object's quadrant, excluding other floating keys.
 async function capture(event,enabled){
  const {png,changed}=await p.locator('#surface').evaluate((c,{event,save})=>{
   const ctx=c.getContext('2d'),w=c.width,h=c.height
   const read=()=>ctx.getImageData(event==='interact'?0:Math.floor(w*.65),0,Math.floor(w*.35),h/2).data
   ticks(17)
   const before=read(),png=save?c.toDataURL('image/png').split(',')[1]:null
   ticks(180)
   const after=read()
   let changed=0
   for(let i=0;i<after.length;i+=4){
    if(Math.abs(after[i]-before[i])+Math.abs(after[i+1]-before[i+1])+Math.abs(after[i+2]-before[i+2])>15)changed++
   }
   return {png,changed}
  },{event,save})
  if(enabled)assert.ok(changed>50,event+' changed only '+changed+' pixels')
  else assert.equal(changed,0,'disabled pickup still animated')
  if(save)writeFileSync(resolve(output,save+'-'+event+'.png'),Buffer.from(png,'base64'))
 }
 await move('w',69)
 await use()
 assert.match(await p.innerText('#score'),/^1 \//)
 await capture('interact',!remix)
 await move('w',21)
 if(!rescue&&!remix){
  await move('d',80);await move('s',24);await use()
  assert.equal(await p.innerText('#score'),'2 / 3')
  await move('w',24);await move('d',52)
 }else await move('d',132)
 await move('s',90);await move('d',7);await use()
 assert.equal(await p.innerText('#score'),rescue?'前往救援船':'前往大门')
 await capture('unlock',true)
 await move('d',21);await move('w',90);await use()
 assert.match(await p.innerText('.result'),/挑战成功/)
 await press(p,'exitGame')
 await p.evaluate(()=>restoreTime())
}

async function publish(p,name,cfg,allow=true){
 await p.evaluate(()=>{project().versions[0].q='私有特效测试标记'})
 await press(p,'publish')
 await p.setChecked('#publishForm [name=allow]',allow)
 await p.check('#publishForm [name=confirm]')
 await p.click('#publishForm [type=submit]')
 const [download]=await Promise.all([p.waitForEvent('download'),press(p,'export')])
 const file=resolve(output,'ThinkBeyond-'+name+'.html')
 await download.saveAs(file)
 const html=readFileSync(file,'utf8')
 const json=id=>JSON.parse(html.split('id="'+id+'">')[1].split('</script>')[0])
 const gift=json('gift')
 assert.deepEqual(gift.cfg,cfg)
 assert.ok(!html.includes('私有特效测试标记')&&!html.includes('id="kitData"')&&!html.includes('id="modelScript"'))
 assert.ok(!('versions' in gift||'q' in gift))
 const models=name==='Beacons'?['actor','beacon','boat','marker','stage']:['actor','door','key','marker','stage']
 assert.deepEqual(Object.keys(json('models')).sort(),models.map(id=>id+'-v1'))
 const media=json('mediaLibrary')
 const selected=[cfg.fx3d?.interact?.asset,cfg.fx3d?.unlock?.asset].filter(Boolean)
 assert.deepEqual(media.map(m=>m.id).sort(),[...new Set(selected)].sort())
 for(const m of media)assert.match(m.src,/^data:image\/webp;base64,/)
 return {file,gift}
}

test('3D gallery creates a room, edits a second event and preserves isolated offline versions',async t=>{
 mkdirSync(output,{recursive:true})
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(t,b)
 await p.click('[data-a=mediaBrowse][data-id=spatial]')
 await p.selectOption(gallery+' [data-draft]','new0')
 await select(p,'interact',keys.interact)
 await p.click(gallery+' [data-use]')
 const initial=await draft(p)
 assert.deepEqual(initial.fx3d.interact,keys.interact)
 assert.ok(initial.fx3d.unlock)
 await press(p,'spatialEffects')
 await select(p,'unlock',keys.unlock)
 await p.click(gallery+' [data-use]')
 const cfg={...initial,fx3d:keys}
 assert.deepEqual(await draft(p),cfg)
 await press(p,'undo')
 assert.deepEqual(await draft(p),initial)
 await press(p,'redo')
 assert.deepEqual(await draft(p),cfg)
 await play(p,{save:'Keys'})
 const original=await publish(p,'Keys',cfg)
 await p.close()
 const guest=await offline(t,b,original.file,{hasTouch:true,viewport:{width:844,height:390}})
 await verifyAtlases(guest)
 await play(guest,{touch:true})
 await guest.setViewportSize({width:1280,height:800})
 await press(guest,'remix')
 await guest.fill('#forkidea','目标改为两把')
 await guest.click('#fork [type=submit]')
 assert.deepEqual((await draft(guest)).fx3d,keys)
 await press(guest,'spatialEffects')
 await guest.selectOption(gallery+' [data-trigger]','interact')
 await guest.uncheck(gallery+' [data-toggle]')
 await guest.click(gallery+' [data-use]')
 const next=await draft(guest)
 assert.deepEqual(next.fx3d,{version:1,unlock:keys.unlock})
 await play(guest,{remix:true})
 const child=await publish(guest,'Keys-remix',next,false)
 const {id,title,v,author}=original.gift
 assert.deepEqual(child.gift.line,[{id,title,v,author}])
 assert.notEqual(child.gift.pid,original.gift.pid)
 await guest.close()
 for(const [release,target] of [[original,3],[child,2]]){
  const fresh=await offline(t,b,release.file)
  assert.deepEqual(await fresh.evaluate(()=>gift),release.gift)
  assert.equal(await fresh.evaluate(()=>sceneGoal(gift.cfg).value),target)
  assert.equal(await fresh.isVisible('[data-a=remix]'),target===3)
  if(target===2)await play(fresh,{remix:true})
  await fresh.close()
 }
})

test('3D lighthouse draft keeps its defaults on cancel, then lights both beacons and reveals the boat offline',async t=>{
 mkdirSync(output,{recursive:true})
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(t,b)
 await press(p,'home')
 await p.fill('#idea','3D 灯塔救援')
 await press(p,'create')
 const cfg=await draft(p)
 assert.deepEqual(cfg.fx3d,beacons)
 await press(p,'spatialEffects')
 await p.uncheck(gallery+' [data-toggle]')
 await p.click(gallery+' [data-dismiss]')
 assert.deepEqual(await draft(p),cfg)
 await play(p,{rescue:true,save:'Beacons'})
 const release=await publish(p,'Beacons',cfg)
 await p.close()
 const guest=await offline(t,b,release.file)
 await verifyAtlases(guest)
 await play(guest,{rescue:true})
})

test('legacy 3D drafts keep both events off until explicitly selected, even after filtering and cancel',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(t,b)
 const legacy=await p.evaluate(()=>{
  const {cfg}=decode(sceneExamples[2])
  delete cfg.fx3d
  makeProject(sceneExamples[2],cfg)
  return cfg
 })
 const d=p.locator(gallery)
 await press(p,'spatialEffects')
 assert.equal(await d.locator('[data-toggle]').isChecked(),false)
 await select(p,'unlock',keys.unlock)
 await d.locator('input[type=search]').fill('no-atlas-matches-this')
 await d.locator('[data-clear]').waitFor()
 assert.equal(await d.locator('.motifStage canvas').getAttribute('data-asset'),keys.unlock.asset)
 await d.locator('input[type=search]').press('Escape')
 await d.waitFor({state:'detached'})
 assert.deepEqual(await draft(p),legacy)
 await press(p,'spatialEffects')
 await select(p,'unlock',keys.unlock)
 await d.locator('[data-use]').click()
 assert.deepEqual(await draft(p),{...legacy,fx3d:{version:1,unlock:keys.unlock}})
 await press(p,'undo')
 assert.deepEqual(await draft(p),legacy)
})

test('restoring the same 3D event before applying does not create a revision',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(t,b)
 await press(p,'home')
 await p.fill('#idea','3D 密室')
 await press(p,'create')
 const initial=await draft(p)
 await press(p,'spatialEffects')
 const d=p.locator(gallery)
 await d.locator('[data-toggle]').uncheck()
 await d.locator('[data-toggle]').check()
 await d.locator('[data-use]').click()
 assert.equal(await p.evaluate(()=>project().versions.length),1)
 assert.deepEqual(await draft(p),initial)
 await d.getByText('这组特效已在使用中。').waitFor()
})

for(const [problem,message] of [
 ['undecodable',/三维特效图集加载失败/],
 ['mismatched',/三维特效图集尺寸不匹配/]
])test(problem+' cached atlas leaves the draft editable and retries from the original sheet',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(t,b)
 await press(p,'home')
 await p.fill('#idea','3D 密室')
 await press(p,'create')
 const initial=await draft(p)
 await p.evaluate(problem=>{
  const {asset}=newest(project()).fx3d.interact
  const entry=mediaEntries().get(asset)
  const image=new Image()
  image.src=problem==='undecodable'?'data:image/webp;base64,AAAA':document.createElement('canvas').toDataURL()
  mediaImages.set(entry.id,image)
 },problem)
 await press(p,'run')
 await p.getByText(message).waitFor()
 assert.equal(await p.evaluate(()=>editingLocked()||!!lastPlaytest),false)
 assert.deepEqual(await draft(p),initial)
 await p.getByRole('button',{name:'重新加载'}).click()
 await p.waitForSelector('#board[data-state=run]')
 await press(p,'pause')
 await press(p,'exitGame')
})

test('3D gallery fits small touch screens and respects reduced motion until replay',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await offline(t,b,editor,{hasTouch:true,reducedMotion:'reduce',viewport:{width:390,height:844}})
 await p.tap('[data-a=fxBrowse]')
 await p.tap('[data-kind=spatial]')
 const d=p.locator(gallery)
 await d.locator('[data-draft]').selectOption('new1')
 await d.locator('[data-style=orbit]').tap()
 await d.locator('input[type=search]').fill('奥术法阵')
 await d.locator('[data-motif="'+keys.unlock.asset+'"]').tap()
 const canvas=d.locator('.motifStage canvas[data-asset="'+keys.unlock.asset+'"]')
 await canvas.waitFor()
 for(const width of [320,390,768,1024,1280]){
  await p.setViewportSize({width,height:680})
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+2&&el.clientWidth<=innerWidth),String(width))
 }
 await p.setViewportSize({width:320,height:600})
 const still=await canvas.evaluate(c=>c.toDataURL())
 assert.ok(still.length>3000)
 assert.ok(await canvas.evaluate(async (c,still)=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  return c.toDataURL()===still
 },still))
 await d.locator('[data-replay]').tap()
 await p.waitForFunction(before=>document.querySelector('.spatialFx .motifStage canvas').toDataURL()!==before,still)
 await d.locator('[data-use]').tap()
 const cfg=await draft(p)
 assert.equal(cfg.entities.at(-1).kind,'boat')
 assert.deepEqual(cfg.fx3d.interact,keys.unlock)
})
