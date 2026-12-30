'use strict'
const $=id=>document.getElementById(id)
const chapters=[
  {name:'青岚山',boss:'撼山犀王',tip:'犀王低头冲锋时，二段跳越过它，落地反击。',reward:'取回山印。此后闯关，生命上限增加 25。'},
  {name:'照月潭',boss:'覆月蛟君',tip:'蛟君抬杖时，离开红光。半血后，两侧也会落雷。',reward:'夺回月印。进入赤霄门时，自带 35 点气势。'},
  {name:'赤霄门',boss:'赤霄鹏王',tip:'红光逼近时用闪身穿过，攒满气势再发动天罡。',reward:'三印归位。赤尾踏云回到花果山，天边又见晴日。'}
]
const icons={
  sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19',
  muted:'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M22 9L16 15',
  full:'M3 9V4H9M15 4H21V9M21 15V20H15M9 20H3V15',
  pause:'M7 5H9V19H7ZM15 5H17V19H15Z',
  book:'M3 5Q7 3 12 6Q17 3 21 5V19Q16 17 12 20Q8 17 3 19ZM12 6V20',
  map:'M3 5L9 3L15 6L21 4V19L15 21L9 18L3 20ZM9 3V18M15 6V21',
  close:'M5 5L19 19M19 5L5 19',
  power:'M4 20L18 3L21 3L21 6L6 22ZM4 13L11 20M14 7L18 11M5 2V8M2 5H8',
  peach:'M12 8Q3 2 3 12Q3 18 12 22Q21 18 21 12Q21 4 12 8ZM12 8Q11 2 18 2Q18 6 12 8Z',
  runes:'M5 5C8 1 13 3 12 6Q11 9 8 9H2M3 13H17Q23 13 21 8Q20 5 17 7M6 17H14Q18 17 16 21Q14 23 12 20',
  temple:'M2 9Q9 8 12 2Q15 8 22 9L18 11H6ZM7 11V18M17 11V18M4 18H20M2 21H22M12 12V18',
  locked:'M5 10H19V21H5ZM8 10V7C8 1 16 1 16 7V10M12 14V17',
  left:'M14 4L6 12L14 20M6 12H21',
  right:'M10 4L18 12L10 20M18 12H3',
  jump:'M4 12L12 4L20 12M5 20L12 13L19 20',
  spin:'M14 4Q21 7 20 12Q19 21 9 20L14 17C0 19 1 3 12 3Q7 6 8 10C10 16 18 12 14 4Z',
  wave:'M3 5Q16 11 3 19Q14 17 21 12Q14 7 3 5ZM3 12H7',
  star:'M12 1L15 9L23 12L15 15L12 23L9 15L1 12L9 9Z'
}
function icon(name){
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
}
const bindings={ArrowLeft:1,KeyA:1,ArrowRight:2,KeyD:2,KeyJ:4,KeyK:8,ArrowUp:8,Space:8,KeyL:16,ShiftLeft:16,ShiftRight:16,KeyU:32,KeyI:64,KeyO:128}
const actions=[
  [16,'闪身','L','runes'],[32,'风火轮','U','spin'],[64,'裂空','I','wave'],[128,'天罡','O','star'],[8,'跳跃','K','jump'],[4,'普攻','J','power']
]
const perks=[
  ['power','破军','伤害 +25%','棍招和法术都生效'],
  ['peach','仙桃','生命上限 +30','额外回复 48 点生命'],
  ['runes','御风','法术冷却 −0.5 秒','风火轮和裂空生效']
]
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const panel=$('panel'),shade=$('shade'),pad=$('pad')
const storageKey='thinkbeyond.cloudstride.v1'
let save={stars:[0,0,0,0,0,0],muted:false}
try{
  const data=JSON.parse(localStorage.getItem(storageKey))
  if(data && Array.isArray(data.stars)){
    save.stars=save.stars.map((_,i)=>[1,2,3].includes(data.stars[i])?data.stars[i]:0)
    save.muted=data.muted===true
  }
}catch{}
function persist(){
  try{localStorage.setItem(storageKey,JSON.stringify(save));return true}
  catch{return false}
}
const unlocked=()=>save.stars.slice(0,3).findIndex(n=>!n)
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n)
const held=new Map()
let game=null,state=null,mode='home',pending=0,elapsed=0,previous=null,wait=0
let listHard=false,audio,lastHit=0,hintTimer
function hint(msg){
  $('hint').textContent=msg
  $('hint').hidden=false
  clearTimeout(hintTimer)
  hintTimer=setTimeout(()=>$('hint').hidden=true,1750)
}
// Short synthesized impacts and movement cues, activated only by a gesture.
function audioOn(){
  if(save.muted)return
  try{
    if(!audio)audio=new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }catch{}
}
function sound(type){
  if(!audio||save.muted)return
  const now=audio.currentTime
  if(type==='hit' && now-lastHit<.043)return
  if(type==='hit')lastHit=now
  const [freq,to,time,vol,shape]=({
    hit:[205,38,.12,.13,'triangle'],swish:[665,100,.1,.04,'sawtooth'],
    vanish:[770,120,.25,.055,'sine'],skill:[120,580,.19,.068,'triangle'],
    hurt:[157,44,.26,.083,'sawtooth'],crash:[105,26,.37,.16,'triangle'],
    open:[470,770,.15,.06,'sine'],win:[540,1280,.53,.073,'sine']
  })[type]
  const osc=audio.createOscillator(),gain=audio.createGain()
  osc.type=shape
  osc.frequency.setValueAtTime(freq,now)
  osc.frequency.exponentialRampToValueAtTime(to,now+time)
  gain.gain.setValueAtTime(.0001,now)
  gain.gain.linearRampToValueAtTime(vol,now+.006)
  gain.gain.exponentialRampToValueAtTime(.0001,now+time)
  osc.connect(gain).connect(audio.destination)
  osc.start(now);osc.stop(now+time+.01)
}
function drawSound(){
  $('sound').innerHTML=icon(save.muted?'muted':'sound')
  $('sound').setAttribute('aria-pressed',String(!save.muted))
}
function clearInput(){
  held.clear();pending=0
  document.querySelectorAll('.down').forEach(b=>b.classList.remove('down'))
}
function change(next){
  mode=next
  const show=['home','fight','settling'].includes(mode)
  shade.hidden=show
  $('home').hidden=mode!=='home'
  $('pause').hidden=mode!=='fight'
  pad.hidden=mode!=='fight'
  $('tools').hidden=!show||mode==='settling'
  $('hint').hidden=true
  clearInput()
  if(show)panel.replaceChildren()
  previous=null
}
function home(){
  game?.free();game=null;state=null;listHard=false
  change('home')
  const n=unlocked()
  $('chapter').textContent=n<0?'三印归位 · 劫境已开':'第'+['一','二','三'][n]+'章 · '+chapters[n].name
  $('start').textContent=n<0?'再踏西行':n?'继续西行':'踏上西行'
}
function launch(level,ordeal=false){
  if(level<1||level>3 || (ordeal?unlocked()>=0:unlocked()>=0 && level>unlocked()+1))return
  game?.free()
  game=weft.newCloud(level,ordeal,Math.floor(Math.random()*4294967296))
  state=game.snapshot()
  resetEffects()
  change('fight')
  syncPad()
  sound('open')
}
function button(code,name,primary=false){
  return '<button data-cmd="'+code+'" class="'+(primary?'major':'minor')+'">'+name+'</button>'
}
function modal(name,title,description,body,canClose=true){
  change(name)
  panel.className=['pause','lost','won'].includes(name)?'compact':''
  panel.innerHTML=(canClose?'<button class="close" aria-label="返回" data-cmd="back">'+icon('close')+'</button>':'')+
    '<h2 id="heading">'+title+'</h2><p>'+description+'</p>'+body
  const target=panel.querySelector('.major, .cards button:not(:disabled)')
  target?.focus({preventScroll:true})
}
function selectStage(){
  const n=unlocked(),offset=listHard?3:0
  const cards=chapters.map(({name,boss},i)=>{
    const locked=n>=0 && i>n
    return '<button data-stage="'+(i+1)+'" '+(locked?'disabled':'')+'>'+icon(locked?'locked':'temple')+name+
      '<span>'+boss+'</span><small>'+(locked?'通关前章解锁':stars(save.stars[offset+i]))+'</small></button>'
  }).join('')
  modal('select',listHard?'劫境试炼':'关卡图卷',listHard?'群妖生命和伤害提升一半，星级单独记录。':'过关得一星，至少半血、连击达到 18 各得一星。',
    '<div class="cards">'+cards+'</div><div class="row">'+button('home','返回山门')+(n<0?button('toggle',listHard?'普通关卡':'挑战劫境',true):'')+'</div>')
}
function rules(){
  const entries=[['A D','左右移动，也可用方向键'],['J','按住普攻，第三棍重击'],['K','跳跃，空中再按可二段跳'],['L','闪身，可穿敌躲避伤害'],['U','风火轮，近身旋击 · 25 法力'],['I','裂空，远程穿透 · 35 法力'],['O','气势满后，天罡横扫全场'],['Esc','暂停，查看招式或重新挑战']]
  modal('rules','招式谱','赤尾要夺回三道灵印，救出被封山的猴群。',
    '<div class="rules">'+entries.map(([k,v])=>'<div><b>'+k+'</b>'+v+'</div>').join('')+'</div>'+
    '<p>普攻命中可回法力，击中敌人或受伤可积攒气势。<br>看准红色预警闪身。触屏可同时按住方向和招式，推荐横屏。</p>'+
    '<div class="row">'+button('back',game?'返回暂停':'回到山门',true)+'</div>')
}
function pause(){
  if(!game||!['fight','rules'].includes(mode))return
  const chapter=chapters[state.level-1]
  modal('pause','暂歇片刻',chapter.name+' · '+chapter.tip,
    '<div class="row">'+button('resume','继续战斗',true)+button('rules','招式谱')+'</div><div class="row">'+button('retry','重闯本章')+button('home','返回山门')+'</div>')
}
function back(){
  if(mode==='pause')change('fight')
  else if(mode==='rules' && game)pause()
  else if(mode==='select'||mode==='rules')home()
}
function settle(){
  const {level,phase,ordeal,best,kills,hero:h}=state
  const chapter=chapters[level-1]
  if(phase==='blessing'){
    const choices=perks.map(([img,name,desc,note],i)=>
      '<button data-pick="'+i+'">'+icon(img)+name+'<span>'+desc+'</span><small>'+note+'</small></button>').join('')
    modal('blessing','灵印赐福','选一项强化，持续至本章结束。回复 22 点生命并补满法力。'+
      '<br>当前生命 '+h.hp+' / '+h.max+'　·　可按 1、2、3 选择','<div class="cards">'+choices+'</div>',false)
    return
  }
  const win=phase==='won'
  const info='击败 '+kills+' 只　·　最高 '+best+' 连击　·　'+Math.floor(state.ticks/60)+' 秒'
  const score=win?'<div class="score">'+stars(state.stars)+'</div>':''
  let desc=win?(ordeal?'劫境已破，灵印再度发光。':chapter.reward):chapter.tip
  if(win){
    const index=level-1+(ordeal?3:0)
    save.stars[index]=Math.max(save.stars[index],state.stars)
    if(!persist())desc+=' 当前浏览器未能保存进度。'
  }
  const primary=!win?button('retry','再战一次',true):level<3?button('next','前往下一关',true):button('select','关卡图卷',true)
  modal(phase,win?level===3?'三关尽破':'灵印得手':'再整旗鼓',desc,score+'<p>'+info+'</p>'+
    '<div class="row">'+primary+button('home','返回山门')+'</div>',false)
}
function pick(index){
  if(mode!=='blessing')return
  state=game.pick(index)
  travelFrom=state.hero.x
  change('fight');resetEffects();syncPad()
  sound('open')
}
panel.addEventListener('click',event=>{
  const b=event.target.closest('button')
  if(!b||b.disabled)return
  const {cmd,stage,pick:option}=b.dataset
  if(stage)return launch(+stage,listHard)
  if(option!==undefined)return pick(+option)
  if(cmd==='toggle'){listHard=!listHard;selectStage()}
  if(cmd==='back')back()
  if(cmd==='home')home()
  if(cmd==='retry')launch(state.level,state.ordeal)
  if(cmd==='next')launch(state.level+1,state.ordeal)
  if(cmd==='select'){listHard=state.ordeal;selectStage()}
  if(cmd==='rules')rules()
  if(cmd==='resume')change('fight')
})
$('start').onclick=()=>launch(Math.max(1,unlocked()+1))
$('select').onclick=selectStage
$('learn').onclick=rules
$('pause').onclick=pause
$('sound').onclick=()=>{
  save.muted=!save.muted;drawSound();persist()
  audioOn();sound('open')
}
$('full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{hint('此浏览器限制全屏，可直接横屏游玩')}
}
$('full').innerHTML=icon('full')
$('pause').innerHTML=icon('pause')
$('select').insertAdjacentHTML('afterbegin',icon('map'))
$('learn').insertAdjacentHTML('afterbegin',icon('book'))
$('move').children[0].innerHTML=icon('left')
$('move').children[1].innerHTML=icon('right')
$('arts').innerHTML=actions.map(([key,name,hot,glyph])=>
  '<button data-key="'+key+'" aria-label="'+name+'">'+icon(glyph)+'<i>'+hot+'</i>'+name+'<em hidden></em></button>').join('')
