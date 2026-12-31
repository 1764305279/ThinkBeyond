// The plan is a metre grid for authoring. Only the Rust renderer draws the preview.
function openSpatialEditor(c,onApply){
 const p=place(c)
 const field=(key,name,min,max,step=1)=>`<label>${name}<input name="${key}" type="number" min="${min}" max="${max}" step="${step}" required></label>`
 const control=(key,label,ico)=>`<button type="button" data-command="${key}">${icon(ico,16)}${label}</button>`
 modal('编辑关卡 · '+p.title,`<form id="spatialEdit" novalidate>
  <section>
   <div class="row"><b>俯视位置</b><span class="push"></span>${control('undo','撤销','undo')}${control('redo','重做','undo')}</div>
   <div class="floorPlan" role="group" aria-label="关卡平面图"></div>
   <small>拖动图标或用方向键微调。每格 1 米，上方为前进方向。虚线表示开局隐藏。</small>
  </section>
  <section>
   <canvas width="640" height="360" aria-label="3D 关卡预览"></canvas>
   <label>选中对象<select name="object"></select></label>
   <div class="inspector">${field('x','横向 X（米）',-6.25,6.25,.05)}${field('z','纵向 Z（米）',-6.25,6.25,.05)}
    ${field('time','限时（秒）',10,120)}${field('target','达标数量',1,c.objects.length-1)}
    ${field('camera','镜头距离（米）',3.5,8,.05)}${field('reach','交互范围（米）',1.5,2.5,.05)}</div>
  </section>
  <div class="row"><div role="alert" id="err"></div><span class="push"></span>
   ${btn('cancel','取消','btn')}<button type="submit" class="btn primary">应用到草稿</button></div>
 </form>`,'levelEditor')
 const form=$('#spatialEdit'),fields=form.elements,plan=form.querySelector('.floorPlan'),canvas=form.querySelector('canvas')
 const undo=form.querySelector('[data-command=undo]'),redo=form.querySelector('[data-command=redo]')
 const message=form.querySelector('#err'),apply=form.querySelector('[type=submit]')
 const previous=[],future=[]
 let draft=copy(c),selected=0,drag=null,dirty=null
 let n=0
 const pins=c.objects.map((o,i)=>{
  const end=o.action==='win',name=end?p.exit:p.item+' '+(++n)
  return {name,at:d=>d.objects[i].at,style:end?'exit':'item',symbol:end?p.exit.slice(-1):n,hidden:!o.visible}
 })
 pins.push({name:'出生点',at:d=>d.spawn,style:'spawn',symbol:'始'},{name:'检查点',at:d=>d.checkpoint,style:'checkpoint',symbol:'存'})
 if(c.walls.length)pins.push({name:'围墙',at:d=>d.walls[0],style:'wall',symbol:'围墙'})
 plan.innerHTML=pins.map((pin,i)=>`<button type="button" data-pin="${i}" class="${pin.style}${pin.hidden?' secret':''}" aria-label="${pin.name}" title="${pin.name}">${pin.symbol}</button>`).join('')
 const markers=[...plan.children]
 fields.object.innerHTML=pins.map((pin,i)=>opt(i,pin.name,0)).join('')
 const props=['x','z','time','target','camera','reach']
 function position(){
  markers.forEach((m,i)=>{
   const {x,z}=pins[i].at(draft)
   m.style.left=(x+7)*100/14+'%';m.style.top=(z+7)*100/14+'%'
   m.setAttribute('aria-pressed',String(i===selected))
  })
 }
 function fillFields(){
  fields.object.value=selected
  const point=pins[selected].at(draft)
  for(const key of props)fields[key].value=+(point[key]??draft[key]).toFixed(5)
 }
 function refresh(){
  position()
  undo.disabled=!previous.length&&!dirty
  redo.disabled=!future.length
  let problem=form.checkValidity()?validate(draft):'请检查数值范围。位置和距离以 0.05 米为步长。'
  if(!problem){
   let session
   try{
    session=openLevel(draft)
    blitSpatial(canvas.getContext('2d'),session,true)
   }catch(err){problem=err.message}
   finally{session?.free()}
  }
  canvas.classList.toggle('outdated',!!problem)
  apply.disabled=!!problem
  message.textContent=problem
 }
 function remember(before){
  if(!before||!diff(before,draft).length)return
  previous.push(before)
  if(previous.length>100)previous.shift()
  future.length=0
 }
 function commitField(){
  if(!dirty)return
  remember(dirty);dirty=null
 }
 function move(to,from){
  commitField()
  if(!from.length||drag)return
  to.push(draft);draft=from.pop()
  fillFields();refresh()
 }
 function select(i){
  commitField()
  selected=i
  fillFields();position()
 }
 function shift(x,z){
  const snap=v=>Math.round(Math.min(6.25,Math.max(-6.25,v))*20)/20
  Object.assign(pins[selected].at(draft),{x:snap(x),z:snap(z)})
  fillFields();position()
 }
 plan.onpointerdown=e=>{
  const m=e.target.closest('[data-pin]')
  if(!m||drag||e.button!==0)return
  e.preventDefault();m.focus({preventScroll:true})
  select(+m.dataset.pin)
  const point=pins[selected].at(draft)
  drag={id:e.pointerId,before:copy(draft),x:e.clientX,z:e.clientY,at:{...point}}
  m.setPointerCapture(e.pointerId)
 }
 plan.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const k=14/plan.clientWidth
  shift(drag.at.x+(e.clientX-drag.x)*k,drag.at.z+(e.clientY-drag.z)*k)
 }
 plan.onpointerup=plan.onpointercancel=plan.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  if(e.type==='pointerup')remember(drag.before)
  else draft=drag.before
  drag=null;fillFields();refresh()
 }
 plan.onclick=e=>{
  const m=e.target.closest('[data-pin]')
  if(m&&e.detail===0){select(+m.dataset.pin);refresh()}
 }
 form.onkeydown=e=>{
  const key=e.key.toLowerCase()
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(key)){
   e.preventDefault()
   if(key==='y'||e.shiftKey)move(previous,future)
   else move(future,previous)
   return
  }
  const offset={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
  if(!offset||!e.target.matches('[data-pin]')||drag)return
  e.preventDefault();select(+e.target.dataset.pin)
  const before=copy(draft),{x,z}=pins[selected].at(draft),step=e.shiftKey?.5:.1
  shift(x+offset[0]*step,z+offset[1]*step);remember(before);refresh()
 }
 fields.object.onchange=()=>{select(+fields.object.value);refresh()}
 undo.onclick=()=>move(future,previous)
 redo.onclick=()=>move(previous,future)
 form.oninput=e=>{
  if(!props.includes(e.target.name))return
  e.stopPropagation()
  dirty??=copy(draft)
  const key=e.target.name,ref=key==='x'||key==='z'?pins[selected].at(draft):draft
  if(Number.isFinite(e.target.valueAsNumber))ref[key]=e.target.valueAsNumber
  refresh()
 }
 form.onchange=e=>{if(props.includes(e.target.name)){commitField();refresh()}}
 form.onsubmit=e=>{
  e.preventDefault();e.stopPropagation();commitField();refresh()
  if(!apply.disabled&&!drag)onApply(copy(draft))
 }
 fillFields();refresh()
}
