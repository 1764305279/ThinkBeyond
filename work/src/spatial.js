// Editor labels and platform controls. Rust owns the world, camera, focus and victory.
const places={
 ruins1:{title:'钥匙密室',name:'浮空遗迹',prompt:'3D 密室，60 秒内找齐三把钥匙开门',unit:'把钥匙',verb:'收集',item:'钥匙',exit:'大门',finish:'开门'},
 coast1:{title:'灯塔救援',name:'晨光海岸',prompt:'3D 点亮两座灯塔后出现救援船，限时 60 秒',unit:'座灯塔',verb:'点亮',item:'灯塔',exit:'救援船',finish:'登船'}
}
const isSpatial=c=>c?.mode==='scene3d'
const spatialIntent=(text,old,forced)=>isSpatial(old)||forced==='scene3d'||/3\s*d|三维/i.test(text.normalize('NFKC'))
const packNode=pack=>Object.hasOwn(places,pack)&&document.querySelector('script[data-spatial="'+pack+'"]')
const place=c=>places[c.pack]
const spatialEdits=c=>['目标改为 '+(c.target>1?c.target-1:c.objects.length-1)+' 个',c.time===45?'限时 60 秒':'限时 45 秒']
function spatialGoal(c){
 const p=place(c)
 return c.time+' 秒内'+p.verb+' '+c.target+' '+p.unit+'，再靠近'+p.exit+p.finish
}
function spatialTabs(){
 const packs=Object.keys(places).filter(packNode)
 if(!packs.length)return ''
 return `<div class="dimension" role="group" aria-label="游戏开发模式">
  <button data-a="dimension" data-id="flat" aria-pressed="true">${icon('monitor',16)}2D 游戏开发</button>
  <button data-a="dimension" data-id="space" aria-pressed="false"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/></svg>3D 游戏开发</button>
 </div>
 <div class="quests" hidden>${packs.map(id=>`<button data-a="quest" data-id="${id}">
 <img src="${packNode(id).dataset.cover}" alt=""><span><b>${places[id].title}</b>${icon('arrow',16)}</span></button>`).join('')}</div>`
}
function chooseDimension(space){
 const el=$('#idea'),select=$('#mode')
 document.querySelectorAll('.dimension button').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.id==='space')===space)))
 if(!$('.quests'))return
 $('.quests').hidden=!space
 $('.samples').hidden=space
 $('.random').hidden=space
 select.value=space?'scene3d':''
 el.placeholder=space?'直接选择上方模板，或描述一关，如 3D 密室，30 秒内找齐三把钥匙开门…':'例如，让纸飞机穿越云海，收集 10 颗星星就能通关…'
 $('#err').textContent=''
}
function openLevel(c){
 const node=packNode(c.pack)
 if(!node)throw new Error(c.pack+' · 缺少关卡模型，请用完整创作台打开。')
 const g=weft.newGame(c)
 try{
  let data
  try{data=Uint8Array.from(atob(node.textContent),ch=>ch.charCodeAt(0))}
  catch{throw new Error(c.pack+' · 关卡模型编码损坏，请重新获取文件。')}
  g.loadAsset(data)
  return g
 }catch(err){g.free();throw err}
}
// Validate a new draft before it is stored, including the actual asset shipped with this page.
function spatialProblem(c){
 if(!isSpatial(c))return ''
 try{openLevel(c).free();return ''}
 catch(err){return err.message}
}
function blitSpatial(ctx,g,overview=false){
 const {width,height}=ctx.canvas
 ctx.putImageData(new ImageData(g.pixels(width,height,overview),width,height),0,0)
}
function spatialOverlay(){
 return `<div class="spatialPads">
 <div class="joystick" role="group" aria-label="移动摇杆"><i></i></div>
 <div class="questKeys"><button type="button" data-move="sprint">冲刺</button>
 <button type="button" data-move="jump">跳跃</button>
 <button type="button" data-move="use_item">交互</button></div>
 <div class="mission" role="status"></div></div>`
}
function spatialController(board,c){
 const canvas=board.querySelector('canvas'),stick=board.querySelector('.joystick'),knob=stick.querySelector('i')
 const pad=board.querySelector('.questKeys'),use=pad.querySelector('[data-move=use_item]'),mission=board.querySelector('.mission')
 const keyMap={KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',ArrowUp:'up',ArrowDown:'down',ArrowLeft:'ccw',ArrowRight:'cw',
  ShiftLeft:'sprint',ShiftRight:'sprint',KeyE:'use_item',KeyF:'use_item',Space:'jump'}
 const held=new Map(),pending=new Set()
 let drag=null,axis=null,lx=0,ly=0,dx=0,dy=0
 function press(source,action){
  held.set(source,action)
  if(action==='use_item'||action==='jump')pending.add(action)
 }
 function capture(e,el){
  if(board.dataset.state!=='run'||e.button!==0)return false
  e.preventDefault()
  el.setPointerCapture(e.pointerId)
  return true
 }
 pad.onpointerdown=e=>{
  const button=e.target.closest('[data-move]')
  if(button&&capture(e,button))press(e.pointerId,button.dataset.move)
 }
 pad.onlostpointercapture=pad.onpointercancel=pad.onpointerup=e=>held.delete(e.pointerId)
 function moveStick(e){
  if(axis!==e.pointerId)return
  const rect=stick.getBoundingClientRect(),r=rect.width*.34
  const x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2
  const amount=Math.hypot(x,y),scale=Math.max(r,amount)
  dx=amount<r*.11?0:x/scale
  dy=amount<r*.11?0:-y/scale
  knob.style.transform='translate('+dx*r+'px,'+(-dy*r)+'px)'
 }
 function center(){axis=null;dx=dy=0;knob.style.transform=''}
 stick.onpointerdown=e=>{
  if(axis===null&&capture(e,stick)){axis=e.pointerId;moveStick(e)}
 }
 stick.onpointermove=moveStick
 stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(axis===e.pointerId)center()}
 canvas.onpointerdown=e=>{
  if(!drag&&capture(e,canvas))drag={id:e.pointerId,x:e.clientX,y:e.clientY}
 }
 canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const scale=4.2/Math.max(240,canvas.clientWidth)
  lx+=(e.clientX-drag.x)*scale;ly+=(e.clientY-drag.y)*scale
  drag.x=e.clientX;drag.y=e.clientY
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
 board.oncontextmenu=e=>e.preventDefault()
 return {
  down(e){
   const move=keyMap[e.code]
   if(!move||e.altKey||e.metaKey||e.ctrlKey)return
   e.preventDefault()
   if(!e.repeat)press(e.code,move)
  },
  up(e){held.delete(e.code)},
  clear(){center();held.clear();pending.clear();drag=null;lx=ly=0},
  sample(){
   const active=new Set(held.values()),limit=n=>Math.max(-1,Math.min(1,n))
   const input={right:limit(dx+active.has('right')-active.has('left')),forward:limit(dy+active.has('up')-active.has('down')),
    turn:active.has('cw')-active.has('ccw'),look:[limit(lx),limit(ly)],sprint:active.has('sprint'),
    jump:pending.has('jump'),use_item:pending.has('use_item')}
   lx=ly=0;pending.clear()
   return input
  },
  refresh(state){
   const p=place(c),focus=c.objects.find(o=>o.id===state.focus)
   const goal=c.objects.findIndex(o=>o.action==='win')
   const ready=state.entities[goal].enabled
   const action=focus?.action==='win'?p.finish:p.verb
   use.classList.toggle('available',!!focus)
   use.textContent=focus?action:'交互'
   const touch=matchMedia('(any-pointer: coarse)').matches
   const hint=focus?(touch?'点「'+action+'」':'按 E '+action)+(focus.action==='win'?'':p.item):
    ready?'前往'+p.exit+' · 靠近后'+p.finish:(state.checkpoint?'已存档 · ':'')+'靠近并面向'+p.item
   if(mission.textContent!==hint)mission.textContent=hint
   mission.classList.toggle('available',!!focus)
  }
 }
}
