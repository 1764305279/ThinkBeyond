const $=id=>document.getElementById(id)
const panel=$('panel'),arena=$('arena')
const key='thinkbeyond.chick.1.'
function read(name,fallback=0) {
  try{return Number(localStorage.getItem(key+name))||fallback}catch{return fallback}
}
function store(name,value){
  try{localStorage.setItem(key+name,String(value))}catch{/* play without persistence */}
}
let high=Math.max(0,read('best')),hull=0,muted=!!read('muted'),audio
let game=null,state=null,last=null,mode='home',drag=null,goal=null,boom=false
const keys=new Set()
function unlock(){
  if(muted)return
  try{
    audio??=new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }catch{/* Audio is optional. */}
}
function sound(action){
  if(!audio||muted)return
  const [from,to,time,level,wave]=({
    shot:[920,300,.065,.015,'sine'],get:[540,1600,.16,.075,'sine'],
    tap:[460,740,.09,.065,'triangle'],pop:[200,41,.16,.09,'triangle'],
    boom:[165,24,.68,.12,'sawtooth'],ouch:[245,64,.25,.055,'square'],
    warning:[400,200,.5,.05,'sawtooth'],won:[520,1480,.55,.085,'triangle']
  })[action]
  const t=audio.currentTime,o=audio.createOscillator(),gain=audio.createGain()
  o.type=wave;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+time)
  gain.gain.setValueAtTime(level,t);gain.gain.exponentialRampToValueAtTime(.0001,t+time)
  o.connect(gain);gain.connect(audio.destination);o.start();o.stop(t+time)
}
function setSound(){
  $('audio').innerHTML=icon(muted?'mute':'sound')
  $('audio').setAttribute('aria-label',muted?'打开音效':'关闭音效')
}
function select(n){
  hull=(n+3)%3
  $('pilot').innerHTML=pilotArt(hull)
  $('modelName').textContent=hulls[hull].name
  $('weapon').textContent=hulls[hull].weapon
  store('hull',hull)
}
function release(){
  drag=goal=null;keys.clear();boom=false;last=null
}
function best(){
  if(state&&state.score>high){high=state.score;store('best',high)}
  $('high').textContent=String(high).padStart(6,'0')
}
function dispose(){
  if(game){game.free();game=null}
  release()
  confetti.length=0;shake=flash=noticeTime=0
}
function openHangar(){
  panel.close()
  best();dispose();mode='home';state=null
  arena.hidden=true;$('home').hidden=$('tools').hidden=false
}
function launch(){
  panel.close()
  dispose()
  game=weft.newChick(hull,Math.floor(Math.random()*0x100000000))
  state=game.snapshot()
  $('home').hidden=$('tools').hidden=true
  arena.hidden=false
  $('currentName').textContent=hulls[hull].name
  $('badge').innerHTML=pilotArt(hull)
  mode='play';paint(state,0)
}
function resume(){
  panel.close();release()
  mode='play'
}
function show(title,details,options,closeable=true){
  release()
  $('heading').textContent=title
  $('details').innerHTML=details
  $('close').hidden=!closeable
  $('choices').replaceChildren()
  options.forEach(([name,fn],i)=>{
    const b=document.createElement('button')
    b.className=i===0?'primary':'secondary'
    b.textContent=name;b.onclick=fn
    $('choices').append(b)
  })
  panel.showModal()
  $('choices').firstElementChild.focus({preventScroll:true})
}
function help(){
  mode='help'
  show('飞行说明书',`<p><b>左右换机</b>　泡面鸡发射双排煎蛋，乌鸡射速快，尖椒鸡能追踪。击败三位首领就算通关。</p>
  <p><b>滑动走位</b>　按住鼠标或手指拖动，也能用方向键或 WASD。战机会自动开火，保护机身中间的小白点。</p>
  <p><b>空中补给</b>　捡黄色 P 升级火力，红心补血，蓝盾挡一次伤害。连续击落敌人能加分。</p>
  <p><b>炸个痛快</b>　能量满后点闪电或按空格清屏。按 Esc 暂停，每局可续飞一次。</p>`,[['知道了',openHangar]])
}
function toggleSound(){
  muted=!muted;store('muted',Number(muted));setSound();unlock();sound('tap')
}
function pause(){
  if(mode!=='play')return
  mode='pause';best()
  show('暂停一下',`<div class="summary">第 ${state.stage} 关 · ${levels[state.stage-1]}<strong>${state.score} 分</strong>拖动或按方向键移动，空格清屏</div>`,[
    ['继续飞',resume],[muted?'打开音效':'关闭音效',e=>{
      toggleSound();e.currentTarget.textContent=muted?'打开音效':'关闭音效'
    }],['返回机库',openHangar]
  ])
}
function result(){
  const won=state.phase==='won'
  const record=state.score>high
  best();mode='result'
  sound(won?'won':'ouch')
  const options=[['重新起飞',launch],['返回机库',openHangar]]
  if(!won&&!state.revived) {
    options.unshift(['原地续飞 × 1',()=>{
      state=game.revive();resume();paint(state,0)
    }])
  } else dispose()
  show(won?'全场最佳战斗鸡！':'鸡不可失，坠了！',`<div class="summary">${record?'刷新最高分！':won?'三关全通，今晚加鸡腿！':'第 '+state.stage+' 关 · '+levels[state.stage-1]}
    <strong>${state.score} 分</strong>击落 ${state.kills} 架　最高连击 ${state.best}
    <p>${!won&&!state.revived?'续飞恢复 3 颗心，能量全满。':'最高分 '+high}</p></div>`,options,false)
}
function dismiss(){
  if(mode==='pause')resume()
  else if(mode==='help')openHangar()
}
function frame(now){
  if(mode==='play'){
    const dt=last===null?1/60:Math.min(.06,Math.max(0,(now-last)/1000))
    last=now
    const axis=(positive,negative)=>Number(positive.some(k=>keys.has(k)))-Number(negative.some(k=>keys.has(k)))
    const old=state
    const input={dx:axis(['ArrowRight','KeyD'],['ArrowLeft','KeyA']),dy:axis(['ArrowDown','KeyS'],['ArrowUp','KeyW']),goal,boom}
    if(dt>0){state=game.step(dt,input);boom=false;state.effects.forEach(report)}
    if(old.phase!==state.phase){
      if(state.phase==='warning')sound('warning')
      if(state.phase==='clear')sound('won')
    }
    if(state.shots.length&&Math.floor(old.tick/12)!==Math.floor(state.tick/12))sound('shot')
    paint(state,dt*60)
    if(state.phase==='lost'||state.phase==='won')result()
  }
  requestAnimationFrame(frame)
}

