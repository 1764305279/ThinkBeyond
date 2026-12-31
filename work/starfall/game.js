const storageKey='thinkbeyond.starfall.v1'
const panel=$('panel')
let game, state, last=0, clock=1, mode='home', audioCtx, ending=0
let record={stars:[-1,-1,-1,-1,-1],audio:true}
try {
  const data=JSON.parse(localStorage.getItem(storageKey))
  if(Array.isArray(data?.stars) && data.stars.length===5 && data.stars.every(n=>Number.isInteger(n)&&n>=-1&&n<=3)) {
    record.stars=data.stars
    record.audio=data.audio!==false
  }
} catch {}
function save() {
  try {localStorage.setItem(storageKey,JSON.stringify(record))} catch {}
}
const nextLevel=()=>record.stars.findIndex(n=>n<0)+1
const portrait=()=>innerWidth<=innerHeight*1.1
function layout() {
  const r=innerWidth/innerHeight
  W=game ? clamp(round(r*270),380,720) : portrait()?280:clamp(round(r*270),424,720)
  H=game?270:round(W/r)
  $('field').style.height=game?Math.min(innerHeight,innerWidth*H/W)+'px':'100%'
  $('field').style.width=game?Math.min(innerWidth,innerHeight*W/H)+'px':'100%'
  screenArt.width=W
  screenArt.height=H
  ctx.imageSmoothingEnabled=false
  scenery(state?.level||1,!game,state?.platforms)
  if(game) paintPlay(0)
}
function unlockAudio() {
  if(!record.audio || !window.AudioContext) return
  try {
    audioCtx??=new AudioContext()
    if(audioCtx.state==='suspended') audioCtx.resume().catch(()=>{})
  } catch {}
}
// Short synthesized effects, only after an intentional gesture.
const tones={
  jump:[330,750,.13],spring:[200,1100,.22],slash:[460,53,.09],hurt:[183,55,.25],
  coin:[1100,1650,.105],hit:[123,42,.12],ready:[550,1150,.26],burst:[900,78,.4],
  crystal:[680,1430,.3],boss:[110,43,.65],clear:[320,930,.48],press:[520,770,.1]
}
function sound(id) {
  if(!record.audio || !audioCtx || audioCtx.state!=='running') return
  const [from,to,len]=tones[id],now=audioCtx.currentTime
  const oscillator=audioCtx.createOscillator(),gain=audioCtx.createGain()
  oscillator.type=['hit','hurt','slash','boss'].includes(id)?'sawtooth':'triangle'
  oscillator.frequency.setValueAtTime(from,now)
  oscillator.frequency.exponentialRampToValueAtTime(to,now+len)
  gain.gain.setValueAtTime(.045,now)
  gain.gain.exponentialRampToValueAtTime(.0001,now+len)
  oscillator.connect(gain).connect(audioCtx.destination)
  oscillator.start(now)
  oscillator.stop(now+len)
}
function setAudio() {
  $('audio').querySelector('use').setAttribute('href',record.audio?'#i-audio':'#i-mute')
  $('audio').title=record.audio?'关闭声音':'开启声音'
  $('audio').setAttribute('aria-label',$('audio').title)
}
$('audio').onclick=()=>{
  record.audio=!record.audio
  save()
  setAudio()
  unlockAudio()
  sound('press')
}
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=async()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {if(game)toast('此浏览器无法全屏')}
}

