const canvas=document.querySelector('canvas')
const controls=document.querySelector('#controls'), live=document.querySelector('#live')
const recordKey='thinkbeyond.sausage.stars.v1', soundKey='thinkbeyond.sausage.mute.v1'
let best=[0,0,0], muted=false, sound
try {
  const saved=JSON.parse(localStorage.getItem(recordKey))
  if(Array.isArray(saved)&&saved.length===3&&saved.every(n=>Number.isInteger(n)&&n>=0&&n<=3)) best=saved
  muted=localStorage.getItem(soundKey)==='1'
} catch {}
function beep(hz=520,end=760,duration=.082,volume=.045,type='sine') {
  if(muted||!sound||sound.state!=='running') return
  const o=sound.createOscillator(), amp=sound.createGain(), t=sound.currentTime
  o.type=type; o.frequency.setValueAtTime(hz,t)
  o.frequency.exponentialRampToValueAtTime(end,t+duration)
  amp.gain.setValueAtTime(volume,t)
  amp.gain.exponentialRampToValueAtTime(.0001,t+duration)
  o.connect(amp).connect(sound.destination)
  o.start(t); o.stop(t+duration)
}
let game,state,land,pick,site,hover,toast,expiry,wince,recoil,fx
let clock=0, last=0, speed=1, panel, destination=0, stack=[], changed=false
let W,H,portrait
const buttons=new Map(),visible=new Set()
function hit(id,name,x,y,w,h) {
  if(panel&&!drawingModal) return
  let item=buttons.get(id)
  if(!item){
    const el=document.createElement('button')
    el.id=id
    el.onpointerenter=e=>{if(e.pointerType==='mouse') hover=id}
    el.onpointerleave=()=>{if(hover===id) hover=null}
    el.onclick=()=>act(id)
    controls.append(el); item={el}
    buttons.set(id,item)
  }
  const key=[x,y,w,h,W,H,name].join()
  if(item.key!==key) {
    item.key=key
    item.el.setAttribute('aria-label',name)
    Object.assign(item.el.style,{
      left:(x-w/2)*100/W+'%',top:(y-h/2)*100/H+'%',
      width:w*100/W+'%',height:h*100/H+'%',
      zIndex:['upgrade','sell','clear'].includes(id)?4:id.startsWith('enemy')?1:2
    })
  }
  visible.add(id)
}
let drawingModal=false
function paintFrame() {
  visible.clear()
  drawBattle()
  selection()
  if(panel){
    drawingModal=true
    dialog()
    drawingModal=false
  }
  for(const [id,b] of buttons) {
    if(!visible.has(id)){ b.el.remove(); buttons.delete(id); if(hover===id) hover=null }
  }
}
function size() {
  portrait=innerHeight>innerWidth*1.15
  W=portrait?680:1280; H=portrait?1490:720
  const scale=Math.min(innerWidth/W,innerHeight/H)
  const res=Math.max(1,Math.min(2.25,devicePixelRatio*scale))
  canvas.width=Math.round(W*res); canvas.height=Math.round(H*res)
  c=canvas.getContext('2d')
  c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
  c.lineJoin=c.lineCap='round'
  land=terrain()
  paintFrame()
}
function clearSelection(){
  site=null; pick=null; toast=''
}
function begin(map) {
  game?.free()
  game=weft.newDefense(map,42)
  state=game.snapshot()
  clearSelection()
  panel=null; stack=[]; fx=[]; recoil=[]; wince=-1
  speed=1; changed=false
  last=0; clock=0
  size()
}
function notifyPlayer(s) {
  toast=s; expiry=clock+(s.length>15?3.2:1.8); live.textContent=s
}
function puff(pos,text,color='#ffeb55') {
  fx.push({pos,text,color,start:clock,ttl:text?.8:.43})
}
function rating() { return state.phase!=='won'?0:state.lives===6?3:state.lives>=3?2:1 }
function applyState(next) {
  const old=state
  state=next
  for(const s of next.shots) {
    recoil[s.slot]=clock+.17
    fx.push({...s,pos:state.nests[s.slot].pos,start:clock,ttl:s.kind===2?.34:.21})
    beep([630,1040,160,480][s.kind],[310,530,42,1270][s.kind],.095,.027,'triangle')
  }
  for(const e of old.enemies) if(!next.enemies.some(v=>v.id===e.id)) puff(e.pos)
  if(next.enemies.some(e=>e.kind===3)&&!old.enemies.some(e=>e.kind===3)) {
    notifyPlayer('炫饭王出锅！漏掉它就输了，点它集火')
    beep(190,68,.45,.095,'triangle')
  }
  if(next.kills!==old.kills) {
    beep(850,1320,.075,.023)
    const lastKill=old.enemies.find(e=>!next.enemies.some(v=>v.id===e.id))
    if(lastKill) puff(lastKill.pos,'+'+(next.gold-old.gold-(old.wave!==next.wave?35:0)))
  }
  if(next.lives<old.lives) {
    wince=clock+.8
    beep(220,54,.28,.12,'triangle')
    puff(next.path.at(-1),'−'+(old.lives-next.lives),'#ff5641')
  }
  if(next.phase==='won'||next.phase==='lost'){
    panel=next.phase
    clearSelection()
    const m=next.map
    best[m]=Math.max(best[m],rating())
    try{localStorage.setItem(recordKey,JSON.stringify(best))}catch{}
    beep(440,rating()?1350:65,.62,.18,'triangle')
    live.textContent=rating()?'过关，获得 '+rating()+' 星':'本局失败'
    game.free(); game=null
  } else if(next.wave!==old.wave) {
    clearSelection()
    notifyPlayer(next.wave===next.waves?'最后一波！提防熊猫炫饭王':'守住了！奖励 35 金币')
  }
}
function send(type,details={}) {
  applyState(game.order({type,...details}))
  changed=true
}
function show(name) {
  stack.push(panel); panel=name; clearSelection()
}
function tryBuild(slot,kind) {
  if(state.gold<state.cost[kind]) return notifyPlayer('还差 '+(state.cost[kind]-state.gold)+' 金币')
  send('build',{slot,kind})
  puff(state.nests[slot].pos)
  clearSelection()
  beep(430,1110,.14)
}
function action(id) {
  if(id==='sound') {
    muted=!muted
    try { localStorage.setItem(soundKey,muted?'1':'0') }catch{}
    beep()
    return
  }
  if(id==='back'||id==='cancel'||id==='resume') {
    panel=stack.pop()||null; last=0
    return
  }
  if(id==='pause'||id==='guide'||id==='maps'||id==='restart') return show(id)
  if(id==='again') return begin(state.map)
  if(id==='next') return begin(state.map+1)
  if(id==='confirm') return begin(panel==='restart'?state.map:destination)
  if(id.startsWith('map')){
    destination=Number(id.slice(3))
    if(game && changed) return show('change')
    return begin(destination)
  }
  if(panel) return
  if(id==='clear') return clearSelection()
  if(id==='speed') {
    speed=speed%3+1
    return
  }
  if(id==='start'){
    if(state.phase==='running') return notifyPlayer('剩余 '+(state.enemies.length+state.queue.length)+' 只，点怪物集火')
    clearSelection()
    send('start')
    beep(280,820,.25)
    return
  }
  if(id==='chili'){
    if(!state.enemies.length) return notifyPlayer('等干饭怪出场再撒辣椒')
    if(state.chili>0) return notifyPlayer('辣椒还要 '+Math.ceil(state.chili)+' 秒')
    for(const e of state.enemies) puff(e.pos,'辣！','#ff793a')
    send('chili')
    beep(350,40,.38,.18,'triangle')
    return
  }
  if(id.startsWith('enemy')) {
    const target=Number(id.slice(5))
    if(state.enemies.some(e=>e.id===target)){
      send('focus',{target})
      clearSelection()
      notifyPlayer(state.focus?'全体集火！':'解除集火')
    }
    return
  }
  if(id.startsWith('buy')) {
    const kind=Number(id.slice(3))
    if(site!==null&&!state.nests[site].tower) return tryBuild(site,kind)
    const same=pick===kind
    clearSelection()
    if(!same) {
      pick=kind
      if(state.gold<state.cost[kind]) notifyPlayer('还差 '+(state.cost[kind]-state.gold)+' 金币')
    }
    return
  }
  if(id.startsWith('slot')){
    const slot=Number(id.slice(4))
    if(pick!==null&&!state.nests[slot].tower) return tryBuild(slot,pick)
    const same=site===slot
    clearSelection()
    if(!same) site=slot
    return
  }
  if(site===null) return
  const {tower,pos}=state.nests[site]
  if(id==='upgrade'&&tower){
    if(!tower.price) return notifyPlayer('已经满星啦')
    if(tower.price>state.gold) return notifyPlayer('还差 '+(tower.price-state.gold)+' 金币')
    send('upgrade',{slot:site})
    puff(pos,'升星！')
    beep(420,1280,.18)
    clearSelection()
  }
  if(id==='sell'&&tower){
    send('sell',{slot:site})
    puff(pos,'+'+tower.refund)
    clearSelection()
  }
}
function act(id) {
  try {
    if(!sound&&window.AudioContext) sound=new AudioContext()
    if(sound?.state==='suspended') sound.resume().catch(()=>{})
  } catch {}
  if(id!=='sound') beep(540,690,.05,.024)
  action(id)
  paintFrame()
}
function frame(now) {
  const dt=last?Math.max(0,Math.min(.06,(now-last)/1000)):0
  last=now
  if(!panel) {
    clock+=dt
    if(clock>expiry) toast=''
    if(state.phase==='running'&&dt>0){
      for(let i=0;i<speed&&state.phase==='running';i++) applyState(game.step(dt))
    }
  }
  paintFrame()
  requestAnimationFrame(frame)
}
canvas.onclick=()=>{if(!panel) act('clear')}
window.addEventListener('resize',size)
function suspend(){
  if(!panel&&state.phase==='running'){ show('pause'); paintFrame() }
}
window.addEventListener('blur',suspend)
document.addEventListener('visibilitychange',()=>{if(document.hidden) suspend()})
window.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey) return
  const esc=e.code==='Escape', space=e.code==='Space'
  if(space) e.preventDefault()
  if(panel) {
    if((esc||space)&&stack.length) act('back')
  } else if(esc&&(pick!==null||site!==null)) act('clear')
  else if(space||esc) act('pause')
  else if(/^Digit[1-4]$/.test(e.code)) act('buy'+(Number(e.code.at(-1))-1))
  else if(e.code==='KeyF') act('chili')
  else if(e.code==='KeyS') act('speed')
})
begin(0)
requestAnimationFrame(frame)
