// The offline shell supplies discrete actions. All game rules live in Rust.
const $=id=>document.getElementById(id)
const storageKey='thinkbeyond.cow-run.v1'
let record=0, look=0, audible=true
try {
  const data=JSON.parse(localStorage.getItem(storageKey))
  if(data && Number.isSafeInteger(data.meters) && data.meters>0) record=data.meters
  if(data && Number.isInteger(data.look) && looks[data.look]) look=data.look
  audible=data?.sound!==false
} catch {}
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify({meters:record,look,sound:audible})) } catch {}
}

let mode='menu', game=null, state=null, pending={}, frameTime=0
let notice='', until=0, zone=0, previousBest=record, audio=null
const touches=new Map()
let render
try { render=createView($('world')) } catch (error) {
  $('fallback').hidden=false
  throw error
}

function enableAudio() {
  if(!audible) return
  try {
    if(!audio && window.AudioContext) audio=new AudioContext()
    if(audio?.state==='suspended') audio.resume().catch(()=>{})
  } catch {}
}
// Short effects only. Start or resume audio on a user gesture.
function effect(from,to,time,type='sine',level=.058) {
  if (!audible || !audio || audio.state!=='running') return
  const v=audio.createOscillator(), gain=audio.createGain(), t=audio.currentTime
  v.type=type
  v.frequency.setValueAtTime(from,t)
  v.frequency.exponentialRampToValueAtTime(to,t+time)
  gain.gain.setValueAtTime(.001,t)
  gain.gain.linearRampToValueAtTime(level,t+.008)
  gain.gain.exponentialRampToValueAtTime(.001,t+time)
  v.connect(gain).connect(audio.destination)
  v.start()
  v.stop(t+time+.01)
}
function updateMenu() {
  $('best').textContent=record.toLocaleString('zh-CN')
  $('skin').textContent=looks[look].name
  $('audio').querySelector('use').setAttribute('href',audible?'#vol':'#mute')
  $('audio').setAttribute('aria-label',audible ? '关闭音效' : '打开音效')
  $('full').hidden=!document.fullscreenEnabled
}
function select(delta) {
  look=(look+delta+looks.length)%looks.length
  updateMenu()
  save()
  effect(325,579,.1)
}
function change(modeName) {
  mode=modeName
  document.body.dataset.mode=mode
  document.body.classList.toggle('fast',mode==='run' && state.flight>0)
  touches.clear()
  pending={}
  frameTime=0
  const modal=['help','pause','over'].includes(mode)
  $('overlay').hidden=!modal
  $('menu').inert=mode!=='menu'
  $('play').inert=mode!=='run'
  document.activeElement?.blur()
  if(!modal) return
  $('guide').hidden=mode!=='help'
  $('summary').hidden=mode!=='over'
  $('paused').hidden=mode!=='pause'
  $('options').hidden=mode==='help'
  $('retry').hidden=mode!=='pause'
  $('headline').textContent=mode==='help'?'逃班指南':mode==='pause'?'摸鱼暂停中':Math.floor(state.distance)>previousBest?'刷新纪录！':'被抓回去加班了！'
  $('go').textContent=mode==='help'?'知道啦':mode==='pause'?'继续开溜':'再跑一局'
}
function home() {
  game?.free()
  game=state=null
  change('menu')
  updateMenu()
}
function start() {
  enableAudio()
  game?.free()
  game=weft.newCowRun(Math.floor(Math.random()*4294967296))
  state=game.snapshot()
  previousBest=record
  zone=until=0
  change('run')
  updateHud()
  effect(245,720,.19,'triangle',.1)
}
function pause() {
  if(mode!=='run') return
  change('pause')
  save()
}
function proceed() {
  enableAudio()
  if(mode==='help') home()
  else if(mode==='pause') change('run')
  else start()
}
function finish() {
  $('distance').textContent=Math.floor(state.distance)
  $('total').textContent=state.score.toLocaleString('zh-CN')
  $('cash').textContent=state.coins
  $('far').textContent=record
  $('quip').textContent=state.distance<130 ? '工牌还没摘，先学会跳红栏、钻蓝门！' :
    state.distance<400 ? '人跑出去了，工位还在追你。' : '跑得够快，周五也能追上周一！'
  save()
  game.free()
  game=null
  change('over')
}
function say(text,ticks=93) {
  notice=text
  until=state.ticks+ticks
}
function updateHud() {
  const {hearts,coins,chain,flight,fuel,distance,magnet,shield,ticks}=state
  $('meters').textContent=Math.floor(distance)
  $('coins').textContent=coins
  $('combo').textContent=chain>=5?'连吃 × '+chain:''
  $('power').firstElementChild.style.width=(flight?flight/420:fuel/30)*100+'%'
  $('bonus').textContent=[shield?'护盾':'',magnet?'磁铁 '+Math.ceil(magnet/120)+'s':'',
    flight?'火箭冲刺 '+Math.ceil(flight/120)+'s':''].filter(Boolean).join('  ')
  for(let i=0;i<3;i++) $('life').children[i].classList.toggle('spent',i>=hearts)
  document.body.classList.toggle('fast',flight>0)
  const next=state.rows.find(row=>!row.broken && row.s>distance)
  let hint=''
  if(next && !flight && next.s-distance<(next.s<200?22:15)) {
    const kind=next.lanes[state.lane+1]
    const eta=(next.s-distance)/state.speed
    if(kind==='fence' && !state.jumps) hint=eta>.68?'准备跳栏':'↑  现在跳！'
    if(kind==='gate' && !state.slide) hint=eta>.82?'准备滑铲':'↓  滑铲！'
    if(kind==='gap' && !state.jumps) hint=eta>.68?'前方断桥':'↑  现在跳！'
    if(kind==='van' && state.jumps<2) hint=next.lanes.includes('clear')?'换道或二段跳':'↑ ↑  二段跳'
  }
  $('prompt').textContent=hint || (ticks<until ? notice : '')
}
function feedback(old) {
  if (state.distance>=record+1) record=Math.floor(state.distance)
  if (state.coins>old.coins) effect(920+state.chain%4*95,1710,.082,'sine',.038)
  if (state.passed>old.passed && state.flight) effect(123,32,.19,'triangle',.105)
  if (state.hearts<old.hearts) {
    effect(192,42,.3,'sawtooth',.071)
    $('damage').classList.remove('flash')
    void $('damage').offsetWidth
    $('damage').classList.add('flash')
    say('班味 +1',76)
  } else if (state.flight>old.flight) {
    say('带薪起飞！',144)
    effect(95,1164,.75,'triangle',.17)
  } else if(state.shield!==old.shield) {
    say(state.shield?'护盾到手！':'护盾挡住了！')
    effect(410,843,.22)
  } else if(state.magnet>old.magnet) {
    say('吸金体质！')
    effect(316,1200,.28)
  } else if (Math.floor(state.distance/400)!==zone) {
    zone=Math.floor(state.distance/400)
    say(['早八大道','咸鱼日落湾','霓虹不夜城'][zone%3],129)
  }
}
function act(name) {
  if(mode!=='run') return
  if(name==='left'||name==='right') {
    pending.side=clamp((pending.side||0)+(name==='left'?-1:1),-2,2)
    effect(280,99,.078,'triangle')
  } else {
    pending.jump=name==='jump'
    pending.slide=name==='slide'
    if(!state.flight) {
      if(pending.jump && state.jumps<2) effect(state.jumps?480:270,state.jumps?1120:695,.155,'triangle',.095)
      if(pending.slide) effect(340,84,.169,'triangle')
    }
  }
  const el=document.querySelector('[data-action="'+name+'"]')
  el.classList.add('hit')
  clearTimeout(el.press)
  el.press=setTimeout(()=>el.classList.remove('hit'),110)
}