const keys=new Set(),touches=new Map(),taps=new Set()
const controls={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'jump',KeyW:'jump',ArrowUp:'jump',KeyJ:'attack',KeyK:'magic'}
function active(key) {
  return taps.has(key) || [...keys].some(code=>controls[code]===key) || [...touches.values()].includes(key)
}
function readInput() {
  const input={dx:Number(active('right'))-Number(active('left')),jump:active('jump'),attack:active('attack'),magic:active('magic')}
  taps.clear()
  return input
}
function resetInput() {
  keys.clear()
  touches.clear()
  taps.clear()
  document.querySelectorAll('.pressed').forEach(el=>el.classList.remove('pressed'))
}
function changeMode(next) {
  resetInput()
  mode=next
  document.body.dataset.mode=next
  $('pause').hidden=next!=='play'
  $('pad').hidden=next!=='play'
  $('hud').hidden=!game
  last=0
}
function begin(level,revive=false) {
  if(panel.open) panel.close()
  if(revive) state=game.revive()
  else {
    game?.free()
    game=weft.newStarfall(level)
    state=game.snapshot()
  }
  changeMode('play')
  particles.length=0
  camera=Math.max(0,state.hero.x/2-145)
  tremor=ending=toastTime=0
  hudKey=''
  layout()
  toast(revive?'重整旗鼓！':level===1?'向右探险，击败守关者！':'第 '+level+' 关 · '+land[0],2.3)
}
function home() {
  if(panel.open)panel.close()
  game?.free()
  state=game=null
  changeMode('home')
  $('begin').textContent=nextLevel()===1?'开始冒险':nextLevel()?'继续冒险':'再来一轮'
  layout()
}
function dialog(kind,title,content,options=[]) {
  changeMode(kind)
  $('heading').textContent=title
  $('details').innerHTML=content
  $('close').hidden=kind==='result'
  $('options').replaceChildren()
  for(const [text,action] of options) {
    const b=document.createElement('button')
    b.className='btn'+($('options').childElementCount?'':' primary')
    b.textContent=text
    b.onclick=action
    $('options').append(b)
  }
  if(!panel.open) panel.showModal()
}
function dismiss() {
  if(mode==='result') return
  panel.close()
  changeMode(game?'play':'home')
}
function selectLevel() {
  dialog('select','选择关卡','<div id="chapters"></div><p>通关解锁下一关 · 星晶 '+record.stars.reduce((s,n)=>s+Math.max(n,0),0)+' / 15</p>')
  lands.forEach(([name],i)=>{
    const b=document.createElement('button')
    b.disabled=i>0 && record.stars[i-1]<0
    b.innerHTML='<canvas width="98" height="86"></canvas><span>0'+(i+1)+'　'+name+'</span><strong>'+(b.disabled?'未解锁':record.stars[i]<0?'出发 ›':'★'.repeat(record.stars[i])+'☆'.repeat(3-record.stars[i]))+'</strong>'
    b.querySelector('canvas').getContext('2d').drawImage(guardians[i],0,0)
    b.onclick=()=>begin(i+1)
    $('chapters').append(b)
  })
}
function pause() {
  if(mode!=='play'||state.phase!=='play')return
  dialog('paused','冒险暂停','<p>第 '+state.level+' 关 · '+land[0]+'　 星晶 '+state.gems+' / 3</p><p>走到最右侧，击败'+land[1]+'后进入传送门。</p>',
    [['继续',dismiss],['重玩本关',()=>begin(state.level)],['回到标题',home]])
}
function finish() {
  const won=state.phase==='won',finale=state.level===5 && won
  const choice=won?finale?['选关挑战',()=>{home();selectLevel()}]:['下一关',()=>begin(state.level+1)]:[state.lit?'旗帜复活':'起点复活',()=>begin(state.level,true)]
  const title=finale?'夺回星冠！':won?'关卡通过':'冒险受挫'
  const count=record.stars.reduce((s,n)=>s+Math.max(0,n),0)
  const summary=finale?(count===15?'集齐 15 枚星晶，星冠重现光芒！':'王城重见星光！已收集 '+count+' / 15 枚星晶。'):won?land[1]+'已败，下一站是'+lands[state.level][0]+'。':state.lit?'从旗帜复活，保留星晶和金币。':'从起点复活，保留星晶和金币。'
  dialog('result',title,'<div class="rating">'+'★'.repeat(state.gems)+'☆'.repeat(3-state.gems)+'</div><p>'+summary+'</p><p>金币 '+state.coins+'　击败 '+state.kills+'　用时 '+Math.ceil(state.ticks/60)+' 秒</p>',[choice,['重玩本关',()=>begin(state.level)],['回到标题',home]])
}
$('help').onclick=()=>dialog('help','冒险指南',
  '<div class="manual"><p>向右穿越五片大陆，击败守关者，进入发光的传送门，夺回星冠。</p>'+
  '<p><b>A D 或 ← →</b> 移动　<b>空格 / W / ↑</b> 跳跃，空中再按一次可二段跳。</p>'+
  '<p><b>按住 J</b> 连斩，第三击带剑气。<b>K</b> 消耗满格星能，向两侧释放星爆并短暂无敌。</p>'+
  '<p>攻击和金币补充星能。每 10 枚金币回复一颗心。高处的星晶可充满星能。</p>'+
  '<p>碰到蘑菇会弹起，旗帜可以复活。<b>Esc</b> 暂停。手机可同时按住方向和动作键。</p></div>',[['知道了',dismiss]])
