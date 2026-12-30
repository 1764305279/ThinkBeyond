const el=id=>document.getElementById(id)
const panel=el('panel'), stage=el('stage')
const touch=matchMedia('(pointer:coarse)').matches
const storageKey='thinkbeyond.legday.v1'
let prefs={}
try { prefs=JSON.parse(localStorage.getItem(storageKey))||{} } catch {}
let selected=[0,1,2].includes(prefs.bird)?prefs.bird:0
let best=Number.isSafeInteger(prefs.best)&&prefs.best>0?prefs.best:0
let soundOn=prefs.sound!==false, audio
function save() {
  try { localStorage.setItem(storageKey,JSON.stringify({bird:selected,best,sound:soundOn})) } catch {}
}
function syncSound() {
  el('sound').setAttribute('aria-label',soundOn?'关闭音效':'打开音效')
  el('sound').querySelector('use').setAttribute('href',soundOn?'#speaker':'#quiet')
}
function sound(start,finish,duration,wave='sine',volume=.075) {
  if(!soundOn)return
  try {
    if(!audio)audio=new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
    const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime
    osc.type=wave
    osc.frequency.setValueAtTime(start,now)
    osc.frequency.exponentialRampToValueAtTime(finish,now+duration)
    gain.gain.setValueAtTime(.001,now)
    gain.gain.linearRampToValueAtTime(volume,now+.009)
    gain.gain.exponentialRampToValueAtTime(.001,now+duration)
    osc.connect(gain).connect(audio.destination)
    osc.start(now)
    osc.stop(now+duration)
  } catch { /* Audio may be disabled in a local browser. */ }
}

let layout={}, mode='menu', run, state, stamp, clock=0, elapsed=0
let lastPoster=-Infinity
let pendingJump=false, pendingDuck=false
const slides=new Set(), jumps=new Set()
function position(id,x,y) {
  const style=el(id).style
  style.left=x+'px'
  style.top=y+'px'
}

