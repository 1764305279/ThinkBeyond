'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const launch=require('./browser.cjs')
const html=path.resolve(__dirname,'../outputs/ThinkBeyond.html')
const action=id=>'[data-a="'+id+'"]'
const click=(p,id)=>p.locator(action(id)).first().click()

// Advance only the game's animation clock. All movement comes from browser input.
async function page(t,browser,file=html,mobile=false){
 const p=await browser.newPage({offline:true,reducedMotion:'reduce',hasTouch:mobile,isMobile:mobile,
  viewport:mobile?{width:390,height:844}:{width:1300,height:815}})
 p.setDefaultTimeout(4000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 t.after(()=>assert.deepEqual(errors,[]))
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame.bind(window)
  let callback=null,now=0
  window.requestAnimationFrame=fn=>{
   if(fn.name!=='frame')return raf(fn)
   callback=fn
   return -1
  }
  const cancel=cancelAnimationFrame.bind(window)
  window.cancelAnimationFrame=id=>{if(id===-1){callback=null;now=0}else cancel(id)}
  window.advanceGame=ticks=>{
   now||=performance.now()
   while(ticks>0&&callback){
    const n=Math.min(20,ticks)
    const f=callback;callback=null
    f(now+=n*1000/60);ticks-=n
   }
  }
 })
 await p.goto(pathToFileURL(file).href)
 return p
}
const advance=(p,ticks)=>p.evaluate(n=>advanceGame(n),ticks)
async function start(p){
 await click(p,'run')
 await p.waitForSelector('#board[data-state=run]')
}
async function route(p,coast=false,touch=false,target=coast?2:3){
 const cdp=touch?await p.context().newCDPSession(p):null
 const finger=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 async function walk(key,ticks){
  if(touch){
   const r=await p.locator('.joystick').boundingBox()
   const [x,y]={w:[0,-1],s:[0,1],a:[-1,0],d:[1,0]}[key]
   await finger('touchStart',[{id:1,x:r.x+r.width*(.5+.4*x),y:r.y+r.height*(.5+.4*y)}])
  }else await p.keyboard.down(key)
  await advance(p,ticks)
  if(touch)await finger('touchEnd',[])
  else await p.keyboard.up(key)
 }
 async function use(n){
  if(touch)await p.tap('[data-move=use_item]')
  else await p.keyboard.press('e')
  await advance(p,2)
  assert.equal(await p.textContent('#score'),n+' / '+target)
 }
 await walk('w',36)
 await walk('a',57)
 if(coast)await walk('w',42)
 await use(1);await use(1)
 if(coast)await walk('s',42)
 await walk('d',114)
 if(coast)await walk('w',42)
 await use(2)
 await walk('w',coast?18:60)
 await walk('a',57)
 if(target===3)await use(3)
 await walk('w',54)
 await use(target)
 assert.match(await p.textContent('#curtain'),/挑战成功/)
}
async function publish(p,dest){
 await click(p,'publish')
 await p.check('#publishForm [name=confirm]')
 await p.check('#publishForm [name=allow]')
 await p.click('#publishForm [type=submit]')
 const download=p.waitForEvent('download')
 await click(p,'export')
 await (await download).saveAs(dest)
 const data=fs.readFileSync(dest,'utf8')
 assert.doesNotMatch(data,/PRIVATE_TEST|id="modelScript"|id="modelWasm"|data-spatial="coast1"/)
 assert.equal(data.match(/data-spatial="ruins1"/g).length,1)
}
test('3D creators edit a private copy, validate, undo, play and share independent offline revisions',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tb-quest-'))
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}))
 const original=path.join(tmp,'original.html'),child=path.join(tmp,'child.html')
 const p=await page(t,b)
 await p.click('[data-id=space]')
 assert.equal(await p.locator('.quests img').count(),2)
 await p.click('[data-id=ruins1]')
 await click(p,'spatialEdit')
 const field=key=>p.locator('#spatialEdit [name='+key+']')
 await field('object').selectOption('1')
 await field('z').fill('0')
 assert.match(await p.textContent('#dialog #err'),/重叠/)
 assert.equal(await p.isDisabled('#spatialEdit [type=submit]'),true)
 await p.click('[data-command=undo]')
 assert.equal(await field('z').inputValue(),'-1.3')
 const marker=p.locator('[data-pin="1"]')
 const r=await marker.boundingBox()
 await p.mouse.move(r.x+r.width/2,r.y+r.height/2)
 await p.mouse.down();await p.mouse.move(r.x+r.width/2+14,r.y+r.height/2);await p.mouse.up()
 const x=await field('x').inputValue()
 assert.ok(+x>0)
 await p.click('[data-command=undo]')
 assert.equal(await field('x').inputValue(),'0')
 await p.click('[data-command=redo]')
 assert.equal(await field('x').inputValue(),x)
 await p.click('[data-command=undo]')
 await field('time').fill('45')
 await p.click('#spatialEdit [type=submit]')
 assert.equal(await p.evaluate(()=>newest(project()).time),45)
 await p.fill('#say','30 秒并加入 PRIVATE_TEST 敌人')
 await click(p,'send')
 assert.equal(await p.evaluate(()=>project().versions.length),2)
 assert.match(await p.textContent('#err'),/模板/)
 await click(p,'publish')
 assert.match(await p.textContent('#dialog'),/先试玩/)
 await click(p,'cancel')
 await start(p)
 await p.keyboard.press('p')
 assert.equal(await p.getAttribute('#board','data-state'),'pause')
 await start(p)
 await route(p)
 await click(p,'exitGame')
 await publish(p,original)
 const m=await page(t,b,original,true)
 await start(m)
 await route(m,false,true)
 await click(m,'exitGame')
 await click(m,'remix')
 await m.fill('#forkidea','把目标改为两把')
 await m.click('#fork [type=submit]')
 assert.deepEqual(await m.evaluate(()=>[newest(project()).target,project().line[0].author,gift.cfg.target]),[2,'星野',3])
 await start(m)
 await route(m,false,true,2)
 await click(m,'exitGame')
 await publish(m,child)
 const copy=await page(t,b,child)
 assert.deepEqual(await copy.evaluate(()=>[gift.cfg.target,gift.line[0].author,gift.line[0].v,gift.cfg.time]),[2,'星野',1,45])
 await start(copy)
 await route(copy,false,false,2)
})
test('lighthouse template, explicit prompt, restart, timeout and missing model protect drafts',async t=>{
 const b=await launch()
 t.after(()=>b.close())
 const p=await page(t,b)
 await p.fill('#idea','3D 两座灯塔亮起后出现救援船，限时 10 秒')
 await click(p,'create')
 await start(p)
 await advance(p,605)
 assert.match(await p.textContent('#curtain'),/时间到/)
 await start(p)
 await route(p,true)
 await click(p,'exitGame')
 await click(p,'restart')
 await p.waitForSelector('#board[data-state=run]')
 await advance(p,3)
 assert.equal(await p.textContent('#score'),'0 / 2')
 await click(p,'exitGame')
 await p.evaluate(()=>packNode('coast1').textContent='broken')
 await p.fill('#say','限时 30 秒')
 await click(p,'send')
 assert.match(await p.textContent('#err'),/coast1/)
 assert.equal(await p.evaluate(()=>project().versions.length),1)
})
