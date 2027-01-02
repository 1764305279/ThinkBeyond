// Host-side bindings only. The engine selects nearby IDs, advances time, and draws pixels.
function spatialAssets(){
 return JSON.parse(document.querySelector('#models')?.textContent||'{}')
}
function verifySpatial(cfg){
 if(!isSpatial(cfg))return ''
 let session
 try{
  spatialMedia(cfg)
  session=weft.spatial(cfg,spatialAssets())
  session.pixels(64,36)
  return ''
 }catch(err){return err.message}
 finally{session?.free()}
}
function spatialPad(){
 return '<div class="spatialPad" hidden><div class="directions">'+
  [['w','↑','上'],['a','←','左'],['s','↓','下'],['d','→','右']].map(([k,arrow,title])=>
    '<button type="button" data-move="'+k+'" aria-label="向'+title+'移动">'+arrow+'</button>').join('')+
  '</div><div class="spatialTools">'+
  '<div class="orbitPanel" role="group" aria-label="调整视角" hidden>'+
  [['left','↶','左转'],['right','↷','右转'],['farther','−','拉远'],['closer','＋','拉近'],['reset','复位','恢复默认视角']].map(([action,label,title])=>
    '<button type="button" data-orbit="'+action+'" aria-label="'+title+'" title="'+title+'">'+label+'</button>').join('')+
  '</div><button type="button" data-orbit-toggle aria-expanded="false">视角</button>'+
  '<button type="button" data-move="use">交互</button></div></div>'
}
function connectSpatial(board,canvas,active,input,onCamera){
 const pad=board.querySelector('.spatialPad')
 const use=pad.querySelector('[data-move=use]')
 const toggle=pad.querySelector('[data-orbit-toggle]')
 const panel=pad.querySelector('.orbitPanel')
 const showCamera=open=>{
  panel.hidden=!open
  toggle.setAttribute('aria-expanded',String(open))
 }
 const pointers=new Map()
 const padKey=(key,down)=>{
  input({kind:'pad',code:'Key'+(key==='use'?'E':key.toUpperCase()),down})
 }
 pad.onpointerdown=e=>{
  const button=e.target.closest('[data-move]')
  if(!button||!active())return
  e.preventDefault()
  button.setPointerCapture(e.pointerId)
  const key=button.dataset.move
  if(![...pointers.values()].includes(key))padKey(key,true)
  pointers.set(e.pointerId,key)
 }
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
  const key=pointers.get(e.pointerId)
  if(pointers.delete(e.pointerId)&&![...pointers.values()].includes(key))padKey(key,false)
 }
 pad.onclick=e=>{
  if(!active())return
  if(e.target===toggle){showCamera(panel.hidden);return}
  const action=e.target.closest('[data-orbit]')?.dataset.orbit
  if(action){
   onCamera(action)
   if(e.detail)canvas.focus({preventScroll:true})
   return
  }
  if(e.detail===0&&e.target===use){padKey('use',true);padKey('use',false)}
 }
 return {
  reset(){pointers.clear()},
  visible(value){pad.hidden=!value;if(!value)showCamera(false)},
  draw(session,state){
   if(!session)return
   const {width,height}=canvas
   const rgba=session.pixels(width,height)
   canvas.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0)
   use.classList.toggle('inReach',!!state.nearby)
   use.textContent=state.falling?'复位中':state.nearby?'交互 · E':'靠近目标'
  }
 }
}

function previewModel(box,model){
 let view
 try{
  const data=spatialAssets()[model.id+'-v'+model.version]
  if(!data)throw new Error('模型缺失，无法预览。')
  view=weft.view(model)
  view.load(model,Uint8Array.from(atob(data),c=>c.charCodeAt(0)))
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  canvas.getContext('2d').putImageData(new ImageData(view.pixels(128,128,-0.35),128,128),0,0)
  box.append(canvas)
  return true
 }catch(err){
  box.setAttribute('role','alert')
  box.textContent=err.message
  return false
 }finally{view?.free()}
}

