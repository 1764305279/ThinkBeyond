// Deterministic local two-dimensional play surface. All coordinates use a 960 × 540 design grid.
const palettes={
 star:['#753f21','#ffb126','#fff596','#fff'],
 gem:['#40288d','#9763f8','#73eaff','#fff'],
 mail:['#3c345b','#ff6969','#fff3d7','#fff'],
 light:['#56582d','#ffba31','#fcff8a','#fff'],
 trap:['#4a163d','#d22c50','#ff6766','#fff1da'],
 plane:['#263054','#9aace6','#eceefe','#fff'],
 sub:['#132344','#ef8033','#ffcf5b','#9df6ff']
}
const pixels={
 star:['.....1.....','....131....','....131....','.111333111.','13333333221','.133333321.','..1333321..','..1322321..','.132111221.','.121...121.','.1.......1.'],
 gem:['..111111..','.14333221.','1434433221','1333333331','.12333321.','..123321..','...1231...','....11....'],
 mail:['1111111111111','1433333333341','1342233322431','1334422244331','1333222223331','1333322233331','1444333333441','1333333333331','1111111111111'],
 light:['.....1..1.....','..44..11..44..','.444411114444.','.443312214334.','..3313443133..','....134431....','....133331....','.....1221.....','......11......'],
 trap:['......1......','.....121.....','..1..131..1..','..132333231..','...1322231...','.13212221231.','1232244422321','.13212221231.','...1322231...','..132333231..','..1..131..1..','.....121.....','......1......'],
 plane:['.................1111','.............11113331','.........11113333321.','.....11113333333221..','.11113333333332231...','13333333333223331....','.111223322333331.....','....11223333331......','.....112233331.......','.....12112221........','.....11..111.........'],
 sub:['......1111........','......121.........','.....111111.......','11..12233331111...','1311333333134431..','13333333331444431.','12222222221344331.','12112222222111121.','11..111222222211..','.......1111111....']
}
function sprite(k){
 const a=pixels[k],w=Math.max(...a.map(x=>x.length))
 return `<svg viewBox="0 0 ${w} ${a.length}" shape-rendering="crispEdges" class="sprite ${k}" aria-hidden="true">${palettes[k].map((color,i)=>`<path fill="${color}" d="${a.map((row,y)=>[...row].map((c,x)=>+c===i+1?`M${x} ${y}h1v1h-1z`:'').join('')).join('')}"/>`).join('')}</svg>`
}
function ship(c){return c.theme==='sea'?'sub':'plane'}
function gameArt(c){return isSpatial(c)?packNode(c.pack)?.dataset.cover||art.sky:art[isDuel(c)?'neon':c.theme]}
function badgeArt(c){
 if(isSpatial(c))return ''
 if(isDuel(c))return duelPoster()
 if(isScene(c))return '<span aria-hidden="true" class="decor sceneBadge">'+sceneIcon(sceneTask(c)[0].kind)+sceneIcon(sceneExit(c).kind,true)+'</span>'
 return `<span class="decor" aria-hidden="true">${c.mode==='tap'?sprite(c.item)+sprite(c.item)+sprite(c.item):sprite(ship(c))+sprite(c.mode==='avoid'?'trap':c.item)+sprite(c.mode==='avoid'?'trap':c.item)}</span>`
}
function board(c,studio=false){
 const duel=isDuel(c)
 return `<div class="gameSlot"><div class="board${duel?' duelBoard':isSpatial(c)?' spatialBoard':''}" id="board" data-state="new" style="--scene:url(${gameArt(c)})">
 <div class="arena${isScene(c)?' sceneArena':''}"><canvas width="960" height="540" id="surface" aria-label="${esc(desc(c))}。${guide(c)}" tabindex="0"></canvas></div>
 ${duel?duelOverlay():isSpatial(c)?spatialOverlay():''}
 <div class="hud">
  ${duel?'':`
  <span class="score">${isSpatial(c)?place(c).item:isScene(c)?sceneIcon(sceneTask(c)[0].kind):sprite(c.mode==='avoid'?'trap':c.item)}<b id="score">0</b></span>
  ${isScene(c)||isSpatial(c)?'':'<span class="health">'+icon('heart',17)+'<b id="life">'+c.lives+'</b></span>'}
  <span class="time">${icon('clock',16)}<b id="time">${c.time}s</b></span>`}
  <span id="fps" hidden></span>
 </div>
 <div class="gameControls">
  ${ib('pause','pause','暂停游戏') }
  ${ib('settings','settings','游戏设置')}
  ${btn('exitGame',icon('back')+`<span>${studio?'返回创作台':'作品详情'}</span>`,'exitGame','',studio?'返回创作台':'返回作品详情')}
 </div>
 <div class="curtain" id="curtain"></div>
 </div></div>`
}
let game=null
// Keep elapsed time between frames. Draw once even if the simulation catches up in several ticks.
function simulationClock(){
 let remainder=0
 return function advance(elapsed,step){
  if(!Number.isFinite(elapsed)||elapsed>.5)return false
  remainder+=Math.max(0,elapsed)*60
  while(remainder>=1-1e-9){
   remainder-=1
   if(step(1/60)===false)break
  }
  return true
 }
}
function mountGame(c,title,ui,onStart,onInput){
 const canvas=$('#surface'),x=canvas.getContext('2d')
 const board=$('#board'),slot=board.parentNode,curtain=$('#curtain'),playWindow=$('#playWindow')
 const studio=screen==='studio',prefs=playerSettings,sound=gameSound()
 let design=gameDesign(ui),texture=null,loadingId=0,loadingTimer,decodeTimer,startWhenReady=false
 const spatial=isSpatial(c)
 let controls
 const scene=isScene(c),tap=scene||c.mode==='tap',avoid=c.mode==='avoid'
 const duel=isDuel(c)?duelController(board,onInput):null
 const target=scene?sceneGoal(c).value:c.target
 let advance
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const rand=(a,b)=>a+Math.random()*(b-a)
 const keys=new Set()
 let session=null,status='new',raf,prev,touch=null
 let particles=[],shake=0,nextDraw=0,drawn=0,measureFrom=0
 const fps=$('#fps'),score=$('#score'),life=$('#life'),time=$('#time')
 const pauseButton=board.querySelector('[data-a=pause]')
 function setStatus(value){
  status=board.dataset.state=value
  pauseButton.hidden=value!=='run'
  fps.hidden=!prefs.showFps||value!=='run'
 }
 function levelError(err){
  release()
  setStatus('new')
  curtain.className='curtain dark'
  curtain.innerHTML=`<div class="result" role="alert">${esc(err.message)}</div>`
 }
 function ready(){
  setStatus('new')
  curtain.className='curtain intro'
  curtain.innerHTML=`<div class="introText"><span class="gameMode">${icon('game',18)}${modeName(c)}</span>
   <h2>${esc(title)}</h2><p>${desc(c)}</p></div>
   ${btn('run',icon('play',20)+(studio?'开始试玩':'开始游戏'),'btn playPrimary')}
   ${duel?duelLegend():`<p class="playGuide">${guide(c)}</p>`}`
  if(playWindow.open)curtain.querySelector('button').focus({preventScroll:true})
 }
 function cancelLoading(){
  loadingId++
  clearTimeout(loadingTimer);clearTimeout(decodeTimer)
 }
 function loadScene(autoStart){
  if(status!=='new')return
  setStatus('loading')
  startWhenReady=autoStart
  const id=++loadingId
  curtain.className='curtain gameLoading'
  curtain.innerHTML=`<div role="status">${mark}<b>${esc(title)}</b>
   <div class="loadingTrack" aria-hidden="true"><i></i><i></i><i></i></div><small>正在加载游戏…</small></div>`
  // The engine is embedded synchronously. Wait for the scene texture before starting the clock.
  const scene=new Image()
  scene.src=gameArt(c)
  const wait=reduce||design.loader==='off'?0:850
  const animation=new Promise(resolve=>{loadingTimer=setTimeout(resolve,wait)})
  const decoded=new Promise(resolve=>{
   decodeTimer=setTimeout(()=>resolve(false),6000)
   if(scene.decode)scene.decode().then(()=>resolve(true),()=>resolve(false))
   else{
    scene.onload=()=>resolve(true)
    scene.onerror=()=>resolve(false)
   }
  })
  Promise.all([animation,decoded]).then(([,ok])=>{
   if(status!=='loading'||loadingId!==id)return
   clearTimeout(decodeTimer)
   if(!ok){
    setStatus('new')
    curtain.className='curtain dark'
    curtain.innerHTML=`<div class="result" role="alert">场景加载失败，请重试。</div>${btn('run','重新加载','btn playPrimary')}`
    return
   }
   texture=scene
   paint()
   ready()
   if(startWhenReady&&!document.hidden&&!$('#dialog').open)startSession()
  })
 }
 function fill(){
  if(playWindow.open)return
  playWindow.append(board)
  playWindow.showModal()
  resize()
 }
 function enter(){
  if(design.display==='fill')fill()
  if(status==='new'&&!texture)loadScene(false)
 }
 function expand(){
  fill()
  if(status==='new'&&!texture)loadScene(false)
 }
 function exit(){
  if(!playWindow.open)return
  blur()
  if(status==='loading'){cancelLoading();ready()}
  slot.append(board)
  playWindow.close()
  resize()
 }
 function setDesign(value){
  design=gameDesign(value)
  applyDesign(board,design)
  if(status==='new')texture=null
 }
 function previewIntro(){
  release()
  cancelLoading()
  state=coverState
  particles=[];shake=0
  setStatus('new')
  texture=null
  paint()
  enter()
  if(!playWindow.open)board.scrollIntoView({block:'center',behavior:'instant'})
 }
 function resize(){
  const cssWidth=canvas.getBoundingClientRect().width
  const automatic=Math.max(640,Math.min(spatial?960:1920,16*Math.round(cssWidth*devicePixelRatio/16)))
  const width=Math.min(spatial?1280:1920,prefs.resolution||automatic)
  if(canvas.width!==width){
   canvas.width=width;canvas.height=width*9/16
   x.setTransform(width/960,0,0,width/960,0,0)
   paint()
  }
 }
 // The cover is decorative. Starting a game replaces it with a Rust snapshot.
 const cover=tap
  ? [[180,305],[355,157],[520,266,true],[732,193],[841,331]]
  : [[338,223,avoid],[476,173,avoid],[607,210,avoid],[716,322,true],[857,232,avoid]]
 const coverState={
  player:{x:200,y:267},objects:cover.map(([x,y,bad=false],seed)=>({x,y,bad,seed})),
  time:0,inv:0
 }
 let state=coverState
 function clearInput(){
  keys.clear();touch=null
  duel?.clear();controls?.clear()
 }
 function release(){
  cancelAnimationFrame(raf)
  clearInput()
  session?.free()
  session=null
 }
 function drawSprite(k,a,b,s=3,r=0){
   const m=pixels[k],w=Math.max(...m.map(q=>q.length)),h=m.length
   x.save();x.translate(Math.round(a),Math.round(b));x.rotate(r)
   if(!['plane','sub'].includes(k)){
    const rad=w*s
    let light=x.createRadialGradient(0,0,0,0,0,rad)
    light.addColorStop(0,k==='trap'?'#ff3156bf':'#ffd85bd1');light.addColorStop(1,'#ffd66400')
    x.fillStyle=light;x.fillRect(-rad,-rad,rad*2,rad*2)
   }
   x.translate(-Math.round(w*s/2),-Math.round(h*s/2))
   for(let i=0;i<h;i++)for(let j=0;j<m[i].length;j++){const a=+m[i][j];if(!a)continue;x.fillStyle=palettes[k][a-1];x.fillRect(j*s,i*s,s,s)}
   x.restore()
 }
 function paint(){
  if(spatial){
   if(session)blitSpatial(x,session,status==='new'||status==='loading')
   else if(texture)x.drawImage(texture,0,0,960,540)
   else x.clearRect(0,0,960,540)
   return
  }
  const {player:p,objects,time:t,inv}=state
  if(texture)x.drawImage(texture,0,0,960,540)
  else x.clearRect(0,0,960,540)
  x.save()
  if(!reduce&&shake>0)x.translate(rand(-5,5),rand(-4,4))
  x.fillStyle='#0514361c';x.fillRect(0,0,960,540)
  if(duel)paintDuel(x,state,reduce)
  if(scene)paintScene(x,c,state,reduce)
  if(!tap&&!duel){
   x.fillStyle='#fff9';for(let i=0;i<4;i++)x.fillRect(p.x-48-i*20,p.y+8+i*3,13-i*2,3)
   x.globalAlpha=inv>0&&Math.floor(inv*12)%2?.42:1
   drawSprite(ship(c),p.x,p.y,4,.05);x.globalAlpha=1
  }
  if(!scene&&!duel)for(let o of objects)drawSprite(o.bad?'trap':c.item,o.x,o.y,tap?5:3,Math.sin(t*2+o.seed)*.09)
  for(let o of particles){x.globalAlpha=o.tt*2;x.fillStyle=o.col;x.fillRect(o.x,o.y,6,6)}
  x.restore()
 }
 function refresh(){
  const {time:t,count,hp}=state
  const remaining=Math.max(0,Math.ceil(c.time-t))
  time.textContent=duel?remaining:remaining+'s'
  if(spatial)controls.refresh(state)
  if(duel)return duel.refresh(state.fighters,c.hp)
  score.textContent=avoid?Math.floor(t)+'s':scene&&count>=target?'点击'+sceneNames[sceneExit(c).kind]:`${count} / ${target}`
  if(life)life.textContent=hp
 }
 function present(snapshot,dt=0,draw=true){
  if(spatial&&state.position){
   if(state.position.x!==snapshot.position.x||state.position.z!==snapshot.position.z)onInput?.()
   if(snapshot.count>state.count||(!state.checkpoint&&snapshot.checkpoint))sound.play('pickup')
   if(snapshot.resets>state.resets)sound.play('hit')
  }
  state=snapshot
  shake=Math.max(0,shake-dt)
  for(const o of state.events||[]){
   sound.play(o.bad?'hit':'pickup')
   if(reduce)continue
   if(o.bad&&!o.blocked)shake=duel?.075:.2
   const color=o.blocked?'#84eeff':duel?'#ffdc78':o.bad?'#ff4061':'#fff6a6'
   for(let i=0;i<12;i++)particles.push({x:o.x,y:o.y,vx:rand(-130,130),vy:rand(-130,100),tt:.5,col:color})
  }
  for(const o of particles){o.x+=o.vx*dt;o.y+=o.vy*dt;o.tt-=dt}
  particles=particles.filter(o=>o.tt>0)
  if(draw||state.outcome!=='running'){refresh();paint()}
  if(state.outcome!=='running')finish()
 }
 function finish(){
  const {time:t,hp,count}=state,won=duel?state.outcome!=='draw':state.outcome==='won'
  setStatus('over');release()
  sound.play(won?'won':'lost')
  curtain.className='curtain dark'
  const result=duel?duelResult(state):`<h2>${won?'挑战成功！':hp<=0?'生命耗尽':'时间到'}</h2><p>${avoid?`坚持了 ${Math.min(c.time,t).toFixed(1)} 秒`:`已${scene||spatial?'完成':tap?'点亮':'收集'} ${count} / ${target} · 用时 ${Math.min(c.time,t).toFixed(1)} 秒`}</p>`
  curtain.innerHTML=`<div class="result" role="status">${result}</div>${btn('run',icon('reset')+'再玩一次','btn playPrimary')}`
 }
 const held=(a,b)=>keys.has(a)||keys.has(b)
 function frame(now){
  if(status!=='run')return
  const elapsed=(now-prev)/1000
  prev=now
  const dx=held('ArrowRight','d')-held('ArrowLeft','a')
  const dy=held('ArrowDown','s')-held('ArrowUp','w')
  const draw=!prefs.fps||now>=nextDraw-.5
  if(draw){
   if(prefs.fps){
    const interval=1000/prefs.fps
    nextDraw=now-Math.max(0,now-nextDraw)%interval+interval
   }
   drawn++
   if(prefs.showFps&&now-measureFrom>=500){
    fps.textContent=Math.round(drawn*1000/(now-measureFrom))+' FPS'
    measureFrom=now;drawn=0
   }
  }
  if(spatial){
   if(!Number.isFinite(elapsed)||elapsed>.5)return pause()
   if(elapsed>0)present(session.spatial(elapsed,controls.sample()),elapsed,false)
  }else if(!advance(elapsed,dt=>{
   const next=duel?session.duel(duel.sample()):session.step(dt,dx,dy,touch)
   present(next,dt,false)
   return status==='run'
  }))return pause()
  if(draw&&status==='run'){refresh();paint()}
  if(status==='run')raf=requestAnimationFrame(frame)
 }
 function startSession(){
  if(status==='run'||status==='destroyed')return
  if(status!=='pause'){
   release()
   particles=[];shake=0
   const problem=validate(c)
   if(problem){toast(problem);return}
   advance=simulationClock()
   try{session=spatial?openLevel(c):weft.newGame(c,Math.floor(Math.random()*0x100000000))}
   catch(err){levelError(err);return}
   state=coverState
   present(session.snapshot())
   if(!session)return
   sound.play('start')
   onStart?.()
  }
  setStatus('run')
  prev=measureFrom=nextDraw=performance.now()
  drawn=0;fps.textContent='– FPS'
  curtain.className='curtain hidden'
  canvas.focus({preventScroll:true});raf=requestAnimationFrame(frame)
 }
 function start(){
  if(!['new','pause','over'].includes(status))return
  sound.unlock()
  if(design.display==='fill')fill()
  if(!texture){loadScene(true);return}
  startSession()
 }
 function pause(){
  if(status!=='run')return
  setStatus('pause');cancelAnimationFrame(raf);clearInput()
  curtain.className='curtain dark'
  curtain.innerHTML=`<div class="result"><h2>已暂停</h2><p>${desc(c)}</p></div><div class="row">
   ${btn('run',icon('play')+'继续游戏','btn playPrimary')}
   ${btn('restart',icon('reset',17)+'重开','btn playSecondary')}</div>`
  canvas.focus({preventScroll:true})
 }
 function point(e){
   const r=canvas.getBoundingClientRect()
   return {x:(e.clientX-r.left)*960/r.width,y:(e.clientY-r.top)*540/r.height}
 }
 canvas.onpointerdown=e=>{
   if(status!=='run'||duel)return
   if(tap){
    const {x,y}=point(e)
    const next=session.tap(x,y)
    if(next.count>state.count){
     onInput?.()
     if(scene)next.events=[{x,y,bad:false}]
    }
    present(next)
   }
   else{canvas.setPointerCapture(e.pointerId);touch=point(e);onInput?.()}
 }
 canvas.onpointermove=e=>{if(touch&&!tap)touch=point(e)}
 canvas.onpointerup=canvas.onpointercancel=()=>{touch=null}
 const down=e=>{
  if($('#dialog').open)return
  if(e.key==='Escape'&&playWindow.open)return // handled by the modal's cancel event
  if(e.target.matches('input,textarea,select,button')&&!e.target.closest('.duelPads'))return
  if(((spatial?e.code==='KeyP':e.code==='Space')||e.key==='Escape')&&['run','pause'].includes(status)){
   e.preventDefault()
   if(!e.repeat)status==='run'?pause():start()
   return
  }
  if(status==='run'&&spatial)return controls.down(e)
  if(status==='run'&&duel)return duel.down(e)
  if(status==='run'&&['w','a','s','d','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)){
   e.preventDefault();keys.add(e.key);touch=null
   if(!tap)onInput?.()
  }
 }
 const up=e=>spatial?controls.up(e):duel?duel.up(e):keys.delete(e.key)
 const blur=()=>{
  startWhenReady=false
  if(status==='run')pause()
 }
 playWindow.oncancel=e=>{
  e.preventDefault()
  if(status==='run')pause()
  else exit()
 }
 window.addEventListener('keydown',down);window.addEventListener('keyup',up)
 window.addEventListener('blur',blur)
 window.addEventListener('resize',resize)
 document.addEventListener('visibilitychange',blur)
 if(spatial)controls=spatialController(board,c)
 const observer=new ResizeObserver(resize)
 observer.observe(canvas)
 setDesign(design)
 ready()
 if(spatial){
  try{session=openLevel(c)}
  catch(err){levelError(err)}
 }
 resize();paint()
 game={enter,start,pause,blur,expand,exit,setDesign,previewIntro,
  settings(){showPlayerSettings(design,sound,resize,spatial)},
  restart(){
   if(status==='destroyed'||status==='loading')return
   if(texture)setStatus('over')
   start()
  },
  destroy(){
   setStatus('destroyed');cancelLoading();release()
   sound.close();observer.disconnect()
   if(playWindow.open){playWindow.close();board.remove()}
   playWindow.oncancel=null
   canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null
   window.removeEventListener('keydown',down)
   window.removeEventListener('keyup',up)
   window.removeEventListener('blur',blur)
   window.removeEventListener('resize',resize)
   document.removeEventListener('visibilitychange',blur)
  }
 }
}
