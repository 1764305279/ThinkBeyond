const $=id=>document.getElementById(id)
const heroes=[
  ['鹅不加班','暴躁订书机','连射'],
  ['薯于摆烂','大份薯条炮','散射'],
  ['蕉头烂额','回旋香蕉刀','贯穿']
]
const storageKey='thinkbeyond.overtime.v1'
let selected=0, game=null, state=null, view='menu', last=0, pointer=null, firing=false
let shotQueued=false, dashQueued=false, stick=null, shootId=null, aim=null, touch=matchMedia('(pointer:coarse)').matches
let move={x:0,y:0}, audio, soundOn=true, played=0, wins=0, best=0
const keys=new Set()
try {
  const data=JSON.parse(localStorage.getItem(storageKey))
  if(data){
    for(const n of [data.wins,data.best,data.played])if(!Number.isFinite(n)||n<0)throw Error()
    ;({wins,best,played}=data)
    soundOn=data.soundOn!==false
  }
}catch{}
function save() {
  try{localStorage.setItem(storageKey,JSON.stringify({wins,best,played,soundOn}))}catch{}
}
function clock(sec) {
  return [Math.floor(sec/60),Math.floor(sec%60)].map(n=>String(n).padStart(2,'0')).join(':')
}
function syncSound() {
  $('sound').classList.toggle('silent',!soundOn)
  $('sound').setAttribute('aria-label',soundOn?'关闭音效':'开启音效')
}
function unlock() {
  if(!soundOn||!window.AudioContext)return
  try{
    audio??=new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }catch{}
}
// Original one-shot sound effects. No external samples or network access.
function beep(hz,end,ms,type='triangle',level=.055) {
  if(!soundOn||audio?.state!=='running')return
  const now=audio.currentTime, stop=now+ms/1000
  const osc=audio.createOscillator(), gain=audio.createGain()
  osc.type=type
  osc.frequency.setValueAtTime(hz,now)
  osc.frequency.exponentialRampToValueAtTime(end,stop)
  gain.gain.setValueAtTime(level,now)
  gain.gain.exponentialRampToValueAtTime(.0001,stop)
  osc.connect(gain).connect(audio.destination)
  osc.start(now)
  osc.stop(stop)
}
function sounds(events){
  const kinds=new Set(events.map(e=>e.kind))
  if(kinds.has('fire'))beep([720,260,980][selected],65,110,'square',.022)
  if(kinds.has('hurt'))beep(180,31,360,'sawtooth',.066)
  if(kinds.has('ko'))beep(245,48,145,'triangle',.11)
  if(kinds.has('dash'))beep(120,990,165)
  if(kinds.has('stamp'))beep(80,35,280,'square',.05)
}
function toggleSound() {
  soundOn=!soundOn
  unlock()
  syncSound()
  beep(580,900,100)
  save()
}
function fullscreen() {
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  else document.documentElement.requestFullscreen?.().catch(()=>{})
}
function icon(canvas,draw) {
  const previous=c
  c=canvas.getContext('2d')
  c.save()
  c.clearRect(0,0,canvas.width,canvas.height)
  c.lineJoin=c.lineCap='round'
  draw()
  c.restore()
  c=previous
}
function select(delta) {
  selected=(selected+delta+heroes.length)%heroes.length
  const [name,gun,attack]=heroes[selected]
  $('hero').textContent=name
  $('weapon').textContent=gun+' · '+attack
  $('avatar').style.background=[sky,gold,'#bc97ff'][selected]
  icon($('avatar'),()=>at(63,92,.62,.07,()=>actor(selected,0,0,0,0,false,false)))
  if(delta)beep(460,710,80)
}
function clearInput() {
  keys.clear()
  firing=shotQueued=dashQueued=false
  pointer=stick=shootId=aim=null
  move={x:0,y:0}
  $('nub').style.transform=''
  for(const id of ['shoot','dash'])$(id).classList.remove('active')
}
function show(next) {
  view=next
  clearInput()
  const fight=next==='fight', home=next==='menu'
  $('stage').classList.toggle('fighting',fight)
  $('menu').hidden=!!state
  $('modal').hidden=home||fight
  $('tools').hidden=!home&&!fight
  $('pause').hidden=!fight
  $('pad').hidden=!touch||!fight
  document.activeElement?.blur()
  last=0
}
function release() {
  game?.free()
  game=state=null
}
function home() {
  release()
  show('menu')
  $('record').textContent=wins?'准时下班 '+wins+' 次  ·  最快 '+clock(best):
    played?'已出勤 '+played+' 次  ·  还差一次准时下班':touch?'左右切换角色 · 长按开火自动瞄准':'← → 切换角色　ENTER 出发'
  select(0)
}
function start() {
  release()
  game=weft.newOvertime(selected,Math.floor(Math.random()*4294967296))
  state=game.snapshot()
  resetArt()
  show('fight')
  beep(290,880,175)
}
function dialog(name,tag,title,body,buttons) {
  show(name)
  $('tag').textContent=tag
  $('heading').textContent=title
  $('content').innerHTML=body
  $('buttons').replaceChildren()
  for(const [text,fn,primary] of buttons) {
    const button=document.createElement('button')
    button.textContent=text
    if(primary)button.className='go'
    button.onclick=fn
    $('buttons').append(button)
  }
  $('buttons').hidden=!buttons.length
}
function guide() {
  dialog('guide','员工生存手册','如何准时下班',
    '<p>从 5F 一路往下打，每层清两波怪，选一项强化。<br>最后打败<b>饼王总监</b>，走出公司！</p>'+
    '<p><b>电脑</b>　WASD / 方向键移动，鼠标左键瞄准连射<br>按住 J 自动瞄准，空格冲刺，Esc 暂停</p>'+
    '<p><b>触屏</b>　左摇杆移动，按住开火自动瞄准<br>拖动开火键指定方向，点冲刺穿过弹幕</p>'+
    '<p class="faint">办公桌能挡子弹。红圈是总监的章，快躲开！</p>',
    [['返回选角',home],['打卡开溜',start,true]])
}
function resume() {show('fight')}
function pause() {
  if(view==='paused')return resume()
  if(view!=='fight')return
  const loot=state.perks.map(n=>perks[n][0]).join(' · ')
  dialog('paused',state.floor+'F　'+floors[state.floor],'摸鱼时间',
    '<p>'+heroes[selected][0]+'　·　击退 '+state.kills+'　·　'+clock(state.time)+'</p>'+
    (loot?'<p class="faint">'+loot+'</p>':'')+
    '<p class="faint">'+(touch?'拖动左摇杆移动，按住开火，点冲刺躲弹':'WASD 移动　按住 J 自瞄　空格冲刺')+'</p>',
    [['返回选角',home],['重开',start],['继续上班',resume,true]])
}
function pick(n) {
  if(view!=='pick'||!state.choices.includes(n))return
  state=game.pick(n)
  resetArt()
  show('fight')
  beep(320,1080,210)
}
function reward() {
  beep(440,1200,235)
  dialog('pick',state.floor+'F 已清空　／　生命 '+state.hp+' / '+state.max,
    '领一份离谱福利','选一项带去下一层，顺便回 1 点生命<div id="cards"></div>',[])
  state.choices.forEach((n,i)=>{
    const [title,desc,glyph,color]=perks[n]
    const btn=document.createElement('button')
    btn.innerHTML='<i>'+(i+1)+'</i><canvas width="120" height="120"></canvas><strong>'+title+'</strong><small>'+desc+'</small>'
    btn.onclick=()=>pick(n)
    $('cards').append(btn)
    icon(btn.querySelector('canvas'),()=>{
      burst(60,60,50,48,10,color,5,.76)
      label(glyph,60,63,glyph.length>1?39:52,ink)
    })
  })
}
function settle() {
  const won=state.phase==='won'
  played++
  if(won){
    wins++
    best=best?Math.min(best,state.time):state.time
    beep(290,1280,450)
  }else beep(360,43,590,'sawtooth')
  save()
  const msg=won?'总监的饼碎了，电梯终于来了。':'你被抓回去改第 '+(state.kills+1)+' 版方案了。'
  dialog('over',heroes[selected][0]+' · '+state.floor+'F',won?'准时下班！':'喜提加班！',
    '<p>'+msg+'</p><p><b>击退 '+state.kills+' 只</b>　用时 '+clock(state.time)+'</p>'+
    '<p class="faint">'+(won?'最快下班 '+clock(best):'冲刺有短暂无敌，能直接穿过弹幕。')+'</p>',
    [['返回选角',home],['再来一局',start,true]])
}
function playerInput() {
  const down=(a,b)=>Number(keys.has(a)||keys.has(b))
  let ax=0,ay=0
  if((firing||shotQueued)&&pointer){ax=pointer.x-state.pos.x;ay=pointer.y-state.pos.y}
  else if(aim){ax=aim.x;ay=aim.y}
  return {
    dx:down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')+move.x,
    dy:down('KeyS','ArrowDown')-down('KeyW','ArrowUp')+move.y,
    fire:firing||shotQueued||keys.has('KeyJ')||shootId!==null,ax,ay,dash:dashQueued
  }
}
function frame(now) {
  if(view==='closed')return
  const dt=last?Math.max(0,Math.min(.06,(now-last)/1000)):1/60
  last=now
  let stride=0
  if(view==='fight'&&dt>0){
    const input=playerInput()
    stride=Math.min(1,Math.hypot(input.dx,input.dy))
    shotQueued=dashQueued=false
    state=game.step(dt,input)
    processEffects(state,dt)
    sounds(state.effects)
    if(state.phase==='pick')reward()
    else if(state.phase!=='fight')settle()
  }
  c.setTransform(2,0,0,2,0,0)
  c.lineJoin=c.lineCap='round'
  if(state)renderArena(state,stride,touch,pointer)
  else poster(now/1000,selected)
  requestAnimationFrame(frame)
}
function inputs() {
  $('start').onclick=start
  $('guide').onclick=guide
  $('prev').onclick=()=>select(-1)
  $('next').onclick=()=>select(1)
  $('sound').onclick=toggleSound
  $('full').onclick=fullscreen
  $('pause').onclick=pause
  if(!document.fullscreenEnabled)$('full').hidden=true
  // A laptop can have both a touchscreen and a mouse. Follow the active
  // controller and discard drag vectors expressed in the previous viewport.
  function setTouch(next) {
    if (next===touch || stick!==null || shootId!==null) return
    clearInput()
    touch=next
    $('pad').hidden=!touch||view!=='fight'
  }
  document.addEventListener('pointerdown',e=>{
    unlock()
    setTouch(e.pointerType!=='mouse')
  },true)
  window.addEventListener('resize',clearInput)
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    unlock()
    const key=e.code
    if(/^(Key[WASDJ]|Arrow(Left|Right|Up|Down)|Space|Enter)$/.test(key))setTouch(false)
    if(key==='Tab'&& !$('modal').hidden){
      const buttons=[...$('modal').querySelectorAll('button')]
      const index=buttons.indexOf(document.activeElement)
      buttons[(index+(e.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus()
      e.preventDefault()
      return
    }
    if((key==='Enter'||key==='Space')&&document.activeElement?.tagName==='BUTTON')return
    if(['Space','ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Enter'].includes(key))e.preventDefault()
    if(e.repeat){
      if(view==='fight')keys.add(key)
      return
    }
    if(key==='KeyM')return toggleSound()
    if(key==='KeyF')return fullscreen()
    if(view==='menu'){
      if(key==='ArrowLeft')select(-1)
      if(key==='ArrowRight')select(1)
      if(key==='Enter')start()
    }else if(view==='guide'){
      if(key==='Escape')home()
      if(key==='Enter')start()
    }else if(view==='over'){
      if(key==='Enter')start()
      if(key==='Escape')home()
    }else if(view==='pick'){
      if(/^Digit[123]$/.test(key))pick(state.choices[Number(key.at(-1))-1])
    }else if(key==='Escape'||key==='KeyP')pause()
    else if(view==='fight'){
      if(key==='KeyJ')shotQueued=true
      if(['Space','ShiftLeft','ShiftRight'].includes(key))dashQueued=true
      keys.add(key)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  function away() {
    clearInput()
    if(view==='fight'&&state)pause()
  }
  window.addEventListener('blur',away)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)away()})
  window.addEventListener('pagehide',e=>{if(!e.persisted){view='closed';release()}})
  const point=e=>{
    const b=screenCanvas.getBoundingClientRect()
    pointer={x:(e.clientX-b.left)*960/b.width,y:(e.clientY-b.top)*540/b.height}
  }
  screenCanvas.oncontextmenu=e=>e.preventDefault()
  screenCanvas.onpointerdown=e=>{
    if(view!=='fight')return
    if(e.button===2){dashQueued=true;return}
    if(e.button!==0)return
    screenCanvas.setPointerCapture(e.pointerId)
    point(e)
    shotQueued=firing=true
  }
  screenCanvas.onpointermove=point
  screenCanvas.onpointerleave=()=>{if(!firing)pointer=null}
  screenCanvas.onpointerup=screenCanvas.onlostpointercapture=screenCanvas.onpointercancel=()=>{firing=false}
  function drag(id,begin,update,end) {
    const el=$(id)
    el.onpointerdown=e=>{
      if(view!=='fight'||!begin(e))return
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      el.classList.add('active')
      update(e)
    }
    el.onpointermove=update
    el.onlostpointercapture=el.onpointercancel=el.onpointerup=e=>{
      end(e)
      el.classList.remove('active')
    }
  }
  function vector(el,e){
    const b=el.getBoundingClientRect()
    return {x:(e.clientX-b.left)/b.width*2-1,y:(e.clientY-b.top)/b.height*2-1}
  }
  drag('stick',e=>{
    if(stick!==null)return false
    stick=e.pointerId
    return true
  },e=>{
    if(e.pointerId!==stick)return
    const {x,y}=vector($('stick'),e), len=Math.max(.52,Math.hypot(x,y))
    move={x:x/len,y:y/len}
    $('nub').style.transform='translate('+move.x*58+'%,'+move.y*58+'%)'
  },e=>{
    if(stick!==e.pointerId)return
    stick=null
    move={x:0,y:0}
    $('nub').style.transform=''
  })
  drag('shoot',e=>{
    if(shootId!==null)return false
    shootId=e.pointerId
    shotQueued=true
    return true
  },e=>{
    if(shootId!==e.pointerId)return
    const v=vector($('shoot'),e)
    aim=Math.hypot(v.x,v.y)>1?v:null
  },e=>{
    if(shootId===e.pointerId)shootId=aim=null
  })
  $('dash').onpointerdown=e=>{e.preventDefault();dashQueued=true}
}
try{
  syncSound()
  inputs()
  home()
  requestAnimationFrame(frame)
}catch(err){
  $('error').hidden=false
  throw err
}
