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
function connectSpatial(board,canvas,active){
 const pad=board.querySelector('.spatialPad')
 const use=pad.querySelector('[data-move=use]')
 const pointers=new Map()
 let action=false
 pad.onpointerdown=e=>{
  const button=e.target.closest('button')
  if(!button||!active())return
  e.preventDefault()
  button.setPointerCapture(e.pointerId)
  const key=button.dataset.move
  if(key==='use')action=true
  else pointers.set(e.pointerId,key)
 }
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>pointers.delete(e.pointerId)
 pad.onclick=e=>{if(active()&&e.detail===0&&e.target===use)action=true}
 return {
  act(){action=true},
  reset(){action=false;pointers.clear()},
  visible(value){pad.hidden=!value},
  input(keys){
   const pressed=new Set([...keys,...pointers.values()])
   const axis=(pos,neg)=>Number(pressed.has(pos))-Number(pressed.has(neg))
   const dx=Math.sign(axis('d','a')+axis('ArrowRight','ArrowLeft'))
   const dz=Math.sign(axis('s','w')+axis('ArrowDown','ArrowUp'))
   const interact=action
   action=false
   return {dx,dz,interact}
  },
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
 const options=entities.map((e,i)=>opt(String(i),sceneNames[e.kind]+' · '+e.id)).join('')
 modal('编辑三维场景',`<form id="spatialEditor">
  <p>以场地中心为原点，向右为 X 正方向，向下为 Z 正方向。每次移动 0.1 米。更换模型只改变外观，互动规则保持不变。</p>
  <div class="sceneFields">
   <label>选择对象<select name="entity">${options}</select></label>
   <label>模型资源<select name="asset" aria-label="模型资源"></select></label>
  </div>
  <div class="sceneFields">
   <label>横向 X（米）<input name="x" type="number" min="-5.1" max="5.1" step="0.1" required></label>
   <label>纵向 Z（米）<input name="z" type="number" min="-3.1" max="3.1" step="0.1" required></label>
   <label>达标数量<input name="target" type="number" min="1" max="${entities.length-1}" required></label>
   <label>限时（秒）<input name="time" type="number" min="10" max="120" required></label>
  </div>
  <canvas width="480" height="270" aria-label="场地预览"></canvas>
  <div role="alert" class="error" id="sceneError"></div>
  <div class="row"><button type="button" class="btn" name="undo">撤销</button>
  <button type="button" class="btn" name="redo">重做</button>
  <button type="submit" class="btn primary">应用到草稿</button></div></form>`)
 const form=$('#spatialEditor'),fields=form.elements
 const canvas=form.querySelector('canvas'),ctx=canvas.getContext('2d')
 let draft=copy(cfg)
 const undo=[],redo=[]
 const current=()=>draft.entities[Number(fields.entity.value)]
 function display(){
  const ref=current().model
  const looks={key:'晨光钥匙',starlight:'星芒钥匙',door:'拱门',beacon:'灯塔',boat:'救援船'}
  // Only list assets actually shipped with this edition or legacy shared file.
  const available=spatialAssets()
  fields.asset.innerHTML=Object.entries(looks)
   .filter(([id])=>available[id+'-v1'])
   .map(([id,name])=>opt(id,name+' · v1',ref.id)).join('')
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
   if(key==='asset')current().model={id:fields.asset.value,version:1}
   else if(!Number.isFinite(value)||!e.target.validity.valid)return
   if(key==='x'||key==='z')current()[key]=Math.round(value*10)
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
