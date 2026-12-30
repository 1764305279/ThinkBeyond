// DOM, device input and sound only. The WASM session owns the race.
const $=id=>document.getElementById(id)
const sectors=['01 椰子湾','02 浪花街','03 破防滩']
const panel=$('panel')
const saveKey='ThinkBeyond.turtle.v1'
let skin=0, best=0, audible=true, audio, race, state, last=0, dialogType=''
try {
  const saved=JSON.parse(localStorage.getItem(saveKey))
  if(saved) {
    if(Number.isInteger(saved.skin)&&turtles[saved.skin])skin=saved.skin
    if(Number.isSafeInteger(saved.best)&&saved.best>0)best=saved.best
    audible=saved.audible!==false
  }
} catch {}
function save(){
  try {localStorage.setItem(saveKey,JSON.stringify({skin,best,audible}))} catch {}
}
function wake(){
  if(!audible)return
  try {
    audio??=new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  } catch {}
}
function blip(f,end,time,type='sine',gain=0.085){
  if(!audio||!audible)return
  const now=audio.currentTime,o=audio.createOscillator(),v=audio.createGain()
  o.type=type
  o.frequency.setValueAtTime(f,now)
  o.frequency.exponentialRampToValueAtTime(end,now+time)
  v.gain.setValueAtTime(gain,now)
  v.gain.exponentialRampToValueAtTime(0.0001,now+time)
  o.connect(v).connect(audio.destination)
  o.start()
  o.stop(now+time)
}
function sound(old,s) {
  if(!old || old.phase!=='run')return
  if(s.hearts<old.hearts)blip(203,41,0.38,'sawtooth')
  else if(s.smashed>old.smashed)blip(119,33,0.27,'square')
  else if(s.turbo>old.turbo)blip(210,1660,0.59,'triangle',0.21)
  else if(s.dash>old.dash)blip(490,56,0.34,'triangle',0.16)
  else if(s.jumps>old.jumps)blip(244*s.jumps,812*s.jumps,0.21,'triangle',0.13)
  else if(s.stars>old.stars)blip(920,1590,0.18)
  if(s.phase==='splash')blip(180,940,0.62,'triangle')
}
function toggleIcon(id,icon,title) {
  $(id).querySelector('use').setAttribute('href','#'+icon)
  $(id).setAttribute('aria-label',title)
  $(id).title=title
}
function selectSkin(dir){
  skin=(skin+dir+turtles.length)%turtles.length
  $('nickname').textContent=turtles[skin].name
  Array.from($('dots').children).forEach((dot,i)=>dot.classList.toggle('active',i===skin))
  if(dir){save();blip(400,720,0.17)}
  draw(state,skin)
}
function openPanel(type) {
  dialogType=type
  const lost=type==='lost', won=type==='won', help=type==='help'
  $('heading').textContent=help?'冲海指南':lost?'龟壳裂开了！':won?'成功下海！':'中场歇脚'
  $('guide').hidden=!help
  $('result').hidden=help
  $('extra').hidden=help
  $('restart').hidden=won || (lost && state.section===0)
  $('dismiss').hidden=won || lost
  $('continue').textContent=help?'知道了':lost&&state.section?'从本段继续':lost||won?'再跑一趟':'继续狂奔'
  if(!help){
    $('quip').textContent=won?'这哪是龟速，这是推背感！':lost?'离大海还差 '+state.meters+' 米，腿先下班了。':sectors[state.section]+' · 距大海 '+state.meters+' 米'
    $('total').textContent=state.score+' 分'
    $('summary').textContent='海星 '+state.stars+' 颗　撞飞 '+state.smashed+' 个　最佳 '+best
  }
  if(!panel.open)panel.showModal()
  $('continue').focus({preventScroll:true})
  panel.scrollTop=0
}
function updateHUD(s) {
  const value=(id,text)=>{
    if($(id).textContent!==String(text))$(id).textContent=text
  }
  value('score',s.score)
  value('sector',sectors[s.section])
  value('remain','距大海 '+s.meters+' 米')
  value('count',s.turbo?'暴走！':s.charge+'/'+s.chargeMax)
  $('meter').firstElementChild.style.width=(s.turbo?100:s.charge*100/s.chargeMax)+'%'
  $('fill').style.width=s.progress*100+'%'
  Array.from($('hearts').children).forEach((heart,i)=>heart.classList.toggle('empty',i>=s.hearts))
  const cd=s.cooldown
  $('dash').disabled=!!(cd||s.turbo)
  const caption=$('dash').querySelector('span')
  const text=s.turbo?'暴走':cd?(Math.ceil(cd/6)/10).toFixed(1)+'s':'冲刺'
  if(caption.textContent!==text)caption.textContent=text
}
function render(next) {
  const old=state
  state=next
  sound(old,state)
  if(!old||old.phase!==state.phase){
    const menu=state.phase==='menu', play=state.phase==='run'
    $('menu').hidden=$('brand').hidden=!menu
    $('hud').hidden=$('pause').hidden=!play
    $('full').hidden=!document.fullscreenEnabled||!menu
    if(panel.open)panel.close()
    if(state.phase==='lost'||state.phase==='won'){
      best=Math.max(best,state.score)
      save()
    }
    $('best').textContent=best
    if(['lost','won','pause'].includes(state.phase))openPanel(state.phase)
  }
  if(state.phase==='run')updateHUD(state)
  draw(state,skin)
}
function send(action) {
  if(!race)return
  if(action==='start'||action==='pause'||action==='retry')last=0
  render(race.step(0,action))
}
function resume(){
  if(dialogType==='help')panel.close()
  else if(dialogType==='pause')send('pause')
  else if(dialogType==='won')send('start')
  else send('retry')
}
function tick(now){
  if(!race)return
  if(state.phase==='run'||state.phase==='splash'||(state.phase==='menu'&&!reduced.matches&&!panel.open)) {
    // The idle poster can paint at half rate.
    if(state.phase!=='menu'||!last||now-last>=30) {
      const elapsed=last?Math.max(0,(now-last)/1000):0
      last=now
      render(race.step(elapsed))
    }
  } else last=now
  requestAnimationFrame(tick)
}
function button(id,fn) {
  $(id).addEventListener('click',()=>{wake();fn()})
}
button('start',()=>{send('start');blip(260,740,0.22)})
button('help',()=>openPanel('help'))
button('pause',()=>send('pause'))
button('dismiss',resume)
button('continue',resume)
button('restart',()=>send('start'))
button('return',()=>send('home'))
button('left',()=>selectSkin(-1))
button('right',()=>selectSkin(1))
function audioIcon() { toggleIcon('audio',audible?'sound':'mute',audible?'关闭音效':'开启音效') }
button('audio',()=>{
  audible=!audible
  wake()
  audioIcon()
  blip(500,840,0.14)
  save()
})
button('full',async()=>{
  try {
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { $('full').hidden=true }
})
document.addEventListener('fullscreenchange',()=>toggleIcon('full',document.fullscreenElement?'shrink':'expand',document.fullscreenElement?'退出全屏':'全屏'))
panel.addEventListener('cancel',e=>{
  e.preventDefault()
  if(dialogType==='pause'||dialogType==='help')resume()
  else send('home')
})
function control(el,action) {
  el.addEventListener('pointerdown',e=>{
    if(state.phase!=='run'||e.button>0||el.disabled)return
    e.preventDefault()
    wake()
    send(action)
  })
  el.addEventListener('click',e=>{
    if(e.detail===0&&state.phase==='run')send(action)
  })
}
control(canvas,'jump')
control($('up'),'jump')
control($('dash'),'dash')
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
  const key=e.code
  if(panel.open) {
    if(key==='KeyP'&&dialogType==='pause'){e.preventDefault();resume()}
    return
  }
  if(state.phase==='menu'){
    if(key==='ArrowLeft'||key==='ArrowRight'){
      wake()
      selectSkin(key==='ArrowLeft'?-1:1)
    }else if((key==='Space'||key==='Enter')&&!e.target.closest('button')){
      e.preventDefault();wake();send('start')
    }
    return
  }
  if(state.phase!=='run')return
  const action={ArrowUp:'jump',KeyW:'jump',Space:'jump',ArrowDown:'dash',KeyS:'dash',ShiftLeft:'dash',ShiftRight:'dash',Escape:'pause',KeyP:'pause'}[key]
  if(action){e.preventDefault();wake();send(action)}
})
const pauseIfRunning=()=>{if(state?.phase==='run')send('pause')}
window.addEventListener('blur',pauseIfRunning)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseIfRunning()})
window.addEventListener('resize',()=>{resize();draw(state,skin)})
window.addEventListener('pagehide',e=>{
  if(!e.persisted){race.free();race=null}
})
resize()
audioIcon()
race=weft.turtle(913)
render(race.step(0))
selectSkin(0)
requestAnimationFrame(tick)