$('start').onclick=start
$('prev').onclick=()=>select(-1)
$('nextLook').onclick=()=>select(1)
$('stop').onclick=pause
$('help').onclick=()=>change('help')
$('home').onclick=home
$('go').onclick=proceed
$('retry').onclick=start
$('audio').onclick=()=>{
  audible=!audible
  updateMenu()
  save()
  enableAudio()
  effect(550,809,.112)
}
$('full').onclick=async()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { $('full').hidden=true }
}
const keyActions={ArrowUp:'jump',KeyW:'jump',Space:'jump',ArrowDown:'slide',KeyS:'slide',
  ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey) return
  if((e.code==='Space'||e.code==='Enter') && e.target.matches?.('button:focus-visible')) return
  const name=keyActions[e.code]
  if(!name && !['Escape','KeyP','Enter'].includes(e.code)) return
  e.preventDefault()
  if(e.repeat) return
  if(e.code==='Escape'||e.code==='KeyP') {
    if(mode==='run') pause()
    else if(mode==='pause'||mode==='help') proceed()
  } else if(mode==='run') {
    if(name) act(name)
  } else if(mode==='menu' && ['left','right'].includes(name)) {
    select(name==='left'?-1:1)
  } else if(e.code==='Space'||e.code==='Enter') proceed()
})
for(const b of document.querySelectorAll('[data-action]')) {
  b.onpointerdown=e=>{
    e.preventDefault()
    if(!e.button) act(b.dataset.action)
  }
  b.onclick=e=>{ if(e.detail===0) act(b.dataset.action) }
}
window.addEventListener('pointerdown',e=>{
  enableAudio()
  if(e.target.closest('button') || e.button || mode!=='run') return
  touches.set(e.pointerId,[e.clientX,e.clientY])
})
function gesture(e,up) {
  const p=touches.get(e.pointerId)
  if(!p) return
  const dx=e.clientX-p[0],dy=e.clientY-p[1]
  if(max(abs(dx),abs(dy))>=clamp(innerWidth*.043,18,38)) {
    act(abs(dx)>abs(dy)?(dx<0?'left':'right'):(dy<0?'jump':'slide'))
  } else if(up) act('jump')
  else return
  touches.delete(e.pointerId)
}
window.addEventListener('pointermove',e=>gesture(e,false))
window.addEventListener('pointerup',e=>gesture(e,true))
window.addEventListener('pointercancel',e=>touches.delete(e.pointerId))
window.addEventListener('contextmenu',e=>e.preventDefault())
window.addEventListener('blur',pause)
window.addEventListener('pagehide',()=>{pause();save()})
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause()})
$('world').addEventListener('webglcontextlost',pause)

function frame(now) {
  const dt=frameTime ? clamp((now-frameTime)/1000,0,.1) : 1/60
  frameTime=now
  if(mode==='run' && dt>0) {
    const old=state
    state=game.step(dt,pending)
    pending={}
    feedback(old)
    updateHud()
    render(now,state,false,look)
    if(!state.hearts) finish()
  } else if(mode==='menu') render(now,null,true,look)
  requestAnimationFrame(frame)
}
updateMenu()
render(0,null,true,look)
requestAnimationFrame(frame)
