'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const launchBrowser=require('./browser.cjs')

const scene={
 version:2,mode:'scene',theme:'wood',time:30,
 entities:[
  {id:'item-1',kind:'key',x:160,y:180,visible:true,enabled:true},
  {id:'door',kind:'door',x:780,y:320,visible:true,enabled:false},
  {id:'key_2',kind:'key',x:490,y:270,visible:true,enabled:true}
 ],
 rules:[
  {event:'tap',source:'item-1',action:'take'},
  {event:'tap',source:'door',action:'win'},
  {event:'count',value:2,target:'door',action:'activate'},
  {event:'tap',source:'key_2',action:'take'}
 ]
}
const read=file=>readFileSync(join(__dirname,'src',file),'utf8')
const css=['style','studio','play','service','scene-editor'].map(name=>read(name+'.css')).join('\n')
const submit='#sceneEditor button[type=submit]'
const field=name=>'#sceneEditor [name="'+name+'"]'
const cmd=name=>'#sceneEditor [data-scene="'+name+'"]'

// Exercise the editor alone with a controllable validator, including the error path.
// The integrated browser tests cover the actual Rust scene validator.
async function editor(t,mobile=false){
 const browser=await launchBrowser()
 t.after(()=>browser.close())
 const viewport=mobile?{width:360,height:740}:{width:1400,height:900}
 const p=await browser.newPage({locale:'zh-CN',viewport,hasTouch:mobile,isMobile:mobile})
 await p.context().setOffline(true)
 const faults=[]
 p.on('pageerror',e=>faults.push(e.message))
 t.after(()=>assert.deepEqual(faults,[]))
 p.setDefaultTimeout(3500)
 await p.setContent(`<!DOCTYPE html><html lang="zh-CN"><meta name="viewport" content="width=device-width,initial-scale=1">
  <link id="appIcon" rel="icon" href="data:,"><style>${css}</style><dialog id="dialog"></dialog>
  <script>
   const weft={
    defaults:()=>({}),
    decode:prompt=>({cfg:{mode:Object.keys(adventures).find(mode=>adventures[mode].prompt===prompt)||
     (prompt==='泡泡对战'?'bubble':'chop')}}),
    decodeWater:()=>({cfg:{mode:'water'}}),validate:()=>window.problem||''
   }
   const art={wood:'data:,wood',sea:'data:,sea',sky:'data:,sky',neon:'data:,neon'}
   ${read('catalog.js')}
   ${read('arcade.js')}
   ${read('fish-ui.js')}
   ${read('scenes.js')}
   ${read('core.js')}
   ${read('duo.js')}
   function modal(title,body,cls){
    const d=$('#dialog')
    d.className=cls
    d.innerHTML='<div class="modalHead"><h2>'+title+'</h2><button>关闭</button></div>'+body
    d.showModal()
   }
   ${read('scene-editor.js')}
  </script></html>`)
 await p.evaluate(cfg=>{
  window.original=cfg
  window.applied=[]
  window.openDraft=()=>openSceneEditor(original,next=>{applied.push(next);document.querySelector('dialog').close()})
  openDraft()
 },scene)
 await p.waitForSelector('#sceneEditor')
 return p
}

test('雾港信号室 keeps signal and exit references through placement, undo and redo',async t=>{
 const p=await editor(t)
 await p.click(cmd('cancel'))
 const original=await p.evaluate(()=>{
  original=decode('雾港信号室，把第二枚信标移到左上角').cfg
  openDraft()
  return original
 })
 assert.equal(original.entities[1].x,120)
 assert.match(await p.innerText('#sceneSelection'),/信标/)
 await p.fill(field('target'),'2')
 await p.locator(field('target')).blur()
 await p.click(cmd('undo'))
 assert.equal(await p.inputValue(field('target')),'3')
 await p.click(cmd('redo'))
 assert.match(await p.innerText('.sceneRule'),/2 个对象后，出口解锁/)
 await p.click(submit)
 const [edited]=await p.evaluate(()=>applied)
 assert.deepEqual(edited,{...original,rules:original.rules.map(r=>r.event==='count'?{...r,value:2}:r)})
})