function resize() {
  const {innerWidth:sw,innerHeight:sh}=window
  const tall=sw/sh<1.09, home=mode==='menu'||mode==='how'
  const scale=home?(tall?min(sw/700,sh/1240):min(sw/1280,sh/720)):
    (tall?sw/724:min(sw/960,sh/540))
  const w=sw/scale,h=sh/scale,dpr=min(2,devicePixelRatio||1)
  const edge=max(0,(w-1610)*.5)
  layout={w,h,scale,tall,edge,ground:tall?min(h-163,h*.666):h-119,hero:tall?117:min(220,w*.19)}
  canvas.width=Math.round(sw*dpr)
  canvas.height=Math.round(sh*dpr)
  c.setTransform(dpr*scale,0,0,dpr*scale,0,0)
  c.lineCap=c.lineJoin='round'
  stage.classList.toggle('tall',tall)
  stage.style.width=w+'px'
  stage.style.height=h+'px'
  stage.style.transform='scale('+scale+')'
  position('record',edge+28,23)
  el('options').style.right=edge+28+'px'
  el('options').style.top='21px'
  el('keys').hidden=touch||tall
  position('go',w/2+(tall?0:-310),h/2+(tall?452:149))
  position('cast',w/2+(tall?0:274),h/2+(tall?297:205))
  position('pause',w-79,17)
  el('jump').style.bottom=el('slide').style.bottom=(tall?max(49,h*.115):20)+'px'
  if(home)poster(clock)
  else if(state)race(state,elapsed)
}
function change(step) {
  selected=(selected+step+birds.length)%birds.length
  const b=birds[selected]
  el('name').textContent=b.name
  el('perk').textContent=b.perk
  el('best').textContent=best+' m'
  if(step) {save(); sound(325,525,.11); poster(clock)}
}
function clearButtons() {
  slides.clear()
  jumps.clear()
  pendingJump=pendingDuck=false
  for(const id of ['jump','slide'])el(id).classList.remove('held')
}
function modal(id,title,button) {
  clearButtons()
  mode=id
  for(const key of ['result','break','how'])el(key).hidden=id!==key
  el('retry').hidden=id!=='break'
  el('home').hidden=id==='how'
  el('caption').textContent=title
  el('accept').textContent=button
  panel.showModal()
  el('accept').focus()
}
function closePanel() {
  panel.close()
  document.activeElement?.blur()
}
function home() {
  closePanel()
  clearButtons()
  run?.free()
  run=null
  state=null
  mode='menu'
  el('menu').hidden=false
  el('controls').hidden=true
  change(0)
  resize()
}
function start() {
  closePanel()
  run?.free()
  run=weft.newRun(selected,Math.floor(Math.random()*4294967296))
  state=run.snapshot()
  resetArt()
  clearButtons()
  mode='play'
  stamp=undefined
  elapsed=0
  el('menu').hidden=true
  el('controls').hidden=false
  resize()
  sound(170,680,.28,'triangle',.15)
}
function pause() {
  if(mode!=='play')return
  el('break').textContent=metres(state)+' 米 · 吃了 '+state.eggs+' 个蛋'
  modal('break','鸡哥歇会儿','继续跑')
}
function resume() {
  if(mode!=='break')return
  closePanel()
  stamp=undefined
  mode='play'
}
function finish() {
  const d=metres(state), record=d>best
  best=max(best,d)
  save()
  const jokes={grill:'炭火已就位，鸡哥也到位了。',stack:'翻过了人生，没翻过蒸笼。',gap:'鸡哥掉线了，物理意义上的。',sign:'招牌很硬，嘴也一样。'}
  el('joke').textContent=jokes[state.lastHit]
  el('personal').textContent=record?'刷新纪录！':'最远 '+best+' 米'
  el('metres').textContent=d+' m'
  el('points').textContent=state.score
  el('eggs').textContent=state.eggs
  el('cleared').textContent=state.cleared
  modal('result',record?'这腿有点东西！':'差点就熟了！','再跑一局')
  sound(280,55,.45,'triangle',.18)
  run.free()
  run=null
}
function accept() {
  if(mode==='break')resume()
  else if(mode==='how')home()
  else if(mode==='result')start()
}
el('prev').onclick=()=>change(-1)
el('next').onclick=()=>change(1)
el('start').onclick=start
el('help').onclick=()=>modal('how','鸡哥逃生指南','懂了！')
el('sound').onclick=()=>{soundOn=!soundOn; syncSound(); save(); sound(320,740,.12)}
el('screen').hidden=!document.fullscreenEnabled
el('screen').onclick=async()=>{
  try {
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {el('screen').hidden=true}
}
document.addEventListener('fullscreenchange',()=>{
  el('screen').setAttribute('aria-label',document.fullscreenElement?'退出全屏':'全屏')
  resize()
})
el('pause').onclick=pause
el('home').onclick=home
el('accept').onclick=accept
el('retry').onclick=start
panel.oncancel=e=>{e.preventDefault(); if(mode==='result')home();else accept()}

function press(jump,key) {
  if(mode!=='play')return
  if(jump) {jumps.add(key); pendingJump=true}
  else {slides.add(key); pendingDuck=true}
  el(jump?'jump':'slide').classList.add('held')
}
function release(key) {
  slides.delete(key)
  jumps.delete(key)
  el('jump').classList.toggle('held',jumps.size>0)
  el('slide').classList.toggle('held',slides.size>0)
}
for(const button of [canvas,el('jump'),el('slide')]) {
  button.onpointerdown=e=>{
    if(mode!=='play'||e.button!==0)return
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    press(button!==el('slide'),e.pointerId)
  }
  button.onlostpointercapture=button.onpointercancel=button.onpointerup=e=>release(e.pointerId)
  button.oncontextmenu=e=>e.preventDefault()
}
const jumpKeys=['Space','ArrowUp','KeyW'], slideKeys=['ArrowDown','KeyS']
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  const code=e.code
  if(e.repeat) {
    if(jumpKeys.includes(code)||slideKeys.includes(code))e.preventDefault()
    return
  }
  if(mode==='menu') {
    if(['ArrowLeft','ArrowRight'].includes(code))change(code==='ArrowLeft'?-1:1)
    else if(['Space','Enter'].includes(code)&&(e.target.tagName!=='BUTTON'||['prev','next'].includes(e.target.id)))start()
    else return
  } else if(mode==='play') {
    if(code==='Escape'||code==='KeyP')pause()
    else if(jumpKeys.includes(code)||slideKeys.includes(code))press(jumpKeys.includes(code),code)
    else return
  } else if(mode==='break'&&code==='KeyP')resume()
  else return
  e.preventDefault()
})
window.addEventListener('keyup',e=>release(e.code))
window.addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
window.addEventListener('resize',resize)
window.addEventListener('pagehide',pause)
function frame(now) {
  const dt=stamp==null?0:clamp((now-stamp)/1000,0,.08)
  stamp=now
  clock+=dt
  if(mode==='menu'&&now-lastPoster>=1000/32) {poster(clock); lastPoster=now}
  else if(mode==='play'&&dt>0) {
    elapsed+=dt
    const before=state
    state=run.step(dt,{jump:pendingJump,slide:slides.size>0,duck:pendingDuck})
    pendingJump=pendingDuck=false
    effects(before,state,dt)
    race(state,elapsed)
    if(!state.health)finish()
  }
  requestAnimationFrame(frame)
}
change(0)
syncSound()
resize()
requestAnimationFrame(frame)
