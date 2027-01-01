const main=document.querySelector('main'), nav=document.querySelector('nav'), touch=document.querySelector('#touch')
const statusLine=document.querySelector('#status')
const touchDevice=navigator.maxTouchPoints>0 || matchMedia('(pointer:coarse)').matches
const quiet=matchMedia('(prefers-reduced-motion:reduce)').matches
const stages=[
  ['鸳鸯初体验','踩亮同色按钮，一起去楼上'],
  ['走错就熟了','跳过异色汤，绕到左上方'],
  ['你先我垫后','开关轮流踩，最后交换站位'],
  ['蒸笼漂移','站稳移动蒸笼，给对方铺路'],
  ['反向接锅','先去对面，再换回来'],
  ['全锅的希望','躲开海胆，从右边上楼']
]
const glyphs={
  pair:'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M1 21v-3a7 6 0 0 1 14 0v3ZM14 4a4 4 0 1 1 1 7 6 6 0 0 0-1-7M15 13Q23 11 23 19V21H17Q18 16 15 13Z',
  single:'M12 11a4.8 4.8 0 1 0 0-9.6 4.8 4.8 0 0 0 0 9.6M3 22V19A9 7 0 0 1 21 19V22Z',
  grid:'M2 2H11V11H2ZM13 2H22V11H13ZM2 13H11V22H2ZM13 13H22V22H13Z',
  pause:'M5 3H10V21H5ZM14 3H19V21H14Z', play:'M5 2L22 12L5 22Z',
  reset:'M2 2L5 5A10 10 0 1 1 2 14H6A6 6 0 1 0 8 8L11 11H2Z',
  star:'M12 1L15.7 8L23 9L17.5 14.5L19 22L12 18.6L5 22L6.5 14.5L1 9L8.3 8Z',
  right:'M2 10H14L9 5L12 2L22 12L12 22L9 19L14 14H2Z',
  left:'M22 10H10L15 5L12 2L2 12L12 22L15 19L10 14H22Z',
  up:'M10 22V10L5 15L2 12L12 2L22 12L19 15L14 10V22Z',
  full:'M2 2H10V5H5V10H2ZM22 2V10H19V5H14V2ZM2 22V14H5V19H10V22ZM22 22H14V19H19V14H22Z',
  exit:'M10 10H2V7H7V2H10ZM14 10V2H17V7H22V10ZM10 14V22H7V17H2V14ZM14 14H22V17H17V22H14Z',
  volume:'M2 9H6L13 3V21L6 15H2ZM15 9L17 7Q22 12 17 17L15 15Q18 12 15 9M18 5L20 3Q28 12 20 21L18 19Q24 12 18 5',
  muted:'M1 9H5L12 3V21L5 15H1ZM14 9L16 7L19 10L22 7L24 9L21 12L24 15L22 17L19 14L16 17L14 15L17 12Z'
}
function icon(name,klass='') {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" class="'+klass+'"><path d="'+glyphs[name]+'"/></svg>'
}
const recordKey='ThinkBeyond.hotpot.v1'
let scores=Array(6).fill(null)
try{
  const records=JSON.parse(localStorage.getItem(recordKey))
  if(Array.isArray(records)) scores=scores.map((_,n)=>{
    const r=records[n]
    return r && Number.isInteger(r.stars) && r.stars>=0 && r.stars<=3 && Number.isFinite(r.time) && r.time>0 ? r : null
  })
}catch{}
let scene='home', game, frame, level=1, solo=false, active=0, from='home', sound=true, audio
let particles=[], lastTime, accumulator=0, clock=0
const keys=new Set(), fingers=new Map(), jumpQueue=new Set()
function silenceInputs() {
  keys.clear(); fingers.clear(); jumpQueue.clear()
  for(const key of touch.children)key.classList.remove('down')
}
function wakeAudio() {
  if(!sound) return
  try {
    audio ||= new AudioContext()
    if(audio.state==='suspended') audio.resume().catch(()=>{})
  }catch{}
}
function fx(kind,i=0) {
  if (!audio||!sound) return
  const [a,b,length,shape]={
    tap:[420,650,.07],jump:[i?510:275,i?940:560,.12],
    spill:[240,49,.34,'triangle'],lit:[185,870,.17,'triangle'],
    star:[1050,1750,.13],win:[328,1350,.56,'triangle'],swap:[740,460,.1]
  }[kind]
  const now=audio.currentTime,o=audio.createOscillator(),g=audio.createGain()
  o.type=shape||'sine'
  o.frequency.setValueAtTime(a,now);o.frequency.exponentialRampToValueAtTime(b,now+length)
  g.gain.setValueAtTime(.0001,now);g.gain.linearRampToValueAtTime(.095,now+.006)
  g.gain.exponentialRampToValueAtTime(.0001,now+length)
  o.connect(g);g.connect(audio.destination);o.start();o.stop(now+length)
}
function setScene(next) {
  silenceInputs()
  scene=next
  main.dataset.scene=scene
  main.classList.toggle('touching',scene==='play' && touchDevice)
  accumulator=0
  lastTime=undefined
  buttons()
  if(scene==='pause')draw(0)
}
function home(){
  game?.free();game=null;frame=null;particles=[]
  setScene('home')
}
function start(n=level,one=solo){
  game?.free()
  solo=one;active=0;level=n;chatter=null
  game=weft.newKitchen(level)
  frame=game.step()
  particles=[]
  setScene('play')
}
function pause() {
  if(scene==='play')setScene('pause')
  else if(scene==='pause')setScene('play')
}
function swap() {
  if(scene!=='play'||!solo)return
  active=1-active
  silenceInputs()
  fx('swap')
  touchButtons()
  statusLine.textContent='当前控制'+names[active]
}
function saveScore() {
  const stars=frame.stars.filter(s=>s.taken).length,old=scores[level-1]
  if(!old || stars>old.stars || (stars===old.stars && frame.time<old.time)) {
    scores[level-1]={stars,time:frame.time}
    try{localStorage.setItem(recordKey,JSON.stringify(scores))}catch{}
  }
}
function next(){
  if(level<6)start(level+1)
  else home()
}
function touchButtons(){
  touch.replaceChildren()
  if(!touchDevice || scene!=='play')return
  function key(action,caption,i,code){
    const b=document.createElement('button')
    b.className=i?'blue':''
    b.setAttribute('aria-label',names[i]+caption)
    if (action==='swap') {
      b.classList.add('switch')
      b.textContent='切换 · '+names[i]
      b.addEventListener('click',swap)
    } else {
      b.innerHTML=icon(action)
      b.addEventListener('pointerdown',e=>{
        e.preventDefault()
        b.setPointerCapture(e.pointerId);wakeAudio()
        fingers.set(e.pointerId,code)
        if(action==='up')jumpQueue.add(code)
        b.classList.add('down')
      })
      function release(e) {
        fingers.delete(e.pointerId)
        if(![...fingers.values()].includes(code)) b.classList.remove('down')
      }
      for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,release)
    }
    touch.append(b)
  }
  if(solo) {
    key('left','左移',active,'KeyA');key('right','右移',active,'KeyD')
    key('swap','切换',1-active);key('up','跳跃',active,'KeyW')
  } else {
    for(const i of [0,1]){
      key('left','左移',i,i?'ArrowLeft':'KeyA')
      key('right','右移',i,i?'ArrowRight':'KeyD')
      key('up','跳跃',i,i?'ArrowUp':'KeyW')
    }
  }
}
function toggleAudio() {
  sound=!sound
  if(sound) {wakeAudio();fx('tap')}
  else audio?.suspend().catch(()=>{})
  buttons()
}
async function fullscreen() {
  try {
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { statusLine.textContent='当前浏览器不支持全屏' }
}
function buttons(){
  nav.replaceChildren()
  function btn(name,x,y,w,h,size,css,action,symbol='',text=name){
    const b=document.createElement('button')
    b.className=css
    b.setAttribute('aria-label',name)
    b.style.cssText='left:'+x/9.6+'%;top:'+y/5.4+'%;width:'+w/9.6+'%;height:'+h/5.4+'%;font-size:'+size/9.6+'cqw'
    if(symbol) b.innerHTML=icon(symbol)
    b.append(text)
    b.addEventListener('click',()=>{
      wakeAudio()
      if(action!==toggleAudio)fx('tap')
      action()
    })
    nav.append(b)
    return b
  }
  function round(name,x,action,symbol,text='') {
    btn(name,x,30,39,39,19,'round',action,symbol,text)
  }
  function help() {from=scene;setScene('help')}
  function choose() {from=scene;setScene('levels')}
  function back() {setScene(from)}
  if(scene==='play' || scene==='home') {
    if(document.fullscreenEnabled)round(document.fullscreenElement?'退出全屏':'全屏',888,fullscreen,document.fullscreenElement?'exit':'full')
    round(sound?'关闭音效':'开启音效',838,toggleAudio,sound?'volume':'muted')
  }
  if(scene==='home'){
    round('玩法说明',934,help,'','?')
    btn('双人开涮',480,266,226,57,26,'primary',()=>start(1,false),'pair')
    btn('单人挑战',480,339,224,51,22,'',()=>start(1,true),'single')
    btn('选关',480,408,127,39,18,'small',choose,'grid')
  } else if(scene==='play'){
    round('暂停',934,pause,'pause')
    round('重开本关',788,()=>start(),'reset')
    statusLine.textContent=stages[level-1].join('，')
  } else if(scene==='pause'){
    btn('继续游戏',480,219,235,53,23,'primary',pause,'play')
    btn(solo?'改为双人':'改为单人',480,292,235,46,19,'',()=>{solo=!solo;active=0;setScene('play')},solo?'pair':'single')
    btn('重开本关',419,355,113,42,16,'',()=>start())
    btn('玩法说明',541,355,113,42,16,'',help)
    btn('选关',420,411,110,35,16,'small',choose)
    btn('回首页',540,411,110,35,16,'small',home)
  } else if(scene==='help'){
    btn('知道了',480,432,196,47,21,'primary',back)
  } else if(scene==='levels'){
    for(let i=0;i<6;i++){
      const r=scores[i]
      const b=btn('第'+(i+1)+'关 '+stages[i][0],283+i%3*197,206+Math.floor(i/3)*120,177,96,19,'tile',()=>start(i+1),'','')
      const best=r?' · '+timeText(r.time):''
      b.innerHTML='<b>0'+(i+1)+best+'</b>'+stages[i][0]+'<span>'+[0,1,2].map(n=>icon('star',r&&r.stars>n?'':'off')).join('')+'</span>'
    }
    btn(solo?'当前单人，切换到双人':'当前双人，切换到单人',408,431,193,43,17,'primary',()=>{solo=!solo;buttons()},solo?'single':'pair',solo?'单人 · 点此切换':'双人 · 点此切换')
    btn('返回',588,431,128,43,18,'',back)
  } else if(scene==='win'){
    btn(level===6?'回首页':'下一关',480,348,210,50,23,'primary',next,'right')
    btn('再来一次',410,416,124,40,16,'',()=>start(),'reset')
    btn('选关',550,416,124,40,16,'',choose,'grid')
  }
  touchButtons()
}
document.addEventListener('fullscreenchange',buttons)
window.addEventListener('blur',()=>{silenceInputs();if(scene==='play')pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&scene==='play')pause()})
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return
  const k=e.code
  if(scene!=='play' && e.target instanceof HTMLButtonElement && (k==='Enter'||k==='Space'))return
  if(k==='Tab'&&!(scene==='play'&&solo))return
  if(!['ArrowLeft','ArrowRight','ArrowUp','KeyW','KeyA','KeyD','KeyP','KeyR','KeyQ','KeyS','ArrowDown','KeyM','KeyF','Tab','Space','Enter','Escape','Digit1','Digit2'].includes(k))return
  e.preventDefault()
  if(e.repeat)return
  wakeAudio()
  if(k==='KeyM')return toggleAudio()
  if(k==='KeyF' && document.fullscreenEnabled)return fullscreen()
  if(scene==='home' && ['Enter','Space','Digit1','Digit2'].includes(k))return start(1,k==='Digit1')
  if(scene==='win' && ['Enter','Space'].includes(k))return next()
  if(k==='Escape' && ['levels','help'].includes(scene))return setScene(from)
  if(k==='Escape'&&scene==='win')return home()
  if(['KeyP','Escape','Space'].includes(k))return pause()
  if(k==='KeyR'&&game&&!['help','levels'].includes(scene))return start()
  if(scene!=='play')return
  if(k==='Tab'||k==='KeyQ')return swap()
  if(k==='KeyS'||k==='ArrowDown')return shout(solo?active:Number(k==='ArrowDown'))
  if(k==='KeyW'||k==='ArrowUp')jumpQueue.add(k)
  keys.add(k)
})
window.addEventListener('keyup',e=>keys.delete(e.code))
function inputFrame() {
  const held = new Set([...keys,...fingers.values(),...jumpQueue])
  jumpQueue.clear()
  const dx=(left,right)=>Number(held.has(right))-Number(held.has(left))
  const a=dx('KeyA','KeyD'), b=dx('ArrowLeft','ArrowRight')
  const w=held.has('KeyW'), up=held.has('ArrowUp')
  if(!solo)return [a,w,b,up]
  return active?[0,false,a||b,w||up]:[a||b,w||up,0,false]
}

canvas.addEventListener('pointerdown',e=>{
  if(scene!=='play')return
  const r=canvas.getBoundingClientRect()
  const x=(e.clientX-r.left)*960/r.width, y=(e.clientY-r.top)*540/r.height
  const i=frame.players.findIndex(p=>Math.abs(x-p.x)<30 && Math.abs(y-p.y+25)<32)
  if(i>=0)shout(i)
})