for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
$('logo').innerHTML=wordmark('main')
$('mini').innerHTML=wordmark('small')
$('audio').onclick=toggleSound
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=async ()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{$('full').hidden=true}
}
document.addEventListener('fullscreenchange',()=>{
  const active=!!document.fullscreenElement
  $('full').innerHTML=icon(active?'small':'full')
  $('full').setAttribute('aria-label',active?'退出全屏':'全屏')
})
$('start').onclick=launch
$('help').onclick=help
$('prev').onclick=()=>select(hull-1)
$('next').onclick=()=>select(hull+1)
// Mobile browsers can suppress the synthetic click immediately after a drag
// or while another finger is steering. Use pointer release for touch input.
function flightButton(button,action){
  button.addEventListener('pointerup',e=>{
    if(e.pointerType==='touch'&&!button.disabled)action()
  })
  button.onclick=e=>{if(e.pointerType!=='touch')action()}
}
flightButton($('pause'),pause)
flightButton($('burst'),()=>{if(mode==='play')boom=true})
$('close').onclick=dismiss
panel.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
document.addEventListener('click',e=>{
  if(e.target.closest('button')&&!e.target.closest('#audio')){unlock();sound('tap')}
},true)
window.addEventListener('resize',()=>drawSky($('sky')))
window.addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
window.addEventListener('pagehide',e=>{best();if(e.persisted)pause();else dispose()})
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return
  const k=e.code
  if(panel.open){
    if(!e.repeat&&mode==='pause'&&k==='KeyP')resume()
    return
  }
  if(mode==='home'&&!e.repeat) {
    if(k==='ArrowLeft'||k==='ArrowRight'){select(hull+(k==='ArrowLeft'?-1:1));e.preventDefault()}
    if((k==='Enter'||k==='Space')&&!e.target.closest('button')){e.preventDefault();unlock();launch()}
    return
  }
  if(mode!=='play')return
  if(!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space','Escape','KeyP'].includes(k))return
  e.preventDefault()
  if(e.repeat)return
  if(k==='Escape'||k==='KeyP'){pause();return}
  if(k==='Space')boom=true
  else {keys.add(k);goal=drag=null}
})
window.addEventListener('keyup',e=>keys.delete(e.code))
canvas.addEventListener('pointerdown',e=>{
  if(mode!=='play'||drag||e.button!==0)return
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  goal=[state.plane.x,state.plane.y]
})
canvas.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return
  const box=canvas.getBoundingClientRect()
  const scale=e.pointerType==='touch'?1.32:1
  goal=[Math.min(453,Math.max(27,goal[0]+(e.clientX-drag.x)*480/box.width*scale)),
    Math.min(748,Math.max(95,goal[1]+(e.clientY-drag.y)*800/box.height*scale))]
  drag.x=e.clientX;drag.y=e.clientY
})
for(const name of ['pointerup','pointercancel','lostpointercapture']){
  canvas.addEventListener(name,e=>{
    if(e.pointerId!==drag?.id)return
    drag=null
    // Complete fast flicks even when press, move and release share a frame.
    if(name==='pointercancel')goal=null
  })
}
document.addEventListener('contextmenu',e=>e.preventDefault())
drawSky($('sky'));best();setSound()
select([0,1,2].includes(read('hull'))?read('hull'):0)
requestAnimationFrame(frame)
