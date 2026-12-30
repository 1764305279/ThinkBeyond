// The platform renderer and controls share the same Rust snapshot on the cover,
// in play, in the editor and in exported games.
function platformBoard(c,studio){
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
 return `<div class="platformShell ${duo?'twoPlayers':'solo'}">
 <div id="board" class="board platformBoard" style="background-image:url(${art[c.theme]})">
  <canvas width="960" height="540" id="surface" aria-label="${esc(desc(c))}。${guide(c)}" tabindex="0"></canvas>
  <div class="hud">
   <div class="leftHud"><span class="score"><b id="score"></b></span>
   <span class="health" title="${duo?'共享生命':'生命'}">${icon('heart',17)}<b id="life">${c.lives}</b></span></div>
   <div class="time">${icon('clock',16)}<b id="time">${c.time}s</b></div>
   <div class="rightHud"><span id="task" role="status"></span>
    <button class="pause" data-a="pause" title="暂停或继续" aria-label="暂停或继续">${icon('pause',18)}</button>
   </div>
  </div>
  <div class="curtain" id="curtain"><div class="result"></div><button data-a="run" class="btn big white">${icon('play',19)}${studio?'开始试玩':'开始游戏'}</button></div>
 </div>
 <div class="controlDeck">
  ${controls(1)}${duo?controls(2):''}
  <button class="soundToggle" type="button" aria-label="游戏音效" title="游戏音效" aria-pressed="true">${icon('sound',17)}${icon('muted',17)}</button>
  ${btn('full',icon('shrink',17),'exitFull','','退出全屏')}
 </div></div>`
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
function platformControls(c,canPlay,focus){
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
   return session.platformStep(dt,dx(1),keys.has('1-up'),dx(2),keys.has('2-up'))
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

// A few short synthesized effects, unlocked only by a user gesture.
let platformMuted=false
function platformSound(focus){
 let audio
 const toggle=$('.soundToggle')
 function reflect(){
  toggle.setAttribute('aria-pressed',String(!platformMuted))
  toggle.title=platformMuted?'开启音效':'关闭音效'
 }
 function unlock(){
  if(platformMuted)return
  try{
   audio??=new AudioContext()
   if(audio.state==='suspended')audio.resume().catch(()=>{})
  }catch{/* The HTML remains playable without audio. */}
 }
 function fx(from,to,length,shape='sine'){
  if(platformMuted||audio?.state!=='running')return
  const t=audio.currentTime,o=audio.createOscillator(),gain=audio.createGain()
  o.type=shape
  o.frequency.setValueAtTime(from,t)
  o.frequency.exponentialRampToValueAtTime(to,t+length)
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(.075,t+.006)
  gain.gain.exponentialRampToValueAtTime(.0001,t+length)
  o.connect(gain).connect(audio.destination)
  o.start(t)
  o.stop(t+length)
 }
 reflect()
 toggle.onclick=()=>{
  platformMuted=!platformMuted
  reflect()
  if(platformMuted)audio?.suspend().catch(()=>{})
  else unlock()
  focus()
 }
 return {
  unlock,
  play(old,next){
   if(next.outcome==='won')fx(430,1700,.38)
   else if(next.events.some(h=>h.bad)||next.outcome==='lost')fx(210,42,.25,'triangle')
   else if(next.stage.number!==old.stage.number)fx(540,1300,.25)
   else if(next.events.length)fx(760,1350,.15)
   else if(next.stage.actors.some((a,i)=>a.vy<0&&old.stage.actors[i].vy>=0))fx(280,660,.13,'triangle')
  },
  destroy(){audio?.close().catch(()=>{})}
 }
}
