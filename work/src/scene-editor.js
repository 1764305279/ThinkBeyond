// Both editors show the instance ID separately from the shared artwork.
function showSceneAsset(box,entity){
 if(box.hidden)return
 const {id,kind,model}=entity,asset=model?.id||kind,version=model?.version||1
 const signature=JSON.stringify([id,asset,version])
 if(box.dataset.asset===signature)return
 box.dataset.asset=signature
 box.innerHTML=`<div class="assetPreview"></div><div><b>${esc(sceneNames[asset])}</b>
  <p>适用玩法　${model?'3D':'2D'} 互动场景</p><p>素材版本　v${version} · 思无界内置素材</p>
  <small>当前对象 ${esc(id)} 使用此素材。</small></div>`
 const preview=box.querySelector('.assetPreview')
 if(model)previewModel(preview,model)
 else preview.innerHTML=sceneIcon(kind)
}
function confirmSceneAsset(entity,next,apply){
 const dialog=document.createElement('dialog')
 dialog.className='assetConfirm'
 dialog.setAttribute('aria-labelledby','replaceTitle')
 const previous=entity.model?.id||entity.kind
 dialog.innerHTML=`<h2 id="replaceTitle">替换素材？</h2>
  <p>仅替换对象 <b>${esc(entity.id)}</b> 的外观。位置、交互规则和其他对象保持不变。</p>
  <div class="assetComparison">
   <div><div class="assetPreview"></div>${esc(sceneNames[previous])}</div>
   ${icon('right',18)}
   <div><div class="assetPreview"></div>${esc(sceneNames[next.id])}</div>
  </div>
  <div class="row"><button type="button" class="btn" data-asset-cancel autofocus>取消</button>
   <button type="button" class="btn primary" data-asset-confirm>确认替换</button></div>`
 const [before,after]=dialog.querySelectorAll('.assetPreview')
 const confirm=dialog.querySelector('[data-asset-confirm]')
 if(entity.model){
  previewModel(before,entity.model)
  confirm.disabled=!previewModel(after,next)
 }else{
  before.innerHTML=sceneIcon(previous)
  after.innerHTML=sceneIcon(next.id)
 }
 dialog.querySelector('[data-asset-cancel]').onclick=()=>dialog.close()
 confirm.onclick=()=>{dialog.close();apply()}
 dialog.onclose=()=>dialog.remove()
 $('#dialog').append(dialog)
 dialog.showModal()
}

// The editor owns a private draft. A completed drag or a numeric edit is one undo step.
function sceneSearch(form,list,entities){
 const input=form.querySelector('input[type=search]')
 let previous
 function filter(){
  const term=input.value.trim().toLowerCase()
  entities().forEach((item,i)=>{
   const row=list.children[i]
   row.hidden=!(row.textContent+' '+item.id).toLowerCase().includes(term)
  })
  form.querySelector('.sceneEmpty').hidden=!!list.querySelector('button:not([hidden])')
 }
 input.addEventListener('input',filter)
 input.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.isComposing)event.preventDefault()
  event.stopPropagation()
 })
 return selected=>{
  filter()
  if(previous!==selected&&list.querySelector('[aria-pressed=true][hidden]')){
   input.value=''
   filter()
  }
  previous=selected
 }
}

