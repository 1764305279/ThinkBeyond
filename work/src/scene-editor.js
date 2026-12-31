// The editor owns a private draft. A completed drag or a numeric edit is one undo step.
function openSceneEditor(cfg,onApply){
 const kinds={key:'钥匙',door:'大门',beacon:'灯塔',boat:'救援船',star:'星星',gem:'宝石'}
 const menu=choices=>Object.entries(choices).map(([key,name])=>opt(key,name)).join('')
 const numeric=(name,label,min,max)=>`<label>${label}<input name="${name}" type="number" inputmode="numeric" min="${min}" max="${max}" required></label>`
 modal('编辑场景',`<form id="sceneEditor" novalidate>
  <div class="sceneWorkspace">
   <div class="sceneCanvas">
    <div class="sceneTools">
     <label>背景<select name="theme">${menu(themes)}</select></label>
     <span class="push"></span>
     <button type="button" data-scene="undo" title="撤销 (Ctrl+Z)">${icon('undo',16)}撤销</button>
     <button type="button" data-scene="redo" title="重做 (Ctrl+Y)">${icon('undo',16)}重做</button>
    </div>
    <div class="sceneStage" role="group" aria-label="场景中的对象" aria-describedby="sceneTip"></div>
    <small id="sceneTip">拖动对象移动，或选中后用方向键微调。虚线表示开局隐藏。</small>
    <div class="sceneTools">
     <h3>场景对象 <small id="sceneTotal"></small></h3><span class="push"></span>
     <button type="button" data-scene="add">${icon('plus',16)}添加对象</button>
    </div>
    <div class="sceneObjects" role="group" aria-label="选择对象"></div>
    <div class="sceneRequest">
     <label>助手选区<select id="assistantScope">
      <option value="">当前对象</option><option value="topLeft">左上区域</option>
      <option value="topRight">右上区域</option><option value="bottomLeft">左下区域</option>
      <option value="bottomRight">右下区域</option><option value="all">整个场景</option>
     </select></label>
     <label>修改选区<input type="text" id="scenePrompt" maxlength="240" placeholder="把这个改成宝石，移到右上角"></label>
     <button type="button" class="btn" data-scene="preview">预演</button>
     <div id="selectionPreview" role="status" hidden></div>
    </div>
   </div>
   <div class="sceneInspector">
    <div class="sceneTools">
     <h3 id="sceneSelection"></h3><span class="push"></span>
     <button type="button" data-scene="remove">删除</button>
    </div>
    <div class="sceneFields">
     <label>外观<select name="kind">${menu(kinds)}</select></label>
     <label>点击后<select name="action">${menu({take:'拾取并消失',light:'点亮并保留'})}</select></label>
     <label>开局状态<select name="visibility">${menu({shown:'显示',hidden:'隐藏'})}</select></label>
     ${numeric('x','横坐标 X',60,900)}${numeric('y','纵坐标 Y',100,470)}
    </div>
    <h3>${icon('branch',16)}通关规则</h3>
    <div class="sceneFields">
     ${numeric('target','达标数量',1,11)}${numeric('time','限时（秒）',10,120)}
    </div>
    <p class="sceneRule"></p>
   </div>
  </div>
  <div class="sceneFooter">
   <span id="sceneError" role="alert"></span>
   <button type="button" class="btn" data-scene="cancel">取消</button>
   <button type="submit" class="btn primary">${icon('check',16)}应用到草稿</button>
  </div>
 </form>`,'sceneEditorModal')

 const form=$('#sceneEditor'),fields=form.elements
 const get=selector=>form.querySelector(selector)
 const command=name=>get(`[data-scene="${name}"]`)
 const stage=get('.sceneStage'),list=get('.sceneObjects')
 const undo=[],redo=[],original=JSON.stringify(cfg)
 let draft=copy(cfg),selected=draft.entities[0].id,editing=null,drag=null
 let serial=1,drawn=''
 const scope=get('#assistantScope'),prompt=get('#scenePrompt'),preview=get('#selectionPreview')
 let revision=1,proposal=null
 function dismiss(){
  if(proposal)weft.cancelEdit(proposal.requestId)
  proposal=null
  preview.hidden=true
  preview.replaceChildren()
 }
 function context(){
  return {baseRevision:revision,old:draft,selection:scope.value?{region:scope.value}:{id:selected}}
 }
 function propose(){
  dismiss()
  if(!check())return
  if(!prompt.value.trim()){prompt.focus();return}
  const result=weft.previewSelection(context(),prompt.value)
  if(result.error){get('#sceneError').textContent=result.error;return}
  proposal=result
  preview.innerHTML=operationList(describeOperations(draft,result))+
   '<button type="button" class="btn" data-scene="discard">取消预演</button> <button type="button" class="btn primary" data-scene="confirm">确认修改选区</button>'
  preview.hidden=false
  check()
 }
 function confirmSelection(){
  if(!proposal)return
  const result=weft.applyEdit(proposal.requestId,context())
  dismiss()
  if(result.error){check();get('#sceneError').textContent=result.error;return}
  const before=snapshot()
  draft=result.cfg
  record(before)
  refresh()
 }
 $('#dialog').addEventListener('close',dismiss,{once:true})
 const current=()=>draft.entities.find(e=>e.id===selected)
 const tap=id=>draft.rules.find(r=>r.event==='tap'&&r.source===id)
 const counter=()=>draft.rules.find(r=>r.event==='count')
 const snapshot=()=>({draft:copy(draft),selected})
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
  refresh()
 }
 function issue(){
  const items=draft.entities
  if(!Number.isInteger(draft.time)||draft.time<10||draft.time>120)return '限时请填 10 至 120 之间的整数。'
  const goal=counter().value
  if(!Number.isInteger(goal)||goal<1||goal>=items.length)return `达标数量请填 1 至 ${items.length-1} 之间的整数。`
  for(const [i,e] of items.entries()){
   if(!Number.isInteger(e.x)||e.x<60||e.x>900)return `对象 ${i+1} 的横坐标应为 60 至 900 之间的整数。`
   if(!Number.isInteger(e.y)||e.y<100||e.y>470)return `对象 ${i+1} 的纵坐标应为 100 至 470 之间的整数。`
   const j=items.findIndex((p,n)=>n<i&&Math.hypot(p.x-e.x,p.y-e.y)<88)
   if(j>=0)return `对象 ${j+1} 和 ${i+1} 靠得太近，请拉开到至少 88 像素。`
  }
  return weft.validate(draft)
 }
 function check(){
  const error=issue()
  get('#sceneError').textContent=error
  get('[type=submit]').disabled=!!error||!!drag||!!proposal||original===JSON.stringify(draft)
  command('preview').disabled=!!error||!!drag
  command('undo').disabled=!undo.length||!!drag
  command('redo').disabled=!redo.length||!!drag
  return !error
 }
 // Keep the stage buttons mounted while dragging so pointer capture survives repaint.
 function refresh(){
  revision++
  dismiss()
  const items=draft.entities,e=current(),rule=counter(),focused=document.activeElement
  const win=items.find(p=>p.id===rule.target)
  const end=e.id===win.id,index=items.indexOf(e)
  const signature=JSON.stringify(items.map(p=>[p.id,p.kind,p.visible]))
  if(signature!==drawn){
   drawn=signature
   const title=(p,i)=>`${i+1} · ${kinds[p.kind]}${p.id===win.id?'（终点）':''}`
   stage.innerHTML=items.map((p,i)=>`<button type="button" data-entity="${esc(p.id)}" class="${p.visible?'':'sceneHidden'}" aria-label="${title(p,i)}">${sceneIcon(p.kind)}<span>${i+1}</span></button>`).join('')
   list.innerHTML=items.map((p,i)=>`<button type="button" data-select="${esc(p.id)}">${title(p,i)}</button>`).join('')
  }
  if(stage.dataset.theme!==draft.theme){
   stage.dataset.theme=draft.theme
   stage.style.backgroundImage=`url("${art[draft.theme]}")`
  }
  items.forEach((p,i)=>{
   const node=stage.children[i]
   node.style.left=clamp(p.x,60,900)/960*100+'%'
   node.style.top=clamp(p.y,100,470)/540*100+'%'
   node.setAttribute('aria-pressed',String(p===e))
   list.children[i].setAttribute('aria-pressed',String(p===e))
  })
  const values={x:e.x,y:e.y,kind:e.kind,action:tap(e.id).action,visibility:e.visible?'shown':'hidden',
   time:draft.time,target:rule.value,theme:draft.theme}
  fields.target.max=items.length-1
  for(const [k,v] of Object.entries(values)){
   if(fields[k]!==editing)fields[k].value=v??''
  }
  fields.action.parentElement.hidden=end
  fields.visibility.parentElement.hidden=!end
  get('#sceneTotal').textContent=`${items.length} / 12`
  get('#sceneSelection').textContent=`${end?'终点':'对象'} ${index+1} · ${kinds[e.kind]}`
  scope.options[0].textContent='当前对象 '+(index+1)+' · '+kinds[e.kind]
  command('remove').disabled=end||items.length<=2
  command('remove').title=end?'需要保留终点':items.length<=2?'至少保留一个目标':'删除选中对象'
  command('add').disabled=items.length>=12
  get('.sceneRule').textContent=`拾取或点亮 ${rule.value??'…'} 个对象后，${kinds[win.kind]}${win.visible?'解锁':'出现'}。点击终点即可通关。`
  check()
  // A newly disabled toolbar button would send subsequent shortcuts to the page.
  if(focused?.disabled&&form.contains(focused))list.children[index].focus({preventScroll:true})
 }
 function select(id){
  scope.value=''
  editing=null
  selected=id
  refresh()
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
   case 'preview':return propose()
   case 'discard':dismiss();return check()
   case 'confirm':return confirmSelection()
   case 'cancel':return $('#dialog').close()
   case 'undo':return travel(undo,redo)
   case 'redo':return travel(redo,undo)
   case 'add':
   case 'remove':{
    const before=snapshot()
    if(b.dataset.scene==='add')add()
    else remove()
    record(before)
    refresh()
   }
  }
 })
 form.addEventListener('input',event=>{
  const input=event.target
  if(input===prompt||input===scope){dismiss();check();return}
  if(drag)return refresh()
  const numeric=input.type==='number',before=snapshot()
  const value=numeric?(input.value===''?null:input.valueAsNumber):input.value
  switch(input.name){
   case 'x':case 'y':case 'kind':current()[input.name]=value;break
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
  if(event.target===prompt){
   if(key==='enter'){event.preventDefault();propose()}
   return
  }
  if((event.ctrlKey||event.metaKey)&&['z','y'].includes(key)){
   event.preventDefault()
   return key==='y'||event.shiftKey?travel(redo,undo):travel(undo,redo)
  }
  if(event.target.type==='number'&&key==='enter'){
   event.preventDefault()
   editing=null
   event.target.select()
   return
  }
  const node=event.target.closest('[data-entity],[data-select]')
  const direction={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[key]
  if(!node||!direction)return
  event.preventDefault()
  selected=node.dataset.entity||node.dataset.select
  const before=snapshot(),e=current(),step=event.shiftKey?10:1
  move(e,e.x+direction[0]*step,e.y+direction[1]*step)
  record(before)
  refresh()
 })
 stage.addEventListener('pointerdown',event=>{
  const node=event.target.closest('[data-entity]')
  if(!node||event.button!==0||!event.isPrimary||drag)return
  event.preventDefault()
  node.focus({preventScroll:true})
  select(node.dataset.entity)
  const {x,y}=current()
  drag={pointer:event.pointerId,before:snapshot(),x,y,left:event.clientX,top:event.clientY}
  node.setPointerCapture(event.pointerId)
  check()
 })
 stage.addEventListener('pointermove',event=>{
  if(event.pointerId!==drag?.pointer)return
  const rect=stage.getBoundingClientRect()
  move(current(),drag.x+(event.clientX-drag.left)*960/rect.width,drag.y+(event.clientY-drag.top)*540/rect.height)
  refresh()
 })
 function finish(event){
  if(event.pointerId!==drag?.pointer)return
  if(event.type==='pointerup')record(drag.before)
  else draft=drag.before.draft
  drag=null
  refresh()
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,finish)
 form.addEventListener('submit',event=>{
  event.preventDefault()
  if(!drag&&!proposal&&check()&&original!==JSON.stringify(draft))onApply(copy(draft))
 })
 refresh()
}
