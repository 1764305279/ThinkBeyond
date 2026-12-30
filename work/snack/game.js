let mode='title', handle, state, ammo=0, aim=null, keyAngle=0, usingKeys=false, buffer, last=0
const keys=new Set(), nav=document.querySelector('nav'), statusText=document.querySelector('output')
const storage='thinkbeyond.snack.v1'
let records=stages.map(()=>({stars:0,score:0})), muted=false, audio
try {
  const data=JSON.parse(localStorage.getItem(storage))
  if(data){
    muted=data.muted===true
    records.forEach((r,i)=>{
      const row=data.records?.[i]
      if(Number.isInteger(row?.stars)) r.stars=clamp(row.stars,0,3)
      if(Number.isInteger(row?.score)) r.score=clamp(row.score,0,999999)
    })
  }
} catch {}
function save() {
  try {localStorage.setItem(storage,JSON.stringify({records,muted}))} catch {}
}
// Short oscillator sweeps and filtered impacts, activated only after interaction.
function wake(){
  if(muted||!window.AudioContext)return
  try{
    audio ||= new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }catch{}
}
function sound(id,v=0) {
  if(!audio||muted||audio.state!=='running')return
  const sounds={
    tap:[540,790,.08,'sine'],fire:[190+v*38,690,.13,'triangle'],
    pop:[430+min(v,8)*40,1120,.105,'sine'],hit:[160,57,.06,'triangle'],
    boom:[140,24,.39,'sawtooth'],leak:[280,68,.35,'square'],
    win:[400,1250,.46,'triangle'],lose:[360,55,.57,'triangle']
  }
  const [start,end,len,type]=sounds[id]
  const osc=audio.createOscillator(),vol=audio.createGain(),t=audio.currentTime
  osc.type=type;osc.frequency.setValueAtTime(start,t);osc.frequency.exponentialRampToValueAtTime(end,t+len)
  vol.gain.setValueAtTime(.0001,t);vol.gain.exponentialRampToValueAtTime(type==='square'?.055:.115,t+.007)
  vol.gain.exponentialRampToValueAtTime(.0001,t+len)
  osc.connect(vol);vol.connect(audio.destination);osc.start(t);osc.stop(t+len+.01)
}
function mute() {muted=!muted;save();wake();sound('tap')}
async function fullscreen() {
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{}
}
function resetControls(){
  keys.clear(); aim=null; usingKeys=false; buffer=null;hover=''
}
function open(next){
  resetControls()
  mode=next
  focusName=''
  canvas.dataset.screen=mode
  statusText.textContent=({title:'蛋定个葱！',play:stages[state?.stage]+' 第 '+(state?.wave+1)+' 波',
    stages:'选关',help:'图鉴',pause:'暂停',pick:'选择强化',end:state?.outcome==='won'?'守摊成功！':'被炫光了！'})[next]
  zones=[]
}
function free() {handle?.free(); handle=null}
function home() {free();state=null;open('title')}
function start(i=0) {
  free()
  handle=weft.newSnackDefense(i,Math.floor(Math.random()*4294967296))
  state=handle.step(0)
  particles=[];effects=[];trauma=red=0;ammo=0;hint=true;keyAngle=0
  open('play')
}
function pick(choice) {
  state=handle.step(0,{action:3,choice})
  effects=[];particles=[];ammo=0;open('play')
}
function pause() {if(mode==='play')open('pause')}
function resume() {if(mode==='pause')open('play')}
function selectAmmo(i) {
  if(mode==='play'&&(!i||state.cooldown[i]<=0)){ammo=i;buffer=null}
}
function pan() {
  if(mode==='play'&&state.energy===100)buffer={action:4}
}
function currentAim(){
  if(aim)return aim
  if(usingKeys)return {angle:keyAngle,screen:Math.atan2(sin(keyAngle)*sx(),cos(keyAngle)*sy())}
  return null
}
function shot(a){
  return {action:ammo,dx:sin(a.angle),dy:-cos(a.angle),charged:!!a.charged}
}
function update(dt){
  if(keys.has('ArrowLeft')||keys.has('ArrowRight')){
    keyAngle=clamp(keyAngle+dt*1.9*(Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'))),-1.42,1.42)
  }
  const a=currentAim()
  if(!buffer&&a&&!state.cooldown[ammo]&&(aim?.type==='direct'||keys.has('Space')))buffer=shot(a)
  const ready=buffer&&!state.cooldown[buffer.action]
  state=handle.step(dt,ready?buffer:{})
  if(ready)buffer=null
  displayEvents()
  if(state.outcome!=='running'){
    if(state.outcome==='won'){
      const best=records[state.stage]
      best.stars=max(best.stars,state.stars)
      best.score=max(best.score,state.score)
      save()
      sound('win')
    }else sound('lose')
    free();open('end')
  }else if(state.choices.length)open('pick')
}
function point(e) {
  const r=canvas.getBoundingClientRect()
  return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height}
}
function findZone(p) {
  return zones.find(z=>abs(z.x-p.x)<=z.w/2&&abs(z.y-p.y)<=z.h/2)
}
function moveAim(p){
  const direct=aim.type==='direct',d=direct?1:-1
  const dx=(p.x-center())*d, dy=(origin()-p.y)*d
  aim.angle=clamp(Math.atan2(dx/sx(),max(1,dy)/sy()),-1.42,1.42)
  aim.screen=Math.atan2(sin(aim.angle)*sx(),cos(aim.angle)*sy())
  aim.pull=direct?0:min(68,hypot(dx,max(0,dy)))
  aim.charged=aim.pull>=50
}
function activate(id) {
  const zone=zones.find(z=>z.id===id)
  if(!zone)return
  wake()
  if(id!=='audio')sound('tap')
  zone.act()
  render()
}
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return
  e.preventDefault();wake()
  const p=point(e),z=findZone(p)
  if(z){activate(z.id);return}
  if(mode!=='play'||aim)return
  const near=hypot(p.x-center(),p.y-origin())<55
  if(!near&&p.y>=origin())return
  canvas.setPointerCapture(e.pointerId)
  usingKeys=false
  aim={id:e.pointerId,type:near?'pull':'direct'}
  moveAim(p)
  if(!near)buffer=shot(aim)
})
canvas.addEventListener('pointermove',e=>{
  const p=point(e)
  if(aim?.id===e.pointerId)moveAim(p)
  hover=e.pointerType==='mouse'?findZone(p)?.id:''
  canvas.style.cursor=hover?'pointer':mode==='play'?'crosshair':'default'
})
canvas.addEventListener('pointerup',e=>{
  if(aim?.id!==e.pointerId)return
  if(aim.type==='pull'){
    moveAim(point(e))
    if(aim.pull>=10)buffer=shot(aim)
  }
  aim=null
})
for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
  if(aim?.id===e.pointerId)resetControls()
})
canvas.addEventListener('contextmenu',e=>e.preventDefault())
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return
  const k=e.code
  if(e.target.tagName==='BUTTON'&&(k==='Enter'||k==='Space'))return
  if(['Space','ArrowLeft','ArrowRight','Enter'].includes(k))e.preventDefault()
  if(e.repeat)return
  wake()
  if(k==='KeyM'){mute();return}
  if(k==='Escape'||k==='KeyP'){
    if(mode==='play') pause()
    else if(mode==='pause')resume()
    else if(mode==='help'||mode==='stages'||mode==='end')home()
    return
  }
  if(k==='Enter'){if(mode==='title')activate('start');else activate('continue');return}
  if(mode==='pick'){activate('pick'+(Number(e.key)-1));return}
  if(mode!=='play')return
  if(['ArrowLeft','ArrowRight','Space'].includes(k)){
    usingKeys=true;keys.add(k)
    if(k==='Space')buffer=shot(currentAim())
  }
  if(['Digit1','Digit2','Digit3'].includes(k)) selectAmmo(Number(k.slice(-1))-1)
  if(k==='KeyF')pan()
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
window.addEventListener('pagehide',e=>{if(!e.persisted)free()})
window.addEventListener('resize',()=>{resetControls();geometry();render()})
let menuKey=''
function accessible(){
  const key=W+':'+H+':'+mode+':'+zones.map(z=>z.id+z.name).join(',')
  if(menuKey===key)return
  menuKey=key
  nav.replaceChildren(...zones.map(({id,name,x,y,w,h})=>{
    const b=document.createElement('button')
    b.textContent=name
    Object.assign(b.style,{left:(x-w/2)*100/W+'%',top:(y-h/2)*100/H+'%',width:w*100/W+'%',height:h*100/H+'%'})
    b.onfocus=()=>{focusName=id}
    b.onblur=()=>{focusName=''}
    b.onclick=()=>activate(id)
    return b
  }))
}
function render(){
  zones=[]
  if(mode==='title')title()
  else if(mode==='help'||mode==='stages'){
    sceneryLayer('title',titleSky)
    if(mode==='help')guide()
    else stageList()
  }else{
    fight()
    if(mode!=='play'){
      zones=[]
      if(mode==='pick')choices()
      else rest()
    }
  }
  accessible()
}
function frame(now){
  const dt=clamp((now-last)/1000,0,.06)
  last=now
  if(mode!=='pause')clock+=dt
  if(mode==='play'){
    animate(dt)
    update(aim?.type==='pull'?dt*.32:dt)
  }
  render()
  requestAnimationFrame(frame)
}
geometry();home();render();requestAnimationFrame(frame)
