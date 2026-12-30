const names = ['薯条劫案','叠个高高','双倍嚣张','石头挡道','隔岸吃薯','鸥皇决战']
const cast = {
  capy: ['橘长','泰山坐墩','向下猛砸'],
  frog: ['蛙塞','横冲直撞','水平冲刺'],
  puff: ['气鼓鱼','当场气炸','范围爆破']
}
const menu = $('menu')
let game, state, aiming, drag, endTimer = 0, last = 0, audio, muted = false
let scores = []
function readScores() {
  try {
    const raw = JSON.parse(localStorage.getItem('thinkbeyond.capy.v1'))
    if(Array.isArray(raw))scores=names.map((_,i)=>[1,2,3].includes(raw[i]) ? raw[i] : 0)
  } catch { /* Browsers may disable storage on file URLs. */ }
}
function saveStars() {
  readScores()
  scores[state.level-1]=Math.max(state.stars,scores[state.level-1]||0)
  try { localStorage.setItem('thinkbeyond.capy.v1',JSON.stringify(scores)) } catch {}
}
function unlockSound(){
  if(!window.AudioContext || muted)return
  try{
    audio ||= new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }catch{}
}
// Short synthetic impact, whistle and squeak effects. No network audio.
function sfx(name){
  if(!audio || muted)return
  const [from,to,len,type,amp]={
    pull:[260,410,.09,'triangle',.095],launch:[170,820,.26,'sine',.13],
    skill:[780,125,.2,'square',.036],hit:[128,42,.13,'triangle',.18],
    gull:[1190,580,.16,'triangle',.12],blast:[135,23,.48,'sawtooth',.1],
    win:[530,1530,.42,'triangle',.13],lost:[231,67,.6,'triangle',.18],
    tap:[415,310,.08,'sine',.09]
  }[name]
  const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime
  osc.type=type
  osc.frequency.setValueAtTime(from,now)
  osc.frequency.exponentialRampToValueAtTime(to,now+len)
  gain.gain.setValueAtTime(.001,now)
  gain.gain.linearRampToValueAtTime(amp,now+.012)
  gain.gain.exponentialRampToValueAtTime(.0001,now+len)
  osc.connect(gain).connect(audio.destination)
  osc.start(now)
  osc.stop(now+len)
}
function sound(){
  muted=!muted
  const title=muted?'开启音效':'关闭音效'
  $('sound').title=title+' (M)'
  $('sound').setAttribute('aria-label',title)
  $('sound').querySelector('use').setAttribute('href',muted?'#quiet':'#loud')
  unlockSound()
  if(muted)audio?.suspend().catch(()=>{})
  else sfx('tap')
}
function sync(){
  const flying=state.phase==='flying'
  const kind=state.bodies[state.hero]?.kind || state.queue[0]
  $('game').dataset.phase=aiming?'aiming':state.phase
  $('level').textContent='第 '+state.level+' 关'
  $('count').textContent='× '+state.remaining
  $('announce').textContent=names[state.level-1]+'，还剩'+state.remaining+'只海鸥，'+state.queue.length+'发'
  $('skill').hidden=!kind || endTimer>0
  if(!kind)return
  const [name,skill,desc]=cast[kind]
  portrait($('avatar'),kind)
  $('who').textContent=name
  $('tip').textContent=flying?(state.skill?'点击使出「'+skill+'」':'等它落地…'):'空中点击 · '+skill
  $('skill').classList.toggle('active',state.skill)
  $('skill').title=state.skill?desc:'查看玩法'
  $('mobile').firstElementChild.textContent=flying?(state.skill?'点一下，'+desc:'看它自由发挥！'):'按住这里，向左下拖动'
}
function start(level){
  if(menu.open)menu.close()
  clearAim()
  game?.free()
  game=weft.newCapy(level)
  state=game.snapshot()
  endTimer=0
  effects.length=trail.length=0
  shake=pathTime=0
  sync()
  resize()
  draw(0)
}
function restart(){start(state.level)}
function clearAim(){
  drag=null
  aiming=null
  if(state)$('game').dataset.phase=state.phase
}
function update(next) {
  const changed=next.phase!==state.phase || next.remaining!==state.remaining || state.skill!==next.skill
  state=next
  feedback(state.events)
  if(state.phase==='won'||state.phase==='lost'){
    endTimer=1.08
    if(state.phase==='won'){
      saveStars()
      for(const x of [340,640,940])burst({x,y:310},'#fff972',20,'spark')
    }
  }
  if(changed)sync()
}
function shoot(){
  const aim=aiming
  clearAim()
  if(!aim?.ready || state.phase!=='ready')return
  sfx('launch')
  trail.length=0
  update(game.launch(aim.pull.x,aim.pull.y))
}
function skill(){
  if(state.skill && !menu.open)update(game.step(0,true))
}
function aim(x,y) {
  aiming=weft.capyAim(x,y)
  $('game').dataset.phase='aiming'
}