test('editing is isolated until apply, preserves references and never changes the finish role',async t=>{
 const p=await editor(t)
 assert.ok(await p.isDisabled(submit))
 await p.click('[data-select="key_2"]')
 await p.selectOption(field('kind'),'beacon')
 await p.click('[data-asset-confirm]')
 await p.selectOption(field('action'),'light')
 await p.fill(field('x'),'533')
 await p.fill(field('y'),'138')
 await p.click('[data-select="door"]')
 assert.ok(await p.isHidden(field('action')))
 assert.ok(await p.isDisabled(cmd('remove')))
 await p.selectOption(field('kind'),'boat')
 await p.click('[data-asset-confirm]')
 await p.selectOption(field('visibility'),'hidden')
 assert.ok(await p.isVisible('.sceneHidden[data-entity=door]'))
 await p.fill(field('time'),'60')
 await p.fill(field('target'),'1')
 await p.selectOption(field('theme'),'sea')
 assert.equal(await p.getAttribute('.sceneStage','data-theme'),'sea')
 await p.click(submit)
 const [saved]=await p.evaluate(()=>applied)
 const expected=structuredClone(scene)
 Object.assign(expected,{time:60,theme:'sea'})
 Object.assign(expected.entities[2],{kind:'beacon',x:533,y:138})
 Object.assign(expected.entities[1],{kind:'boat',visible:false})
 expected.rules[3].action='light'
 expected.rules[2].value=1
 assert.deepEqual(saved,expected)
 assert.deepEqual(await p.evaluate(()=>original),scene)
})

