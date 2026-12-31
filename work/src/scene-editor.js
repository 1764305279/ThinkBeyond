// The editor owns a private draft. A completed drag or numeric edit is one undo step.
function openSceneEditor(cfg,onApply,dock,initial,onClose){
 const spatial=isSpatial(cfg),kinds=sceneNames
 const menu=choices=>Object.entries(choices).map(([key,name])=>opt(key,name)).join('')
 const numeric=(name,label,min,max,step=1)=>`<label>${label}<input name="${name}" type="number"
  inputmode="${step===1?'numeric':'decimal'}" step="${step}" min="${min}" max="${max}" required></label>`
 const body=`<form class="sceneForm" id="${spatial?'spatialEditor':'sceneEditor'}" novalidate>
  <div class="sceneWorkspace">
   <div class="sceneCanvas">
    <div class="sceneTools">
     ${spatial?'<h3>三维场景</h3>':`<label>背景<select name="theme">${menu(themes)}</select></label>`}
     <span class="push"></span>
     <button type="button" name="undo" data-scene="undo" title="撤销 (Ctrl+Z)">${icon('undo',16)}撤销</button>
     <button type="button" name="redo" data-scene="redo" title="重做 (Ctrl+Y)">${icon('undo',16)}重做</button>
    </div>
    ${spatial?`<canvas width="640" height="360" aria-label="三维场地预览" aria-describedby="sceneTip"></canvas>
     <small id="sceneTip">点击可见的模型或从列表选择。场地中心为原点，向右为 X 正方向，向下为 Z 正方向。步长 0.1 米。</small>`:
     `<div class="sceneStage" role="group" aria-label="场景中的对象" aria-describedby="sceneTip"></div>
     <small id="sceneTip">拖动对象，或用方向键微调。虚线表示开局隐藏，移动时的虚影标记原位。</small>`}
    <div class="sceneTools">
     <h3>场景对象 <small id="sceneTotal"></small></h3><span class="push"></span>
     ${spatial?'':`<button type="button" data-scene="add">${icon('plus',16)}添加对象</button>`}
    </div>
    <input type="search" aria-label="搜索场景对象" placeholder="搜索名称或对象 ID">
    <div class="sceneObjects" role="group" aria-label="选择对象"></div>
    <small class="sceneEmpty" hidden>没有匹配对象，请更换关键词。</small>
   </div>
   <div class="sceneInspector">
    <div class="sceneTools">
     <h3 id="sceneSelection" aria-live="polite"></h3><span class="push"></span>
     ${spatial?'':'<button type="button" data-scene="remove">删除</button>'}
    </div>
    <fieldset><legend>位置</legend><div class="sceneFields">
     ${spatial?numeric('x','X（米）',-5.1,5.1,.1)+numeric('z','Z（米）',-3.1,3.1,.1):
      numeric('x','X（像素）',60,900)+numeric('y','Y（像素）',100,470)}
    </div></fieldset>
    <fieldset><legend>外观</legend>
     ${spatial?'':`<label>图标<select name="kind">${menu(kinds)}</select></label>`}
     <details class="sceneAsset"><summary>素材信息</summary><p></p></details>
    </fieldset>
    <fieldset><legend>交互</legend>
     ${spatial?'':`<label>点击后<select name="action">${menu({take:'拾取并消失',light:'点亮并保留'})}</select></label>
     <label>开局状态<select name="visibility">${menu({shown:'显示',hidden:'隐藏'})}</select></label>`}
     <p class="sceneAction"></p>
    </fieldset>
    <fieldset><legend>关卡规则</legend><div class="sceneFields">
     ${numeric('target','达标数量',1,11)}${numeric('time','限时（秒）',10,120)}
    </div>
    <p class="sceneRule"></p>
    <button type="button" data-scene="exit">定位终点</button>
    ${spatial?'':'<small class="sceneImpact"></small>'}
    </fieldset>
   </div>
  </div>
  <div class="sceneFooter">
   <span id="sceneError" role="alert"></span>
   <button type="button" data-scene="locate" hidden>定位问题</button>
   <small id="sceneStatus" role="status"></small>
   <button type="button" class="btn" data-scene="cancel">取消</button>
   <button type="submit" class="btn primary">${icon('check',16)}应用到草稿</button>
  </div>
 </form>`
 if(dock)dock.innerHTML=body
 else modal('编辑场景',body,'sceneEditorModal')
 const form=$(spatial?'#spatialEditor':'#sceneEditor'),fields=form.elements
 const get=selector=>form.querySelector(selector)
 const command=name=>get(`[data-scene="${name}"]`)
 const stage=get('.sceneStage'),list=get('.sceneObjects'),search=get('[type=search]')
 const canvas=get('canvas'),catalog=spatial?JSON.parse($('#modelInfo').textContent):null
 let view=null,outlined=null
 function outline(){
  if(!view||outlined===selected)return
  const {width,height}=canvas,{pixels,slots,ids}=view
  const slot=ids.indexOf(selected)+1
  const ctx=canvas.getContext('2d')
  ctx.putImageData(new ImageData(pixels,width,height),0,0)
  // Decorate the visible bounds only. The hit map is still the exact Rust depth result.
  let left=width,right=-1,top=height,bottom=-1
  for(let i=slots.indexOf(slot);i!==-1;i=slots.indexOf(slot,i+1)){
   left=Math.min(left,i%width)
   right=Math.max(right,i%width)
   top=Math.min(top,Math.floor(i/width))
   bottom=Math.floor(i/width)
  }
  if(right>=0){
   ctx.beginPath()
   ctx.roundRect(left-6,top-6,right-left+13,bottom-top+13,5)
   ctx.lineWidth=4
   ctx.strokeStyle='#10182b'
   ctx.stroke()
   ctx.lineWidth=2
   ctx.strokeStyle='#78ffe0'
   ctx.stroke()
  }
  outlined=selected
 }
 if(canvas)canvas.onclick=event=>{
  if(!view||problem)return
  const rect=canvas.getBoundingClientRect()
  const id=view.pick(Math.floor((event.clientX-rect.left)*canvas.width/rect.width),
   Math.floor((event.clientY-rect.top)*canvas.height/rect.height))
  if(id){
   search.value=''
   select(id)
  }
 }
 const undo=[],redo=[],original=JSON.stringify(cfg)
 let draft=copy(cfg),selected=cfg.entities.find(e=>e.id===initial)?.id||cfg.entities[0].id
 let editing=null,drag=null,serial=1,drawn='',asset='',preview='',problem=null,changed=null
 const current=()=>draft.entities.find(e=>e.id===selected)
 const tap=id=>draft.rules.find(r=>r.event==='tap'&&r.source===id)
 const counter=()=>sceneGoal(draft)
 const title=p=>`${kinds[p.kind]} ${draft.entities.indexOf(p)+1}${p.id===counter().target?'（终点）':''}`
 const snapshot=()=>({draft:copy(draft),selected,changed})
 const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
 function record(before){
  if(JSON.stringify(before.draft)===JSON.stringify(draft))return
  undo.push(before)
  if(undo.length>64)undo.shift()
  redo.length=0
 }
 function travel(from,to){
  if(!from.length||drag)return
  editing=null
  to.push(snapshot())
  const state=from.pop()
  draft=state.draft
  selected=state.selected
  changed=state.changed
  search.value=''
  refresh()
 }
 function issue(){
  const items=draft.entities
  if(!Number.isInteger(draft.time)||draft.time<10||draft.time>120)return {field:'time',text:'限时请填 10 至 120 之间的整数。'}
  const goal=counter().value
  if(!Number.isInteger(goal)||goal<1||goal>=items.length){
   const missing=goal>=items.length?'还差 '+(goal-items.length+1)+' 个可交互目标。':''
   return {field:'target',text:missing+`达标数量请填 1 至 ${items.length-1} 之间的整数。`}
  }
  for(const [i,e] of items.entries()){
   for(const key of spatial?['x','z']:['x','y']){
    const {min,max}=fields[key],value=e[key]/(spatial?10:1)
    if(!Number.isInteger(e[key])||value<+min||value>+max){
     return {id:e.id,field:key,text:`${title(e)} 的 ${key.toUpperCase()} 应为 ${min} 至 ${max} ${spatial?'米，步长 0.1 米':'像素，填写整数'}。`}
    }
   }
   if(spatial)continue
   const other=items.find((p,n)=>n<i&&Math.hypot(p.x-e.x,p.y-e.y)<88)
   if(other){
    const distance=Math.floor(Math.hypot(other.x-e.x,other.y-e.y)*10)/10
    const id=changed?.id===other.id?other.id:e.id
    return {id,field:changed?.id===id?changed.field:'x',
     text:`${title(other)} 和 ${title(e)} 靠得太近，相距 ${distance} 像素，至少需要 88 像素。`}
   }
  }
  const text=weft.validate(draft)
  if(text){
   const object=items.find(e=>text.startsWith('对象 '+e.id+' '))
   if(object){
    const id=text.includes('与其他对象太近')&&changed?changed.id:object.id
    return {text,id,field:id===changed?.id?changed.field:'x'}
   }
   return {text}
  }
  if(spatial&&preview!==JSON.stringify(draft)){
   let session
   try{
    session=weft.spatial(draft,spatialAssets())
    const {width,height}=canvas
    view=session.editorView(width,height)
    outlined=null
    preview=JSON.stringify(draft)
   }catch(err){return {text:err.message}}
   finally{session?.free()}
  }
 }
 function check(){
  problem=issue()
  const dirty=original!==JSON.stringify(draft)
  form.dataset.dirty=String(dirty)
  get('#sceneError').textContent=problem?.text||''
  command('locate').hidden=!problem?.field
  for(const input of form.querySelectorAll('[aria-invalid]')){
   input.removeAttribute('aria-invalid')
   input.removeAttribute('aria-describedby')
  }
  if(problem?.field&&(!problem.id||problem.id===selected)){
   const input=fields[problem.field]
   input.setAttribute('aria-invalid','true')
   input.setAttribute('aria-describedby','sceneError')
  }
  get('#sceneStatus').textContent=problem?'':dirty?'有修改未应用':'与当前草稿一致'
  command('cancel').textContent=dirty?'放弃修改':'返回预览'
  get('[type=submit]').disabled=!!problem||!!drag||!dirty
  command('undo').disabled=!undo.length||!!drag
  command('redo').disabled=!redo.length||!!drag
  if(canvas){
   canvas.classList.toggle('stale',!!problem)
   if(!problem)outline()
  }
  return !problem
 }
 function showAsset(e){
  const key=spatial?e.model.id+'-v'+e.model.version:e.kind
  if(asset===key)return
  asset=key
  const info=get('.sceneAsset p')
  if(spatial){
   const meta=catalog[key]
   info.textContent=`${key} · GLB · v${e.model.version}\nSHA-256 ${meta?.sha256||'未登记'}\n授权信息 · ${meta?.license||'未登记'}`
   return
  }
  const svg=sceneIcon(key)
  info.textContent=`${kinds[key]} · 内置矢量图标 · 场景格式 v${cfg.version}\n授权信息 · 思无界内置，未单列许可\n摘要 · ${scenePaths(key).length} 条路径`
  if(window.crypto?.subtle){
   crypto.subtle.digest('SHA-256',new TextEncoder().encode(svg)).then(bytes=>{
    if(asset===key)info.textContent+='\nSVG SHA-256 '+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
   })
  }
 }
 function filterList(){
  const q=search.value.trim().toLowerCase()
  draft.entities.forEach((e,i)=>list.children[i].hidden=!(title(e)+' '+e.id).toLowerCase().includes(q))
  get('.sceneEmpty').hidden=!!list.querySelector('button:not([hidden])')
 }
 search.oninput=filterList
 // Keep the stage buttons mounted while dragging so pointer capture survives repaint.
 function refresh(){
  const items=draft.entities,e=current(),rule=counter(),focused=document.activeElement
  const win=sceneExit(draft),end=e===win,index=items.indexOf(e)
  const signature=JSON.stringify(items.map(p=>[p.id,p.kind,p.visible]))
  if(signature!==drawn){
   drawn=signature
   if(stage)stage.innerHTML=items.map((p,i)=>`<button type="button" data-entity="${esc(p.id)}" class="${p.visible?'':'sceneHidden'}" aria-label="${title(p)}">${sceneIcon(p.kind)}<span>${i+1}</span></button>`).join('')
   list.innerHTML=items.map(p=>`<button type="button" data-select="${esc(p.id)}" title="${esc(p.id)}">${title(p)}</button>`).join('')
  }
  if(stage&&stage.dataset.theme!==draft.theme){
   stage.dataset.theme=draft.theme
   stage.style.backgroundImage=`url("${art[draft.theme]}")`
  }
  items.forEach((p,i)=>{
   if(stage){
    const node=stage.children[i]
    node.style.left=clamp(p.x,60,900)/960*100+'%'
    node.style.top=clamp(p.y,100,470)/540*100+'%'
    node.setAttribute('aria-pressed',String(p===e))
   }
   list.children[i].setAttribute('aria-pressed',String(p===e))
  })
  filterList()
  const values={time:draft.time,target:rule.value}
  if(spatial){
   for(const key of ['x','z'])values[key]=e[key]==null?'':e[key]/10
  }else{
   Object.assign(values,{x:e.x,y:e.y,kind:e.kind,action:tap(e.id).action,visibility:e.visible?'shown':'hidden',theme:draft.theme})
   fields.action.parentElement.hidden=end
   fields.visibility.parentElement.hidden=!end
   command('remove').disabled=end||items.length<=2
   command('remove').title=end?'需要保留终点':items.length<=2?'至少保留一个目标':'删除选中对象'
   command('add').disabled=items.length>=12
   get('.sceneImpact').textContent=command('remove').disabled?command('remove').title:
    '删除将移除此对象的点击规则'+(rule.value===items.length-1?'，达标数量降为 '+(items.length-2):'')+'。'
  }
  fields.target.max=items.length-1
  for(const [k,v] of Object.entries(values)){
   if(fields[k]!==editing)fields[k].value=v??''
  }
  get('#sceneTotal').textContent=`${items.length} / 12`
  const heading=get('#sceneSelection')
  if(heading.dataset.selected!==selected||heading.textContent!==title(e)){
   heading.dataset.selected=selected
   heading.textContent=title(e)
  }
  const use=spatial?'靠近并交互':'点击'
  get('.sceneAction').textContent=end?(e.visible?'开局锁定':'开局隐藏')+'，达标后'+use+'通关。':
   (tap(e.id).action==='take'?'拾取后消失':'点亮后保留')+'，每个对象只计一次。'
  get('.sceneRule').textContent=`拾取或点亮 ${rule.value??'…'} 个不同对象 → ${kinds[win.kind]}${win.visible?'解锁':'出现'} → ${use}通关。`
  showAsset(e)
  check()
  if(focused?.disabled&&form.contains(focused))list.children[index].focus({preventScroll:true})
 }
 function select(id){
  editing=null
  selected=id
  refresh()
 }
 function close(){
  if(dock)onClose(selected)
  else $('#dialog').close()
 }
 function add(){
  let id
  do{id='item-'+serial++}while(draft.entities.some(e=>e.id===id))
  // More widely spaced candidate cells than the maximum number of objects.
  for(const y of [285,105,465])for(const x of [480,290,670,100,860]){
   if(draft.entities.some(p=>Math.hypot(p.x-x,p.y-y)<88))continue
   draft.entities.push({id,kind:'star',x,y,visible:true,enabled:true})
   draft.rules.push({event:'tap',source:id,action:'take'})
   selected=id
   return
  }
 }
 function remove(){
  if(selected===counter().target||draft.entities.length<=2)return
  const index=draft.entities.indexOf(current())
  draft.entities.splice(index,1)
  draft.rules=draft.rules.filter(r=>r.source!==selected)
  counter().value=Math.min(counter().value,draft.entities.length-1)
  selected=draft.entities[Math.min(index,draft.entities.length-1)].id
 }
 form.addEventListener('click',event=>{
  const b=event.target.closest('button')
  if(!b||drag)return
  if(b.dataset.select)return select(b.dataset.select)
  if(b.dataset.entity)return select(b.dataset.entity)
  switch(b.dataset.scene){
   case 'cancel':return close()
   case 'undo':return travel(undo,redo)
   case 'redo':return travel(redo,undo)
   case 'locate':{
    const {id,field}=problem
    search.value=''
    select(id||selected)
    fields[field].focus()
    fields[field].select()
    return
   }
   case 'exit':
    search.value=''
    select(counter().target)
    return get('[data-select][aria-pressed=true]').focus()
   case 'add':
   case 'remove':{
    const before=snapshot()
    if(b.dataset.scene==='add')add()
    else remove()
    search.value=''
    changed=null
    record(before)
    refresh()
   }
  }
 })
 form.addEventListener('input',event=>{
  const input=event.target
  if(input===search)return
  if(drag)return refresh()
  const numeric=input.type==='number',before=snapshot()
  const value=numeric?(input.value===''?null:input.valueAsNumber):input.value
  switch(input.name){
   case 'x':case 'y':case 'z':
    changed={id:selected,field:input.name}
    current()[input.name]=spatial&&value!==null?Number((value*10).toFixed(10)):value
    break
   case 'kind':current().kind=value;break
   case 'action':tap(selected).action=value;break
   case 'visibility':current().visible=value==='shown';break
   case 'theme':case 'time':draft[input.name]=value;break
   case 'target':counter().value=value;break
   default:return
  }
  if(editing!==input)record(before)
  editing=numeric?input:null
  refresh()
 })
 form.addEventListener('focusout',()=>{editing=null})
 function move(e,x,y){
  e.x=clamp(Math.round(x),60,900)
  e.y=clamp(Math.round(y),100,470)
 }
 form.addEventListener('keydown',event=>{
  if(event.isComposing||drag)return
  const key=event.key.toLowerCase()
  if(key==='escape'&&event.target!==search){
   event.preventDefault()
   if(form.dataset.dirty==='true')command('cancel').focus()
   else close()
   return
  }
  if(event.target.matches('input,select')){
   if(key==='enter'&&event.target.tagName==='INPUT'){
    event.preventDefault()
    if(event.target!==search)search.value=''
    filterList()
    get('[data-select][aria-pressed=true]:not([hidden])')?.focus()
   }
   return
  }
  if((event.ctrlKey||event.metaKey)&&['z','y'].includes(key)){
   event.preventDefault()
   return key==='y'||event.shiftKey?travel(redo,undo):travel(undo,redo)
  }
  const node=event.target.closest('[data-entity],[data-select]')
  const direction={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[key]
  if(!node||!direction)return
  event.preventDefault()
  selected=node.dataset.entity||node.dataset.select
  const before=snapshot(),e=current(),step=event.shiftKey?10:1
  changed={id:selected,field:direction[0]?'x':spatial?'z':'y'}
  if(spatial){
   const key=changed.field,limit=key==='x'?51:31
   e[key]=clamp(e[key]+(direction[0]||direction[1])*step,-limit,limit)
  }else move(e,e.x+direction[0]*step,e.y+direction[1]*step)
  record(before)
  refresh()
 })
 stage?.addEventListener('pointerdown',event=>{
  const node=event.target.closest('[data-entity]')
  if(!node||event.button!==0||!event.isPrimary||drag)return
  event.preventDefault()
  node.focus({preventScroll:true})
  search.value=''
  select(node.dataset.entity)
  const {x,y}=current()
  drag={pointer:event.pointerId,before:snapshot(),x,y,left:event.clientX,top:event.clientY}
  const ghost=document.createElement('div')
  ghost.className='sceneGhost'
  ghost.style.cssText=node.style.cssText
  ghost.innerHTML=sceneIcon(current().kind)
  stage.append(ghost)
  node.setPointerCapture(event.pointerId)
  check()
 })
 stage?.addEventListener('pointermove',event=>{
  if(event.pointerId!==drag?.pointer)return
  const rect=stage.getBoundingClientRect()
  changed={id:selected,field:Math.abs(event.clientX-drag.left)>=Math.abs(event.clientY-drag.top)?'x':'y'}
  move(current(),drag.x+(event.clientX-drag.left)*960/rect.width,drag.y+(event.clientY-drag.top)*540/rect.height)
  refresh()
 })
 function finish(event){
  if(event.pointerId!==drag?.pointer)return
  if(event.type==='pointerup')record(drag.before)
  else{draft=drag.before.draft;changed=drag.before.changed}
  get('.sceneGhost')?.remove()
  drag=null
  refresh()
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])stage?.addEventListener(name,finish)
 form.addEventListener('submit',event=>{
  event.preventDefault()
  if(drag||!check()||original===JSON.stringify(draft))return
  const refusal=onApply(copy(draft),selected)
  if(refusal)get('#sceneError').textContent=refusal
 })
 refresh()
 if(dock)get('[data-select][aria-pressed=true]').focus({preventScroll:true})
}