$('levels').onclick=selectLevel
$('start').onclick=()=>begin(nextLevel()||1)
$('pause').onclick=pause
$('close').onclick=dismiss
panel.oncancel=e=>{e.preventDefault();dismiss()}
addEventListener('pointerdown',e=>{
  unlockAudio()
  if(e.target.closest('button') && !e.target.closest('#pad')) sound('press')
},true)
addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return
  if(!e.repeat)unlockAudio()
  if(panel.open) return
  if(mode==='home' && (e.code==='Enter'||e.code==='Space') && !e.target.closest('button')) {
    e.preventDefault()
    if(!e.repeat) $('start').click()
    return
  }
  if(mode!=='play')return
  if(e.code==='Escape'||e.code==='KeyP') {
    e.preventDefault()
    if(!e.repeat) pause()
  } else if(controls[e.code]) {
    e.preventDefault()
    if(!e.repeat) {
      keys.add(e.code)
      taps.add(controls[e.code])
    }
  }
})
addEventListener('keyup',e=>keys.delete(e.code))
// Screen width alone cannot tell a narrow desktop window from a phone.
function usePad(show) {
  document.body.classList.toggle('touch',show)
}
usePad(matchMedia('(pointer:coarse)').matches)
addEventListener('pointerdown',e=>usePad(e.pointerType!=='mouse'||!!e.target.closest('#pad')),true)
addEventListener('keydown',e=>{if(controls[e.code]&&!touches.size)usePad(false)})
for(const btn of $('pad').querySelectorAll('button')) {
  const key=btn.dataset.key
  btn.onpointerdown=e=>{
    e.preventDefault()
    btn.setPointerCapture(e.pointerId)
    touches.set(e.pointerId,key)
    taps.add(key)
    btn.classList.add('pressed')
  }
  btn.onpointerup=btn.onpointercancel=btn.onlostpointercapture=e=>{
    touches.delete(e.pointerId)
    if(![...touches.values()].includes(key)) btn.classList.remove('pressed')
  }
}
function suspend() {
  resetInput()
  if(mode==='play')pause()
}
addEventListener('blur',suspend)
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
addEventListener('resize',()=>{resetInput();layout()})
function frame(now) {
  const dt=last?clamp((now-last)/1000,0,.06):0
  last=now
  clock+=dt
  if(!game) titleArt(clock,portrait())
  else if(mode==='play') {
    if(state.phase==='play') {
      const old=state
      if(dt>0) state=game.step(dt,readInput())
      effects(old,state)
      if(state.phase!=='play') {
        ending=.48
        if(state.phase==='won') {
          const index=state.level-1
          record.stars[index]=Math.max(record.stars[index],state.gems)
          save()
          sound('clear')
        }
      }
    }
    paintPlay(dt)
    if(ending>0 && (ending-=dt)<=0) finish()
  }
  requestAnimationFrame(frame)
}
setAudio()
home()
requestAnimationFrame(frame)