test('selection, issue links and asset confirmation refer to the same object',async t=>{
 const p=await editor(t,true)
 await p.setViewportSize({width:320,height:690})
 assert.deepEqual(await p.locator('.propertyGroup legend').allTextContents(),['外观','位置','目标'])
 await p.tap(cmd('asset'))
 await p.tap('[data-entity="key_2"]')
 assert.match(await p.innerText('#sceneAssetInfo'),/key_2/)
 assert.ok(await p.isVisible('#sceneAssetInfo svg'))
 await p.selectOption(field('kind'),'gem')
 assert.match(await p.innerText('.assetConfirm'),/key_2.*钥匙.*宝石/s)
 await p.tap('[data-asset-cancel]')
 assert.equal(await p.inputValue(field('kind')),'key')
 assert.ok(await p.isDisabled(cmd('undo')))
 assert.ok(await p.isDisabled(submit))
 await p.selectOption(field('kind'),'gem')
 await p.tap('[data-asset-confirm]')
 assert.match(await p.innerText('#sceneAssetInfo'),/宝石/)
 await p.tap(cmd('undo'))
 assert.match(await p.innerText('#sceneAssetInfo'),/钥匙/)
 await p.tap(cmd('redo'))
 await p.fill(field('x'),'160')
 await p.fill(field('y'),'180')
 await p.tap('[data-select="door"]')
 assert.ok(await p.locator('#dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 assert.equal(await p.getAttribute(field('x'),'aria-invalid'),null)
 await p.tap('#sceneIssues [data-issue-field=x]')
 assert.equal(await p.getAttribute('[data-select="key_2"]','aria-pressed'),'true')
 assert.equal(await p.evaluate(()=>document.activeElement.name),'x')
 await p.fill(field('x'),'490')
 await p.fill(field('time'),'121')
 await p.tap('#sceneIssues [data-issue-field=time]')
 assert.equal(await p.getAttribute('[data-entity="key_2"]','aria-pressed'),'true')
 await p.fill(field('time'),'30')
 await p.tap(submit)
 const [saved]=await p.evaluate(()=>applied)
 assert.equal(saved.entities[0].kind,'key')
 assert.equal(saved.entities[2].kind,'gem')
 assert.deepEqual(saved.rules,scene.rules)
})

test('pointer drag is a single undo step, keyboard movement clamps to logical bounds',async t=>{
 const p=await editor(t)
 const board=await p.locator('.sceneStage').boundingBox()
 const point=(x,y)=>[board.x+x*board.width/960,board.y+y*board.height/540]
 const obj=p.locator('[data-entity=item-1]')
 await obj.evaluate(el=>el.addEventListener('pointerdown',e=>window.activePointer=e.pointerId,{once:true}))
 await p.mouse.move(...point(160,180))
 await p.mouse.down()
 await p.mouse.move(...point(225,260))
 assert.ok(await p.isDisabled(submit))
 await obj.evaluate(el=>el.releasePointerCapture(window.activePointer))
 await p.mouse.up()
 assert.equal(await p.inputValue(field('x')),'160')
 assert.equal(await p.inputValue(field('y')),'180')
 assert.ok(await p.isDisabled(cmd('undo')))
 await p.mouse.move(...point(160,180))
 await p.mouse.down()
 await p.mouse.move(...point(330,400),{steps:12})
 await p.mouse.up()
 assert.equal(await p.inputValue(field('x')),'330')
 assert.equal(await p.inputValue(field('y')),'400')
 await p.click(cmd('undo'))
 assert.equal(await p.inputValue(field('x')),'160')
 assert.ok(await p.isDisabled(cmd('undo')))
 await p.click(cmd('redo'))
 await obj.press('ArrowRight')
 assert.equal(await p.inputValue(field('x')),'331')
 await obj.press('Shift+ArrowLeft')
 assert.equal(await p.inputValue(field('x')),'321')
 await obj.press('Control+z')
 assert.equal(await p.inputValue(field('x')),'331')
 await p.fill(field('x'),'900')
 await obj.press('ArrowRight')
 assert.equal(await p.inputValue(field('x')),'900')
 await p.click(cmd('cancel'))
 assert.deepEqual(await p.evaluate(()=>applied),[])
 await p.evaluate(()=>openDraft())
 assert.equal(await p.inputValue(field('x')),'160')
 assert.ok(await p.isDisabled(cmd('undo')))
})

test('object list and numeric edits keep keyboard movement, undo and redo accessible',async t=>{
 const p=await editor(t)
 await p.click('[data-select="key_2"]')
 await p.keyboard.press('Shift+ArrowDown')
 assert.equal(await p.inputValue(field('y')),'280')
 await p.fill(field('x'),'520')
 await p.keyboard.press('Enter')
 await p.keyboard.press('Control+z')
 assert.equal(await p.inputValue(field('x')),'490')
 await p.click(cmd('undo'))
 assert.equal(await p.inputValue(field('y')),'270')
 await p.keyboard.press('Control+y')
 assert.equal(await p.inputValue(field('y')),'280')
 await p.keyboard.press('Control+Shift+z')
 assert.equal(await p.inputValue(field('x')),'520')
 assert.deepEqual(await p.evaluate(()=>applied),[])
})

test('rejects overlap, invalid numbers and engine errors without applying or losing the edit',async t=>{
 const p=await editor(t)
 for(const [name,value] of [['x','59'],['x','901'],['y',''],['y','399.5'],['time','121'],['target','3']]){
  await p.fill(field(name),value)
  assert.ok(await p.isDisabled(submit))
  assert.ok(await p.textContent('#sceneError'))
  await p.click(cmd('undo'))
 }
 await p.fill(field('x'),'490')
 await p.fill(field('y'),'270')
 assert.match(await p.textContent('#sceneError'),/太近/)
 assert.ok(await p.isDisabled(submit))
 await p.fill(field('y'),'358')
 assert.ok(await p.isEnabled(submit))
 await p.evaluate(()=>{window.problem='请检查规则'})
 await p.click(submit)
 assert.equal(await p.textContent('#sceneError'),'请检查规则')
 assert.deepEqual(await p.evaluate(()=>applied),[])
 await p.evaluate(()=>{window.problem=''})
 await p.fill(field('y'),'359')
 await p.click(submit)
 assert.equal(await p.evaluate(()=>applied[0].entities[0].y),359)
})

test('adding and deleting objects respects bounds, referential integrity and the threshold',async t=>{
 const p=await editor(t)
 await p.click(cmd('remove'))
 assert.equal(await p.inputValue(field('target')),'1')
 await p.click('[data-select="key_2"]')
 assert.ok(await p.isDisabled(cmd('remove')))
 await p.click(cmd('undo'))
 assert.equal(await p.inputValue(field('target')),'2')
 for(let i=3;i<12;i++)await p.click(cmd('add'))
 assert.ok(await p.isDisabled(cmd('add')))
 assert.equal(await p.locator('[data-entity]').count(),12)
 assert.ok(await p.isEnabled(submit))
 await p.click(cmd('remove'))
 await p.click(cmd('add'))
 await p.click(submit)
 const cfg=await p.evaluate(()=>applied[0])
 const ids=cfg.entities.map(e=>e.id)
 assert.equal(new Set(ids).size,12)
 assert.deepEqual(cfg.rules.filter(r=>r.event==='tap').map(r=>r.source),ids)
 assert.equal(cfg.rules.filter(r=>r.event==='count').length,1)
 for(const [i,a] of cfg.entities.entries()){
  for(const b of cfg.entities.slice(i+1))assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=88)
 }
})

test('touch selection and controls stay usable in narrow portrait and landscape layouts',async t=>{
 const p=await editor(t,true)
 await p.tap('[data-entity=door]')
 assert.ok(await p.isVisible(field('visibility')))
 await p.tap('[data-select="key_2"]')
 await p.fill(field('x'),'605')
 await p.tap(cmd('add'))
 for(const [width,height] of [[320,640],[390,844],[844,390],[1024,700]]){
  await p.setViewportSize({width,height})
  const dims=await p.evaluate(()=>{
   const d=document.querySelector('dialog')
   const r=document.querySelector('.sceneStage').getBoundingClientRect()
   return {overflow:d.scrollWidth-d.clientWidth,ratio:r.width/r.height,box:d.getBoundingClientRect().width}
  })
  assert.ok(dims.overflow<=1)
  assert.ok(Math.abs(dims.ratio-16/9)<.01)
  assert.ok(dims.box<=width)
 }
 await p.setViewportSize({width:360,height:740})
 await p.tap(submit)
 const cfg=await p.evaluate(()=>applied[0])
 assert.equal(cfg.entities[2].x,605)
 assert.equal(cfg.entities.length,4)
})

test('object search by name or ID leaves the draft and selection intact',async t=>{
  const p=await editor(t)
  const search='#sceneEditor input[type=search]'
  await p.fill(search,'KEY_2')
  assert.equal(await p.locator('[data-select]:visible').count(),1)
  await p.click('[data-select="key_2"]')
  await p.fill(search,'大门')
  assert.ok(await p.isVisible('[data-select="door"]'))
  await p.fill(search,'无结果')
  assert.ok(await p.isVisible('.sceneEmpty'))
  await p.press(search,'Enter')
  assert.equal(await p.inputValue(field('x')),'490')
  assert.ok(await p.isDisabled(submit))
  assert.ok(await p.isDisabled(cmd('undo')))
})

test('search keys stay in the field and picking a filtered object reveals its row',async t=>{
 const p=await editor(t)
 const search='#sceneEditor input[type=search]'
 await p.fill(field('x'),'220')
 await p.fill(search,'door')
 await p.press(search,'Enter')
 assert.deepEqual(await p.evaluate(()=>applied),[])
 await p.press(search,'Control+z')
 assert.equal(await p.inputValue(field('x')),'220')
 await p.fill(search,'door')
 await p.click('[data-entity="key_2"]')
 assert.equal(await p.inputValue(search),'')
 assert.ok(await p.isVisible('[data-select="key_2"][aria-pressed=true]'))
})