const artButtons=[...$('arts').children]
function syncPad(){
  const {cd,fury,mp}=state.hero
  for(let i=0;i<4;i++){
    const b=artButtons[i],timer=b.lastElementChild
    const label=i===3?(fury<100?fury+'%':''):cd[i]?(cd[i]/60).toFixed(1):mp<[0,25,35][i]?'缺法力':''
    if(timer.textContent!==label)timer.textContent=label
    timer.hidden=!label
    b.classList.toggle('ready',i===3 && fury===100)
  }
}
function press(id,key){
  if(mode!=='fight')return
  held.set(id,key)
  pending|=key
  pad.querySelector('[data-key="'+key+'"]')?.classList.add('down')
}
function release(id){
  const key=held.get(id)
  held.delete(id)
  if(key && ![...held.values()].includes(key))pad.querySelector('[data-key="'+key+'"]')?.classList.remove('down')
}
document.addEventListener('pointerdown',audioOn)
pad.addEventListener('pointerdown',e=>{
  const b=e.target.closest('button')
  if(!b)return
  e.preventDefault()
  b.setPointerCapture(e.pointerId)
  press(e.pointerId,+b.dataset.key)
})
for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>release(e.pointerId))
document.addEventListener('contextmenu',e=>e.preventDefault())
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  audioOn()
  if(e.code==='Escape'||e.code==='KeyP'){
    e.preventDefault()
    if(!e.repeat){if(mode==='fight')pause();else back()}
  }else if(mode==='fight' && bindings[e.code]){
    e.preventDefault()
    if(!e.repeat)press(e.code,bindings[e.code])
  }else if(mode==='blessing' && /^[123]$/.test(e.key) && !e.repeat)pick(+e.key-1)
  else if(mode==='home' && e.code==='Enter' && document.activeElement===document.body && !e.repeat)$('start').click()
})
document.addEventListener('keyup',e=>release(e.code))
function suspend(){
  clearInput()
  if(mode==='fight')pause()
  previous=null
}
window.addEventListener('blur',suspend)
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
function advance(dt){
  if(mode==='settling'){
    wait-=dt
    if(wait<=0)settle()
  }else if(mode==='fight' && dt>0){
    let input=pending
    for(const value of held.values())input|=value&7
    pending=0
    state=game.step(dt,input)
    effects(state.events)
    syncPad()
    if(!['fight','travel'].includes(state.phase)){
      change('settling')
      wait=state.phase==='blessing'?.38:.65
      sound(state.phase==='lost'?'hurt':'win')
    }
  }
  if(mode==='fight'||mode==='settling')updateEffects(dt)
}
function paintFrame(){
  ctx.setTransform(surface.width/960,0,0,surface.height/540,0,0)
  ctx.lineJoin=ctx.lineCap='round'
  if(state)battle(elapsed)
  else poster(reduced?0:elapsed)
}
function frame(now){
  const dt=previous===null?0:clamp((now-previous)/1000,0,.06)
  previous=now
  if(['home','fight','settling'].includes(mode))elapsed+=dt
  advance(dt)
  paintFrame()
  requestAnimationFrame(frame)
}
function resize(){
  const width=clamp(Math.round(surface.clientWidth*devicePixelRatio/16)*16,960,1920)
  if(surface.width!==width){
    surface.width=width;surface.height=width*9/16
  }
}
window.addEventListener('resize',resize)
resize();drawSound();home()
requestAnimationFrame(frame)
