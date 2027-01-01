const duoPlayers=[
 {name:'薄荷兔',keys:['KeyA','KeyD','KeyW']},
 {name:'琥珀狸',keys:['ArrowLeft','ArrowRight','ArrowUp']}
]

function duoControls(){
 const arrows=['back','arrow','up']
 const actions=['向左','向右','跳跃']
 const pads=duoPlayers.map(({name,keys})=>{
  const buttons=keys.map((key,i)=>
   `<button type="button" data-duo-key="${key}" aria-label="${name}${actions[i]}" tabindex="-1">${icon(arrows[i],23)}</button>`
  )
  return `<div class="duoPad"><b>${name}</b>${buttons.join('')}</div>`
 })
 return `<div class="duoControls">${pads[0]}<span id="duoHint" role="status"></span>${pads[1]}</div>`
}

// Track the source as well as the key. Lifting one finger must not cancel a
// keyboard press or another finger holding the same direction.
function bindDuoControls(board,onInput){
 const bar=board.querySelector('.duoControls')
 const buttons=new Map([...bar.querySelectorAll('button')].map(b=>[b.dataset.duoKey,b]))
 const sources=new Map()
 const pressed=new Set()
 const jumps=new Set()
 function press(source,key){
  if(!buttons.has(key)||sources.has(source))return
  sources.set(source,key)
  if(pressed.has(key))return
  pressed.add(key)
  if(key==='KeyW'||key==='ArrowUp')jumps.add(key)
  buttons.get(key).classList.add('held')
  onInput?.()
 }
 function release(source){
  const key=sources.get(source)
  if(!sources.delete(source))return
  for(const other of sources.values())if(other===key)return
  pressed.delete(key)
  buttons.get(key).classList.remove('held')
 }
 bar.onpointerdown=e=>{
  const button=e.target.closest('[data-duo-key]')
  if(!button||e.button!==0||board.dataset.state!=='run')return
  e.preventDefault()
  button.setPointerCapture(e.pointerId)
  press(e.pointerId,button.dataset.duoKey)
 }
 bar.onpointerup=bar.onpointercancel=bar.onlostpointercapture=e=>release(e.pointerId)
 bar.oncontextmenu=e=>e.preventDefault()
 return {
  keydown(e){
   if(board.dataset.state!=='run'||!buttons.has(e.code))return
   e.preventDefault()
   if(!e.repeat)press(e.code,e.code)
  },
  keyup(e){release(e.code)},
  clear(){
   for(const source of sources.keys())release(source)
   jumps.clear()
  },
  step(session,dt){
   const axes=duoPlayers.map(({keys:[left,right]})=>pressed.has(right)-pressed.has(left))
   // Send one edge per press, even for a tap between ticks. A long hold
   // must not leave a jump latched in the engine across a pause.
   const jumping=duoPlayers.map(({keys})=>jumps.has(keys[2]))
   jumps.clear()
   return session.stepDuo(dt,axes,jumping)
  }
 }
}
