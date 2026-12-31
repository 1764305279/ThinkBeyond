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
