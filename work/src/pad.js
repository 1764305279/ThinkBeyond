// One drawing for the live controls and the inert previews in both settings sheets.
function padFace(sample=false){
 const key=(name,label,content)=>sample
  ? `<span class="padKey" data-key="${name}">${content}</span>`
  : `<button type="button" class="padKey" data-key="${name}" aria-label="${label}" aria-pressed="false">${content}</button>`
 const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10.3 5.4a2.1 2.1 0 0 1 3.4 0l7 9.5c1 1.4.1 3.1-1.7 3.1H5c-1.8 0-2.7-1.7-1.7-3.1Z"/></svg>'
 return `<div class="directions" role="group" aria-label="方向键">
  ${key('up','向上',arrow)}${key('left','向左',arrow)}${key('right','向右',arrow)}${key('down','向下',arrow)}
  <span class="padCenter"></span></div>
  <div class="padActions" role="group" aria-label="动作键">
  ${key('precision','B 按住微调','<b>B</b><small>微调</small>')}
  ${key('boost','A 按住加速','<b>A</b><small>加速</small>')}</div>`
}
function padPreview(style,side='left',tone='mint'){
 return `<div class="padSample" data-tone="${tone}" data-pad="${style}" data-side="${side}" aria-hidden="true">${padFace(true)}</div>`
}

// Each contact has an owner. Latch quick taps until the first actual simulation
// tick, even on a display that refreshes faster than the game clock.
function mountPad(board,canvas,canPlay,steer,pause){
 const pad=document.createElement('div')
 pad.className='touchPad'
 pad.setAttribute('role','group')
 pad.setAttribute('aria-label','虚拟按键')
 pad.innerHTML=padFace()
 board.append(pad)
 const cross=pad.querySelector('.directions')
 const buttons=[...pad.querySelectorAll('button')]
 const contacts=new Map(),pending=new Set()
 let held=new Set()
 function refresh(){
  held=new Set([...contacts.values()].flatMap(c=>c.keys))
  for(const b of buttons)b.setAttribute('aria-pressed',String(held.has(b.dataset.key)))
 }
 function sample(){
  if(!pending.size&&!held.size)return
  const state={}
  for(const k of held)state[k]=true
  for(const k of pending)state[k]=true
  pending.clear()
  return state
 }
 function clear(){
  for(const [id,{owner}] of contacts){
   if(owner.hasPointerCapture(id))owner.releasePointerCapture(id)
  }
  contacts.clear();pending.clear();refresh()
 }
 function configure(design){
  clear()
  pad.dataset.pad=playerSettings.padStyle==='auto'?design.pad:playerSettings.padStyle
  pad.dataset.side=playerSettings.padSide
  pad.hidden=playerSettings.padSide==='off'
 }
 // A slide may cross the center (neutral) or a corner (two directions).
 function hit(e,owner){
  const r=owner.getBoundingClientRect()
  const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
  if(x<0||x>1||y<0||y>1)return []
  if(owner!==cross)return [owner.dataset.key]
  const keys=[]
  if(x<1/3)keys.push('left')
  if(x>2/3)keys.push('right')
  if(y<1/3)keys.push('up')
  if(y>2/3)keys.push('down')
  return keys
 }
 function update(e,owner,keys){
  contacts.set(e.pointerId,{owner,keys,portrait:innerHeight>=innerWidth})
  if(owner===cross&&keys.length)steer()
  refresh()
 }
 pad.onpointerdown=e=>{
  if(!canPlay()||e.button!==0||pad.hidden)return
  const owner=e.target.closest('.directions,.padActions button')
  if(!owner)return
  e.preventDefault()
  canvas.focus({preventScroll:true})
  owner.setPointerCapture(e.pointerId)
  const keys=hit(e,owner)
  for(const key of keys)pending.add(key)
  update(e,owner,keys)
 }
 pad.onpointermove=e=>{
  const contact=contacts.get(e.pointerId)
  if(!contact)return
  const keys=hit(e,contact.owner)
  if(keys.join()===contact.keys.join())return
  for(const k of contact.keys)pending.delete(k)
  update(e,contact.owner,keys)
 }
 pad.onpointerup=pad.onlostpointercapture=e=>{
  const contact=contacts.get(e.pointerId)
  if(!contact)return
  if(e.type==='lostpointercapture')for(const k of contact.keys)pending.delete(k)
  contacts.delete(e.pointerId)
  refresh()
 }
 pad.onpointercancel=e=>{if(contacts.has(e.pointerId))pause()}
 pad.oncontextmenu=e=>e.preventDefault()
 // Keyboard activation and assistive technology produce clicks without a pointer.
 pad.onclick=e=>{
  const button=e.target.closest('button')
  if(e.detail||!button||!canPlay()||pad.hidden)return
  if(cross.contains(button))steer()
  pending.add(button.dataset.key)
 }
 return {configure,clear,sample,
  steering:()=>[...contacts.values()].some(c=>c.owner===cross&&c.keys.length),
  rotated:()=>[...contacts.values()].some(c=>c.portrait!==(innerHeight>=innerWidth)),
  destroy(){clear();pad.remove()}
 }
}