function openSceneEditor(cfg,onApply){
 const kinds=sceneLabels(cfg)
 const menu=choices=>Object.entries(choices).map(([key,name])=>opt(key,name)).join('')
 const numeric=(name,label,min,max)=>`<label data-field-label="${name}">${label}<input name="${name}" data-field="${name}" type="number" inputmode="numeric" min="${min}" max="${max}" required></label>`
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
   <input type="search" aria-label="搜索场景对象" placeholder="搜索名称或对象 ID">
    <div class="sceneObjects" role="group" aria-label="选择对象"></div>
   <small class="sceneEmpty" hidden>没有匹配对象，请更换关键词。</small>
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
     <button type="button" data-scene="asset" aria-controls="sceneAssetInfo" aria-expanded="false">素材信息</button>
     <button type="button" data-scene="remove">删除</button>
    </div>
    <fieldset class="propertyGroup" data-group="appearance"><legend>外观</legend><div class="sceneFields">
     <label data-field-label="kind">对象素材<select name="kind" data-field="kind">${menu(kinds)}</select></label>
     <label>点击后<select name="action">${menu({take:'拾取并消失',light:'点亮并保留'})}</select></label>
     <label>开局状态<select name="visibility">${menu({shown:'显示',hidden:'隐藏'})}</select></label>
    </div></fieldset>
    <fieldset class="propertyGroup" data-group="position"><legend>位置</legend><div class="sceneFields">
     ${numeric('x','横坐标 X（像素）',60,900)}${numeric('y','纵坐标 Y（像素）',100,470)}
    </div></fieldset>
    <fieldset class="propertyGroup" data-group="target"><legend>${icon('branch',16)}目标</legend><div class="sceneFields">
     ${numeric('target','达标数量（个）',1,11)}${numeric('time','限时（秒）',10,120)}
    </div></fieldset>
    <div id="sceneAssetInfo" class="assetInfo" hidden role="status"></div>
    <div id="sceneIssues" class="propertyIssues" role="group" aria-label="需要修正的问题"></div>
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
 function issues(){
  const found=[]
  const items=draft.entities
  if(!Number.isInteger(draft.time)||draft.time<10||draft.time>120)found.push({message:'限时请填 10 至 120 之间的整数。',field:'time'})
  const goal=counter().value
  if(!Number.isInteger(goal)||goal<1||goal>=items.length)found.push({message:`达标数量请填 1 至 ${items.length-1} 之间的整数。`,field:'target'})
  for(const [i,e] of items.entries()){
   if(!Number.isInteger(e.x)||e.x<60||e.x>900)found.push({message:`对象 ${i+1} 的横坐标应为 60 至 900 之间的整数。`,field:'x',object:e.id})
   if(!Number.isInteger(e.y)||e.y<100||e.y>470)found.push({message:`对象 ${i+1} 的纵坐标应为 100 至 470 之间的整数。`,field:'y',object:e.id})
   const j=items.findIndex((p,n)=>n<i&&Math.hypot(p.x-e.x,p.y-e.y)<88)
   if(j>=0)found.push({message:`对象 ${j+1} 和 ${i+1} 靠得太近，请拉开到至少 88 像素。`,field:'x',object:e.id})
  }
  const engine=!found.length&&weft.validate(draft)
  if(engine)found.push({message:engine})
  return found
 }
 function check(){
  const problems=issues(),error=problems[0]?.message||''
  get('#sceneError').textContent=error
  for(const node of form.querySelectorAll('[aria-invalid]'))node.removeAttribute('aria-invalid')
  for(const problem of problems){
   if(problem.field&&(!problem.object||problem.object===selected))fields[problem.field].setAttribute('aria-invalid','true')
  }
  get('#sceneIssues').innerHTML=problems.filter(p=>p.field).map(problem=>`<button type="button" class="propertyIssue" data-issue-field="${problem.field}" data-issue-object="${esc(problem.object||'')}">${esc(problem.message)}</button>`).join('')
  get('[type=submit]').disabled=!!error||!!drag||!!proposal||original===JSON.stringify(draft)
  command('preview').disabled=!!error||!!drag
  command('undo').disabled=!undo.length||!!drag
  command('redo').disabled=!redo.length||!!drag
  return !error
 }
 // Keep the stage buttons mounted while dragging so pointer capture survives repaint.
 const updateSearch=sceneSearch(form,list,()=>draft.entities)
 function refresh(){
  revision++
  dismiss()
  const items=draft.entities,e=current(),rule=counter(),focused=document.activeElement
  const win=items.find(p=>p.id===rule.target)
  const end=e.id===win.id,index=items.indexOf(e)
  const signature=JSON.stringify(items.map(p=>[p.id,p.kind,p.visible]))
  if(signature!==drawn){
   drawn=signature
   const title=(p,i)=>{
    const number=items.slice(0,i+1).filter(item=>item.kind===p.kind).length
    return `${kinds[p.kind]} ${number}${p.id===win.id?'（终点）':''}`
   }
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
  updateSearch(selected)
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
  showSceneAsset(get('#sceneAssetInfo'),e)
  command('remove').disabled=end||items.length<=2
  command('remove').title=end?'需要保留终点':items.length<=2?'至少保留一个目标':'删除选中对象'
  command('add').disabled=items.length>=12
  get('.sceneRule').textContent=`拾取或点亮 ${rule.value??'…'} 个对象后，${kinds[win.kind]}${win.visible?'解锁':'出现'}。点击终点即可通关。`
  check()
  // A newly disabled toolbar button would send subsequent shortcuts to the page.
  if(focused?.disabled&&form.contains(focused))list.children[index].focus({preventScroll:true})
 }
 function assetInfo(){
  const box=get('#sceneAssetInfo')
  box.hidden=!box.hidden
  command('asset').setAttribute('aria-expanded',String(!box.hidden))
  showSceneAsset(box,current())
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
  if(b.dataset.issueField!==undefined){
   if(b.dataset.issueObject)select(b.dataset.issueObject)
   const field=fields[b.dataset.issueField]
   field?.focus({preventScroll:true});field?.scrollIntoView({block:'nearest'})
   return
  }
  switch(b.dataset.scene){
   case 'preview':return propose()
   case 'discard':dismiss();return check()
   case 'confirm':return confirmSelection()
   case 'cancel':return $('#dialog').close()
   case 'undo':return travel(undo,redo)
   case 'redo':return travel(redo,undo)
   case 'asset':return assetInfo()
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
  if(input.type==='search')return
  if(input===prompt||input===scope){dismiss();check();return}
  if(drag)return refresh()
  const numeric=input.type==='number',before=snapshot()
  const value=numeric?(input.value===''?null:input.valueAsNumber):input.value
  switch(input.name){
   case 'kind':{
    const entity=current()
    input.value=entity.kind
    if(value===entity.kind)return
    return confirmSceneAsset(entity,{id:value},()=>{
     entity.kind=value
     record(before)
     refresh()
    })
   }
   case 'x':case 'y':current()[input.name]=value;break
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
