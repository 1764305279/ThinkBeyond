// The browser maps physical keys and pointers to the same two controller states.
const duelPlayers=[
 {name:'赤焰',keys:['KeyA','KeyD','KeyW','KeyS','KeyJ','KeyK'],labels:['A','D','W','S','J','K']},
 {name:'霜影',keys:['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Digit1','Digit2'],labels:['←','→','↑','↓','1','2']}
]
const duelAliases={Numpad1:'Digit1',Numpad2:'Digit2',KeyO:'Digit1',KeyP:'Digit2'}
const duelMoves=['左','右','跳','防','攻','技']

function duelLegend(){
 return `<div class="duelLegend">${duelPlayers.map(({name,labels},i)=>`<div class="team${i}">
  <b>${i+1}P · ${name}</b><span>${labels.slice(0,2).join(' / ')} 移动</span>
  <span>${labels[2]} 跳 · ${labels[3]} 防</span><span>${labels[4]} 攻 · ${labels[5]} 技</span>
 </div>`).join('')}</div>`
}
function duelOverlay(){
 const meters=duelPlayers.map(({name},i)=>`<div class="duelMeter team${i}">
   <div><b>${i+1}P　${name}</b><strong id="hp${i}"></strong></div>
   <div class="duelBar"><i></i></div><small></small>
  </div>`)
 const pads=duelPlayers.map(({keys,labels,name},i)=>`<div class="team${i}" role="group" aria-label="${name}">
  ${keys.map((key,j)=>`<button type="button" data-key="${key}" aria-label="${name}${duelMoves[j]}"><kbd>${labels[j]}</kbd>${duelMoves[j]}</button>`).join('')}
 </div>`)
 return `<div class="duelMeters">${meters[0]}<b id="time"></b>${meters[1]}</div>
  <div class="duelPads">${pads.join('')}</div>`
}
function duelResult({fighters,outcome}){
 const title={p1:'1P 赤焰获胜',p2:'2P 霜影获胜',draw:'平局'}[outcome]
 const score=fighters.map(({hp})=>hp).join('  ∶  ')
 return `<h2>${title}</h2><p>剩余生命值　${score}</p>`
}
function duelController(board,onInput){
 const pads=board.querySelector('.duelPads')
 const buttons=new Map([...pads.querySelectorAll('button')].map(b=>[b.dataset.key,b]))
 const meters=[...board.querySelectorAll('.duelMeter')].map(node=>({
  hp:node.querySelector('strong'),bar:node.querySelector('i'),skill:node.querySelector('small')
 }))
 // Track each physical source so releasing a finger never cancels a held keyboard key.
 const held=new Map(),pending=new Set()
 // A captured finger may be between buttons when the match is paused.
 const pointers=new Set()
 function release(source){
  const key=held.get(source)
  if(!key)return
  held.delete(source)
  if(![...held.values()].includes(key))buttons.get(key).classList.remove('pressed')
 }
 function press(source,key){
  if(held.get(source)===key)return
  release(source)
  if(!buttons.has(key))return
  held.set(source,key)
  pending.add(key)
  buttons.get(key).classList.add('pressed')
  onInput?.()
 }
 pads.onpointerdown=e=>{
  const button=e.target.closest('button')
  if(!button||board.dataset.state!=='run'||e.button!==0)return
  e.preventDefault()
  pads.setPointerCapture(e.pointerId)
  pointers.add(e.pointerId)
  press(e.pointerId,button.dataset.key)
 }
 pads.onpointermove=e=>{
  if(board.dataset.state!=='run'||!pointers.has(e.pointerId))return
  const button=document.elementFromPoint(e.clientX,e.clientY)?.closest('.duelPads button')
  press(e.pointerId,button?.dataset.key)
 }
 pads.onpointerup=pads.onpointercancel=pads.onlostpointercapture=e=>{
  pointers.delete(e.pointerId)
  release(e.pointerId)
 }
 pads.oncontextmenu=e=>e.preventDefault()
 return {
  down(e){
   const key=duelAliases[e.code]||e.code
   if(e.ctrlKey||e.metaKey||e.altKey||!buttons.has(key))return
   e.preventDefault()
   if(!e.repeat)press(e.code,key)
  },
  up:e=>release(e.code),
  clear(){
   for(const id of pointers){
    if(pads.hasPointerCapture(id))pads.releasePointerCapture(id)
   }
   pointers.clear()
   for(const source of held.keys())release(source)
   pending.clear()
  },
  sample(){
   // A tap shorter than one tick must still reach Rust once.
   for(const key of held.values())pending.add(key)
   const inputs=duelPlayers.map(({keys})=>{
    const [left,right,jump,guard,attack,skill]=keys.map(key=>pending.has(key))
    return {dx:right-left,jump,guard,attack,skill}
   })
   pending.clear()
   return inputs
  },
  refresh(fighters,maxHp){
   fighters.forEach(({hp,cooldown},i)=>{
    const meter=meters[i]
    if(meter.hp.textContent!==String(hp)){
     meter.hp.textContent=hp
     meter.bar.style.transform=`scaleX(${hp/maxHp})`
    }
    const label=cooldown>0?`冷却 ${cooldown.toFixed(1)} s`:'技能就绪'
    if(meter.skill.textContent!==label)meter.skill.textContent=label
   })
  }
 }
}