function show(page) {
  if(endTimer>0)return
  clearAim()
  const won=state.phase==='won',final=won&&state.level===state.levels
  const map=page==='map',result=page==='result'
  menu.dataset.page=page
  for(const id of ['guide','map','result'])$(id).hidden=id!==page
  $('heading').textContent=map?'选一关，开弹！':result?(won?(final?'鸥皇退位，豚门登顶！':'薯条抢回来了！'):'一顿操作，薯条没了'):'中场摸鱼'
  $('dismiss').hidden=result
  $('select').hidden=map
  $('retry').hidden=map || (result&&!won)
  $('go').textContent=map?'返回':result?(won?(final?'再来一轮':'下一关'):'再弹一次'):'继续游戏'
  if(map){
    const list=$('map')
    list.replaceChildren()
    names.forEach((name,i)=>{
      const b=document.createElement('button')
      const stars=scores[i]||0
      b.innerHTML='<b>0'+(i+1)+'</b><small>'+name+'</small><span>'+'★'.repeat(stars)+'☆'.repeat(3-stars)+'</span>'
      b.setAttribute('aria-label','第'+(i+1)+'关 '+name+' '+stars+'星')
      b.classList.toggle('current',state.level===i+1)
      b.onclick=()=>start(i+1)
      list.append(b)
    })
  }
  if(result){
    awards(state.stars)
    $('line').textContent=won?(final?'海鸥集体退群，薯条全归你！':state.shots===1?'一发清场！这很不水豚。':'海鸥已读，海鸥飞走。'):'还差 '+state.remaining+' 只。'+['试试打穿底层木箱！','让蛙塞平着冲过冰块！','靠近两座塔再点爆！','拉高一点，越过石柱！','瞄准中间的爆炸箱！','分两发，先拆左边再打高处！'][state.level-1]
    $('score').textContent='第 '+state.level+' 关　·　'+state.shots+' 发　·　'+state.score+' 分'
  }
  if(!menu.open)menu.showModal()
  $('go').focus({preventScroll:true})
}
function back(){
  if(['won','lost'].includes(state.phase))show('result')
  else menu.close()
}
function go(){
  if(menu.dataset.page==='result')start(state.phase==='won'?state.level%state.levels+1:state.level)
  else back()
}
function pause(){
  if(menu.open)back()
  else show('guide')
}
function pointerAim(e){
  const k=drag.scale
  aim((e.clientX-drag.x)/k,(e.clientY-drag.y)/k)
}
stage.onpointerdown=e=>{
  if(e.button!==0||drag||menu.open||endTimer>0)return
  unlockSound()
  if(state.phase==='flying'){skill();return}
  if(state.phase!=='ready')return
  stage.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,scale:view.portrait?Math.max(.64,view.scale):view.scale}
  sfx('pull')
  pointerAim(e)
}
stage.onpointermove=e=>{ if(drag?.id===e.pointerId)pointerAim(e) }
stage.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return
  pointerAim(e)
  shoot()
}
stage.onpointercancel=stage.onlostpointercapture=e=>{if(drag?.id===e.pointerId)clearAim()}
stage.oncontextmenu=e=>e.preventDefault()
$('sound').onclick=sound
$('restart').onclick=$('retry').onclick=restart
$('pause').onclick=pause
$('skill').onclick=()=>state.phase==='flying'?skill():show('guide')
$('levels').onclick=$('select').onclick=()=>show('map')
$('go').onclick=go
$('dismiss').onclick=back
menu.oncancel=e=>{e.preventDefault();back()}
document.addEventListener('pointerdown',unlockSound,{passive:true})
window.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase()
  if(e.ctrlKey || e.metaKey || e.altKey)return
  if(e.repeat && !key.startsWith('arrow'))return
  unlockSound()
  if(menu.open){
    if(key==='p')back()
    if(key==='r')restart()
    return
  }
  if(key==='m'){sound();return}
  if(key==='r'){restart();return}
  if(key==='f'){
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
    else document.documentElement.requestFullscreen?.().catch(()=>{})
    return
  }
  if(key==='escape'||key==='p'){
    if(aiming)clearAim()
    else pause()
    return
  }
  if(drag || endTimer>0)return
  if(key.startsWith('arrow') && state.phase==='ready'){
    e.preventDefault()
    const p=aiming?.pull || {x:-108,y:51}
    const a=Math.max(-.25,Math.min(1.05,Math.atan2(p.y,-p.x)+(key==='arrowup'?0.026:key==='arrowdown'?-.026:0)))
    const len=Math.max(20,Math.min(120,Math.hypot(p.x,p.y)+(key==='arrowleft'?3:key==='arrowright'?-3:0)))
    aim(-len*Math.cos(a),len*Math.sin(a))
  }
  if(key===' '||key==='enter'){
    if(key==='enter' && document.activeElement.tagName==='BUTTON')return
    e.preventDefault()
    if(state.phase==='flying')skill()
    else if(aiming)shoot()
    else aim(-120,55)
  }
})
function interrupt(){
  clearAim()
  if(state.phase==='flying' && !menu.open)show('guide')
}
window.addEventListener('blur',interrupt)
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()})
window.addEventListener('resize',()=>{clearAim();resize();draw(0)})
function frame(now){
  const dt=last?Math.max(0,Math.min(.06,(now-last)/1000)):0
  last=now
  if(!menu.open){
    elapsed+=dt
    if(state.phase==='flying')update(game.step(dt))
    draw(dt)
    if(endTimer>0){
      endTimer=Math.max(0,endTimer-dt)
      if(!endTimer){sfx(state.phase==='won'?'win':'lost');show('result')}
    }
  }
  requestAnimationFrame(frame)
}
for(const [kind,[name,,desc]] of Object.entries(cast)){
  const cell=document.createElement('div')
  cell.innerHTML='<canvas width="190" height="190"></canvas><b>'+name+'</b>'+desc
  portrait(cell.firstChild,kind)
  $('roster').append(cell)
}
readScores()
logo()
start(1)
requestAnimationFrame(frame)
