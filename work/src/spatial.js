// Host-side bindings only. The engine selects nearby IDs, advances time, and draws pixels.
function spatialAssets(){
 return JSON.parse(document.querySelector('#models')?.textContent||'{}')
}
function verifySpatial(cfg){
 if(!isSpatial(cfg))return ''
 let session
 try{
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
  '</div><button type="button" data-move="use">交互</button></div>'
}
function connectSpatial(board,canvas,active,input){
 const pad=board.querySelector('.spatialPad')
 const use=pad.querySelector('[data-move=use]')
 const pointers=new Map()
 const padKey=(key,down)=>input({kind:'pad',code:'Key'+(key==='use'?'E':key.toUpperCase()),down})
 pad.onpointerdown=e=>{
  const button=e.target.closest('button')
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
  if(active()&&e.detail===0&&e.target===use){padKey('use',true);padKey('use',false)}
 }
 return {
  reset(){pointers.clear()},
  visible(value){pad.hidden=!value},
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

function openSpatialEditor(cfg,onApply){
 const entities=cfg.entities
 const upgraded=weft.upgrade3d(cfg)
 const options=entities.map((e,i)=>opt(String(i),sceneNames[e.kind]+' · '+e.id)).join('')
 modal('编辑三维场景',`<form id="spatialEditor">
  <p>以场地中心为原点，向右为 X 正方向，向下为 Z 正方向。每次移动 0.1 米。</p>
  <label>移动对象<select name="entity">${options}<option value="wall">矮墙</option></select></label>
  <div class="sceneFields">
   <label>横向 X（米）<input name="x" type="number" min="-5.1" max="5.1" step="0.1" required></label>
   <label>纵向 Z（米）<input name="z" type="number" min="-3.1" max="3.1" step="0.1" required></label>
   <label>第一组达标数量<input name="target" type="number" min="1" max="${entities.length-1}" required></label>
   <label>限时（秒）<input name="time" type="number" min="10" max="120" required></label>
  </div>
  <label id="groupAssignment"><input type="checkbox" name="group2"> 将所选对象计入第二组</label>
  <label id="groupThreshold" hidden>第二组达标数量<input type="number" name="secondary" min="1" max="11" step="1"></label>
  <canvas width="480" height="270" aria-label="场地预览"></canvas>
  <div role="alert" class="error" id="sceneError"></div>
  <div class="row"><button type="button" class="btn" name="undo">撤销</button>
  <button type="button" class="btn" name="redo">重做</button>
  <button type="submit" class="btn primary">应用到草稿</button></div></form>`)
 const form=$('#spatialEditor'),fields=form.elements
 const canvas=form.querySelector('canvas'),ctx=canvas.getContext('2d')
 let draft=copy(cfg)
 const undo=[],redo=[]
 const editingWall=()=>fields.entity.value==='wall'
 const current=()=>editingWall()?(draft.wall??upgraded.wall):draft.entities[Number(fields.entity.value)]
 function upgradeDraft(){
  if(!draft.wall)draft={...copy(upgraded),entities:draft.entities,rules:draft.rules,time:draft.time}
 }
 function display(){
  const group=draft.secondary
  $('#groupAssignment').hidden=editingWall()||current().id===sceneGoal(draft).target
  fields.group2.checked=group?.sources.includes(current().id)??false
  $('#groupThreshold').hidden=!group
  fields.secondary.disabled=!group
  fields.secondary.required=!!group
  fields.secondary.value=group?.value??1
  fields.x.min=editingWall()?-4.1:-5.1
  fields.x.max=editingWall()?4.1:5.1
  fields.z.min=editingWall()?-3.7:-3.1
  fields.z.max=editingWall()?3.7:3.1
  fields.x.value=current().x/10
  fields.z.value=current().z/10
  fields.time.value=draft.time
  fields.target.value=sceneGoal(draft).value
  fields.undo.disabled=!undo.length
  fields.redo.disabled=!redo.length
  const problem=weft.validate(draft)
  let session
  try{
   if(problem)throw new Error(problem)
   session=weft.spatial(draft,spatialAssets())
   ctx.putImageData(new ImageData(session.pixels(480,270),480,270),0,0)
   $('#sceneError').textContent=''
  }catch(err){$('#sceneError').textContent=err.message}
  finally{session?.free()}
 }
 function travel(from,to){
  if(!from.length)return
  to.push(draft)
  draft=from.pop()
  display()
 }
 fields.undo.onclick=()=>travel(undo,redo)
 fields.redo.onclick=()=>travel(redo,undo)
 form.onchange=e=>{
  if(e.target!==fields.entity){
   const before=copy(draft)
   const key=e.target.name,value=e.target.valueAsNumber
   if(key==='group2'){
    const id=current().id
    if(fields.group2.checked){
     upgradeDraft()
     draft.secondary??={sources:[],value:1}
     draft.secondary.sources.push(id)
    }else{
     draft.secondary.sources=draft.secondary.sources.filter(source=>source!==id)
     if(!draft.secondary.sources.length)delete draft.secondary
    }
   }else if(!Number.isFinite(value)||!e.target.validity.valid)return
   if(key==='secondary')draft.secondary.value=value
   if(key==='x'||key==='z'){
    if(editingWall())upgradeDraft()
    current()[key]=Math.round(value*10)
   }
   if(key==='time')draft.time=value
   if(key==='target')sceneGoal(draft).value=value
   undo.push(before)
   if(undo.length>64)undo.shift()
   redo.length=0
  }
  display()
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const problem=weft.validate(draft)||verifySpatial(draft)
  if(problem){$('#sceneError').textContent=problem;return}
  onApply(copy(draft))
 }
 display()
}