function openSpatialEditor(cfg,onApply){
 const entities=cfg.entities,assets=spatialAssets()
 const upgraded=weft.upgrade3d(cfg)
 const options=entities.map((e,i)=>opt(String(i),sceneNames[e.kind]+' · '+esc(e.id))).join('')
 // Shared files only contain the models used by their published snapshot.
 const models=['key','starlight','beacon','door','boat'].filter(id=>assets[id+'-v1'])
 const catalog=JSON.parse($('#kitData')?.textContent||'{}').catalog||{}
 const floors=Object.keys(assets).filter(key=>/^floor-v[1-9]\d*$/.test(key)&&assets['wall-v1'])
 const floorLabel=key=>key==='floor-v1'?'经典蓝砖':catalog[key]?.label||'随作品提供的地面 · '+key.slice(6)
 modal('编辑三维场景',`<form id="spatialEditor" novalidate><button type="button" class="btn" id="openKit">组件与预制件</button>
  <p>点击可见模型或从列表选择对象。以场地中心为原点，向右为 X 正方向，向下为 Z 正方向。每次移动 0.1 米。</p>
  <label>移动对象<select name="entity">${options}<option value="wall">矮墙</option></select></label>
  <input type="search" aria-label="搜索场景对象" placeholder="搜索名称或对象 ID">
  <div class="spatialObjects" role="group" aria-label="选择对象">${entities.map((_,i)=>`<button type="button" data-spatial-select="${i}"></button>`).join('')}</div>
  <small class="sceneEmpty" hidden>没有匹配对象，请更换关键词。</small>
  <label id="groupAssignment"><input type="checkbox" name="group2"> 将所选对象计入第二组</label>
  <label id="groupThreshold" hidden>第二组达标数量<input type="number" name="secondary" min="1" max="11" step="1"></label>
  <canvas width="480" height="270" aria-label="场地预览"></canvas>
  ${floors.length?`<label>地面材质<select name="floor"${floors.length===1?' disabled':''}>${floors.map(key=>opt(key,esc(floorLabel(key)))).join('')}</select></label>`:''}
  <fieldset class="propertyGroup" data-group="appearance"><legend>外观</legend>
   <div class="spatialSelection"><label>对象模型<select name="model">${models.map(id=>opt(id,sceneNames[id]+' · v1')).join('')}</select></label>
    <button type="button" class="btn" data-spatial-asset aria-controls="spatialAssetInfo" aria-expanded="false">素材信息</button></div>
   <div class="assetInfo spatialAssetInfo" id="spatialAssetInfo" hidden role="status"></div>
  </fieldset>
  <fieldset class="propertyGroup" data-group="position"><legend>位置</legend><div class="sceneFields">
   <label data-field-label="x">横向 X（米）<input name="x" type="number" min="-5.1" max="5.1" step="0.1" required></label>
   <label data-field-label="z">纵向 Z（米）<input name="z" type="number" min="-3.1" max="3.1" step="0.1" required></label>
  </div></fieldset>
  <fieldset class="propertyGroup" data-group="target"><legend>目标</legend><div class="sceneFields">
   <label data-field-label="target">达标数量（个）<input name="target" type="number" min="1" max="${entities.length-1}" required></label>
   <label data-field-label="time">限时（秒）<input name="time" type="number" min="10" max="120" required></label>
  </div></fieldset>
  <div id="spatialIssues" class="propertyIssues" role="group" aria-label="需要修正的问题"></div>
  <div role="alert" class="error" id="sceneError"></div>
  <div class="row"><button type="button" class="btn" name="undo">撤销</button>
  <button type="button" class="btn" name="redo">重做</button>
  <button type="submit" class="btn primary">应用到草稿</button></div></form>`)
 const openKit=$('#openKit')
 const form=$('#spatialEditor'),fields=form.elements
 const canvas=form.querySelector('canvas'),ctx=canvas.getContext('2d')
 const objects=form.querySelector('.spatialObjects'),info=form.querySelector('.spatialAssetInfo')
 const assetButton=form.querySelector('[data-spatial-asset]'),submit=form.querySelector('[type=submit]')
 let draft=copy(cfg),editing=null
 const undo=[],redo=[]
 const editingWall=()=>fields.entity.value==='wall'
 const current=()=>editingWall()?(draft.wall??upgraded.wall):draft.entities[Number(fields.entity.value)]
 openKit.onclick=()=>{
  if(!openKit.disabled)openWorkshop(draft,onApply,editingWall()?0:Number(fields.entity.value))
 }
 function upgradeDraft(){
  if(!draft.wall)draft={...copy(upgraded),entities:draft.entities,rules:draft.rules,time:draft.time}
 }
 const snapshot=()=>({draft:copy(draft),selected:fields.entity.value})
 function record(before){
  undo.push(before)
  if(undo.length>64)undo.shift()
  redo.length=0
 }
 function assetInfo(){
  if(editingWall())return
  info.hidden=!info.hidden
  assetButton.setAttribute('aria-expanded',String(!info.hidden))
  showSceneAsset(info,current())
 }
 function problemList(){
  const issues=[]
  const range=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
  if(!range(draft.time,10,120))issues.push({field:'time',message:'限时请填 10 至 120 之间的整数。'})
  if(!range(sceneGoal(draft).value,1,entities.length-1))issues.push({field:'target',message:`达标数量请填 1 至 ${entities.length-1} 之间的整数。`})
  for(const e of draft.entities){
   for(const [field,max] of [['x',51],['z',31]]){
    if(!range(e[field],-max,max))issues.push({field,object:e.id,message:`对象 ${e.id} 的 ${field.toUpperCase()} 坐标应在 -${max/10} 至 ${max/10} 米之间，步长 0.1 米。`})
   }
  }
  if(draft.wall){
   for(const [field,max] of [['x',41],['z',37]]){
    if(!range(draft.wall[field],-max,max))issues.push({field,wall:true,message:'矮墙坐标超出范围或不是 0.1 米的整数倍。'})
   }
  }
  if(draft.secondary&&!range(draft.secondary.value,1,11))issues.push({field:'secondary',message:'第二组达标数量请填 1 至 11 之间的整数。'})
  if(issues.length)return issues
  // Leave spatial constraints (walls, spawn and clearance) to Rust.
  const problem=weft.validate(draft)
  if(!problem)return []
  const object=draft.entities.find(e=>problem.startsWith('对象 '+e.id+' '))?.id
  return [{message:problem,object,field:object?'x':null}]
 }
 const updateSearch=sceneSearch(form,objects,()=>draft.entities)
 function display(){
  if(fields.floor)fields.floor.value=draft.wall?'floor-v'+draft.stage.version:'floor-v1'
  const group=draft.secondary
  $('#groupAssignment').hidden=editingWall()||current().id===sceneGoal(draft).target
  fields.group2.checked=group?.sources.includes(current().id)??false
  $('#groupThreshold').hidden=!group
  fields.secondary.disabled=!group
  fields.secondary.required=!!group
  if(editing!==fields.secondary)fields.secondary.value=group?.value??1
  fields.x.min=editingWall()?-4.1:-5.1
  fields.x.max=editingWall()?4.1:5.1
  fields.z.min=editingWall()?-3.7:-3.1
  fields.z.max=editingWall()?3.7:3.1
  const counts={},entity=current()
  draft.entities.forEach((e,i)=>{
   counts[e.kind]=(counts[e.kind]||0)+1
   const name=sceneNames[e.kind]
   fields.entity.options[i].textContent=name+' · '+e.id
   objects.children[i].textContent=name+' '+counts[e.kind]+(e.id===sceneGoal(draft).target?'（终点）':'')
   objects.children[i].setAttribute('aria-pressed',String(e===entity))
  })
  updateSearch(fields.entity.value)
  fields.model.closest('fieldset').hidden=editingWall()
  if(!editingWall()){
   fields.model.value=entity.model.id
   showSceneAsset(info,entity)
  }
  const metres=n=>n==null?'':n/10
  const values={x:metres(entity.x),z:metres(entity.z),time:draft.time,target:sceneGoal(draft).value}
  for(const [key,value] of Object.entries(values))if(fields[key]!==editing)fields[key].value=value??''
  fields.undo.disabled=!undo.length
  fields.redo.disabled=!redo.length
  const problems=problemList()
  for(const node of form.querySelectorAll('[aria-invalid]'))node.removeAttribute('aria-invalid')
  for(const item of problems){
   if(item.field&&(!item.object||item.object===entity.id))fields[item.field].setAttribute('aria-invalid','true')
  }
  form.querySelector('#spatialIssues').innerHTML=problems.filter(item=>item.field).map(item=>`<button type="button" class="propertyIssue" data-wall="${item.wall?1:0}" data-issue-field="${item.field}" data-issue-object="${esc(item.object||'')}">${esc(item.message)}</button>`).join('')
  view=null
  let session
  submit.disabled=openKit.disabled=true
  if(problems.length){$('#sceneError').textContent=problems[0].message;return}
  try{
   session=weft.spatial(draft,assets)
   view=session.editorView(canvas.width,canvas.height)
   outline(entity.id)
   $('#sceneError').textContent=''
   openKit.disabled=false
   submit.disabled=!diff(cfg,draft).length
  }catch(err){$('#sceneError').textContent=err.message}
  finally{session?.free()}
 }
 function travel(from,to){
  if(!from.length)return
  editing=null
  to.push(snapshot())
  const state=from.pop()
  draft=state.draft
  fields.entity.value=state.selected
  display()
 }
 fields.undo.onclick=()=>travel(undo,redo)
 fields.redo.onclick=()=>travel(redo,undo)
 form.addEventListener('click',e=>{
  const select=e.target.closest('[data-spatial-select]')
  if(select){fields.entity.value=select.dataset.spatialSelect;display();return}
  if(e.target.closest('[data-spatial-asset]')){assetInfo();return}
  const issue=e.target.closest('[data-issue-field]')
  if(issue){
   if(issue.dataset.wall==='1'){fields.entity.value='wall';display()}
   else if(issue.dataset.issueObject){
    fields.entity.value=String(draft.entities.findIndex(o=>o.id===issue.dataset.issueObject))
    display()
   }
   fields[issue.dataset.issueField].focus()
  }
 })
 let view
 function outline(selected){
  const {width,height}=canvas,{pixels,slots,ids}=view
  const slot=ids.indexOf(selected)+1
  ctx.putImageData(new ImageData(pixels,width,height),0,0)
  if(!slot)return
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
 }
 canvas.onclick=event=>{
  if(!view)return
  const rect=canvas.getBoundingClientRect()
  const id=view.pick(Math.floor((event.clientX-rect.left)*canvas.width/rect.width),
   Math.floor((event.clientY-rect.top)*canvas.height/rect.height))
  if(!id)return
  const index=view.ids.indexOf(id)
  if(index<0)return
  form.querySelector('input[type=search]').value=''
  fields.entity.value=String(index)
  display()
 }
 canvas.addEventListener('dblclick',assetInfo)
 form.onchange=e=>{
  if(e.target===fields.entity)return display()
  if(e.target===fields.floor){
   const key=fields.floor.value
   if(!floors.includes(key))return display()
   const version=Number(key.slice(7))
   if(version===(draft.wall?draft.stage.version:1))return
   record(snapshot())
   upgradeDraft()
   draft.stage={id:'floor',version}
   return display()
  }
  if(e.target===fields.group2){
   const id=current().id
   record(snapshot())
   if(fields.group2.checked){
    upgradeDraft()
    draft.secondary??={sources:[],value:1}
    draft.secondary.sources.push(id)
   }else{
    draft.secondary.sources=draft.secondary.sources.filter(source=>source!==id)
    if(!draft.secondary.sources.length)delete draft.secondary
   }
   return display()
  }
  if(e.target!==fields.model||editingWall())return
  const entity=current(),id=fields.model.value
  fields.model.value=entity.model.id
  if(id===entity.model.id||!models.includes(id))return
  const model={id,version:1}
  confirmSceneAsset(entity,model,()=>{
   record(snapshot())
   entity.model=model
   entity.kind=id==='starlight'?'key':id
   display()
  })
 }
 form.oninput=e=>{
  const input=e.target
  if(input.type!=='number')return
  const key=input.name,position=key==='x'||key==='z'
  const obj=position?current():key==='time'?draft:key==='secondary'?draft.secondary:sceneGoal(draft)
  const property=key==='target'||key==='secondary'?'value':key
  const value=input.value===''?null:input.valueAsNumber*(position?10:1)
  if(obj[property]===value)return
  if(editing!==input)record(snapshot())
  editing=input
  if(position&&editingWall()){upgradeDraft();draft.wall[property]=value}
  else obj[property]=value
  display()
 }
 form.onfocusout=()=>{editing=null}
 form.onkeydown=e=>{
  if(e.isComposing||!(e.ctrlKey||e.metaKey)||!['z','y'].includes(e.key.toLowerCase()))return
  e.preventDefault()
  if(e.key.toLowerCase()==='y'||e.shiftKey)travel(redo,undo)
  else travel(undo,redo)
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const problem=problemList()[0]?.message||verifySpatial(draft)
  if(problem){$('#sceneError').textContent=problem;return}
  if(diff(cfg,draft).length)onApply(copy(draft))
 }
 display()
}
