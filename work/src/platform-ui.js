// The ready-to-play editions use the same parser as creators. A template edit
// starts a fresh project, while a remix retains the edition and its attribution.
const platformDesign={display:'inline',skin:'pixel',loader:'off'}
const arcade=Object.entries(adventures).map(([mode,{title,prompt,intro}],i)=>{
 const {cfg,error}=decode(prompt)
 if(error||cfg.mode!==mode)throw new Error('闯关模板无效，'+title)
 return {id:mode,pid:mode,title,author:'思无界',avatar:[3,2,1][i],intro,allow:true,cfg,ui:platformDesign,v:1,line:[]}
})

// The platform renderer and controls share the same Rust snapshot on the cover,
// in play, in the editor and in exported games.
function platformDeck(c){
 const duo=c.mode==='duo'
 function controls(player){
  const letters=player===1?['A','D','W']:['←','→','↑']
  const buttons=['left','right','up'].map((dir,i)=>{
   const label=['向左','向右','跳跃'][i]
   return `<button type="button" tabindex="-1" data-control="${player}-${dir}" aria-label="玩家${player}${label}">
    ${icon(i===2?'up':'right',20)}<kbd>${letters[i]}</kbd></button>`
  }).join('')
  return `<div role="group" aria-label="玩家${player}" class="controlGroup p${player}">${duo?`<b>${player}P</b>`:''}${buttons}</div>`
 }
 return `<div class="controlDeck ${duo?'twoPlayers':'solo'}">
  ${controls(1)}
  <button class="soundToggle" type="button" aria-label="游戏音效">${icon('sound',17)}</button>
  ${duo?controls(2):''}
 </div>`
}

function platformPreview(c){
 const preview=weft.newGame(c,0)
 try{return preview.snapshot()}finally{preview.free()}
}

function platformHud(c){
 const label=$('#score'),task=$('#task')
 function update(node,value){
  if(node.textContent!==value)node.textContent=value
 }
 return function(stage){
  update(label,`第 ${stage.number}/${c.target} 关`)
  let hint='前往出口'
  if(c.mode==='duo')hint=stage.exit.open?'一起进门':`开关 ${stage.pads.filter(p=>p.active).length}/${stage.pads.length}`
  if(c.mode==='jump'&&!stage.exit.open)hint=`${items[c.item]} ${stage.tokens.filter(t=>t.taken).length}/${stage.tokens.length}`
  update(task,hint)
  task.classList.toggle('open',stage.exit.open)
 }
}

// Capture each contact independently. A short tap between animation frames
// must still reach Rust once, and releasing one finger must not cancel another.
function platformControls(c,canPlay,focus,onInput){
 const buttons=$$('[data-control]')
 const down=new Map(),edges=new Set()
 const keyboard={
  KeyA:'1-left',KeyD:'1-right',KeyW:'1-up',
  ArrowLeft:'2-left',ArrowRight:'2-right',ArrowUp:'2-up'
 }
 const mapped=code=>c.mode==='duo'?keyboard[code]:keyboard[code]?.replace('2-','1-')
 function highlight(){
  const active=new Set(down.values())
  for(const b of buttons)b.classList.toggle('pressed',active.has(b.dataset.control))
 }
 function press(source,control){
  if(!canPlay()||!control||down.has(source))return
  down.set(source,control)
  edges.add(control)
  highlight()
 }
 function release(source){
  if(down.delete(source))highlight()
 }
 for(const b of buttons){
  b.onpointerdown=e=>{
   if(!canPlay()||e.button!==0)return
   e.preventDefault()
   focus()
   b.setPointerCapture(e.pointerId)
   press(e.pointerId,b.dataset.control)
  }
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>release(e.pointerId)
  b.oncontextmenu=e=>e.preventDefault()
 }
 return {
  keydown(e){
   const control=mapped(e.code)
   if(!control||!canPlay())return
   e.preventDefault()
   if(!e.repeat)press(e.code,control)
  },
  keyup(e){release(e.code)},
  step(session,dt){
   const keys=new Set([...down.values(),...edges])
   const dx=p=>keys.has(p+'-right')-keys.has(p+'-left')
   if(dt>0)edges.clear()
   const frame=session.platformStep(dt,dx(1),keys.has('1-up'),dx(2),keys.has('2-up'))
   if(dt>0&&keys.size)onInput?.()
   return frame
  },
  clear(){
   for(const b of buttons)for(const id of down.keys()){
    if(typeof id==='number'&&b.hasPointerCapture(id))b.releasePointerCapture(id)
   }
   down.clear()
   edges.clear()
   highlight()
  }
 }
}

// The quick toggle and the settings dialog use one audio context and preference.
function platformSound(sound,focus){
 const toggle=$('.soundToggle')
 function reflect(){
  const on=!playerSettings.muted&&playerSettings.volume>0
  toggle.setAttribute('aria-pressed',String(on))
  toggle.title=on?'关闭音效':'开启音效'
 }
 reflect()
 toggle.onclick=()=>{
  playerSettings.muted=toggle.getAttribute('aria-pressed')==='true'
  if(!playerSettings.volume)playerSettings.volume=playerDefaults.volume
  reflect()
  sound.unlock()
  sound.volume()
  if(!persistPlayerSettings())toast('本机存储不可用，设置仅在本次打开期间生效。')
  focus()
 }
 return reflect
}
