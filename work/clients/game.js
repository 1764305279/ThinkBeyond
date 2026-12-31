// The Rust session owns the playfield. Render and map input in its native coordinates.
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
function badgeArt(c){
 if(isScene(c))return '<span aria-hidden="true" class="decor sceneBadge">'+sceneIcon(sceneTask(c)[0].kind)+sceneIcon(sceneExit(c).kind,true)+'</span>'
 return `<span class="decor" aria-hidden="true">${c.mode==='tap'?sprite(c.item)+sprite(c.item)+sprite(c.item):sprite(ship(c))+sprite(c.mode==='avoid'?'trap':c.item)+sprite(c.mode==='avoid'?'trap':c.item)}</span>`
}
function board(c,studio=false,portrait=false){
 return `<div class="gameSlot${portrait?' phoneSlot':''}"><div class="board${portrait?' phoneBoard':''}" id="board" data-state="new" style="--scene:url(${art[c.theme]})">
 <div class="arena${isScene(c)?' sceneArena':''}"><canvas width="960" height="540" id="surface" aria-label="${esc(desc(c))}。${guide(c)}" tabindex="0"></canvas></div>
 <div class="hud">
  <span class="score">${isScene(c)?sceneIcon(sceneTask(c)[0].kind):sprite(c.mode==='avoid'?'trap':c.item)}<b id="score">0</b></span>
  ${isScene(c)?'':'<span class="health">'+icon('heart',17)+'<b id="life">'+c.lives+'</b></span>'}
  <span class="time">${icon('clock',16)}<b id="time">${c.time}s</b></span>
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
function mountGame(c,title,ui,onStart,onInput,feedView=null){
 const canvas=$('#surface'),x=canvas.getContext('2d')
 const board=$('#board'),slot=board.parentNode,curtain=$('#curtain'),playWindow=$('#playWindow')
 const portrait=board.classList.contains('phoneBoard')
 const [worldW,worldH]=portrait?[540,960]:[960,540]
 let view={width:worldW,height:worldH}
 const studio=screen==='studio',prefs=playerSettings,sound=gameSound()
 let design=gameDesign(ui),texture=null,loadingId=0,loadingTimer,decodeTimer,startWhenReady=false
 const scene=isScene(c),tap=scene||c.mode==='tap',avoid=c.mode==='avoid'
 const target=scene?sceneGoal(c).value:c.target
 let advance
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const rand=(a,b)=>a+Math.random()*(b-a)
 const keys=new Set()
 let session=null,status='new',raf,prev,drag=null
 let particles=[],shake=0,nextDraw=0,drawn=0,measureFrom=0
 const fps=$('#fps'),score=$('#score'),life=$('#life'),time=$('#time')
 const pad=!tap&&(board.closest('.pocket')||matchMedia('(any-pointer: coarse)').matches)
  ?mountPad(board,canvas,()=>status==='run',()=>{endDrag();onInput?.()},pause):null
 const pauseButton=board.querySelector('[data-a=pause]')
 function setStatus(value){
  status=board.dataset.state=value
  pauseButton.hidden=value!=='run'
  fps.hidden=!prefs.showFps||value!=='run'
 }
 function ready(){
  setStatus('new')
  curtain.className='curtain intro'
  curtain.innerHTML=`<div class="introText"><span class="gameMode">${icon('game',18)}${modeName(c)}</span>
   <h2>${esc(title)}</h2><p>${desc(c)}</p></div>
   ${btn('run',icon('play',20)+(studio?'开始试玩':'开始游戏'),'btn playPrimary')}
   <p class="playGuide">${pad&&prefs.padSide!=='off'?'方向键或拖动移动 · 按住 A 加速，B 微调':guide(c)}</p>`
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
  scene.src=art[c.theme]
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
  pad?.configure(design)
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
  // Rotating during a touch drag invalidates its mapping to the game surface.
  if(pad?.rotated()||(drag?.type==='touch'&&drag.portrait!==(innerHeight>=innerWidth)))pause()
  const rect=canvas.getBoundingClientRect()
  if(!rect.width||!rect.height)return
  const next=feedView?feedView(rect):view
  const span=Math.max(next.width,next.height)
  const cssEdge=feedView?Math.max(rect.width,rect.height):rect.width*(portrait?16/9:1)
  const longEdge=prefs.resolution||Math.max(640,Math.min(1920,16*Math.round(cssEdge*devicePixelRatio/16)))
  const width=Math.round(longEdge*next.width/span),height=Math.round(longEdge*next.height/span)
  if(canvas.width===width&&canvas.height===height&&next.width===view.width&&next.height===view.height)return
  view=next
  canvas.width=width;canvas.height=height
  // Center the Rust world in the view. The background extends under the controls.
  x.setTransform(width/view.width,0,0,height/view.height,0,0)
  x.translate((view.width-worldW)/2,(view.height-worldH)/2)
  paint()
 }
 // The cover is decorative. Starting a game replaces it with a Rust snapshot.
 const cover=tap
  ? [[180,305],[355,157],[520,266,true],[732,193],[841,331]]
  : [[338,223,avoid],[476,173,avoid],[607,210,avoid],[716,322,true],[857,232,avoid]]
 const coverState={
  player:portrait?{x:267,y:760}:{x:200,y:267},
  objects:cover.map(([x,y,bad=false],seed)=>portrait?{x:y,y:960-x,bad,seed}:{x,y,bad,seed}),
  time:0,inv:0
 }
 let state=coverState
 function endDrag(){
  if(!drag)return
  const {id}=drag
  drag=null
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
 }
 let pendingTap=null
 function clearInput(){
  pendingTap=null
  keys.clear();pad?.clear();endDrag()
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
  const {player:p,objects,time:t,inv}=state
  const left=(worldW-view.width)/2,top=(worldH-view.height)/2
  if(texture){
   const scale=Math.max(view.width/texture.width,view.height/texture.height)
   const w=texture.width*scale,h=texture.height*scale
   x.drawImage(texture,(worldW-w)/2,(worldH-h)/2,w,h)
  }else x.clearRect(left,top,view.width,view.height)
  x.fillStyle='#0514361c';x.fillRect(left,top,view.width,view.height)
  x.save()
  if(!reduce&&shake>0)x.translate(rand(-5,5),rand(-4,4))
  if(scene)paintScene(x,c,state,reduce)
  if(!tap){
   x.save()
   x.translate(p.x,p.y)
   if(portrait)x.rotate(-Math.PI/2)
   x.fillStyle='#fff9';for(let i=0;i<4;i++)x.fillRect(-48-i*20,8+i*3,13-i*2,3)
   x.globalAlpha=inv>0&&Math.floor(inv*12)%2?.42:1
   drawSprite(ship(c),0,0,4,.05);x.restore()
  }
  if(!scene)for(let o of objects)drawSprite(o.bad?'trap':c.item,o.x,o.y,tap?5:3,Math.sin(t*2+o.seed)*.09)
  for(let o of particles){x.globalAlpha=o.tt*2;x.fillStyle=o.col;x.fillRect(o.x,o.y,6,6)}
  x.restore()
 }
 function refresh(){
  const {time:t,count,hp}=state
  score.textContent=avoid?Math.floor(t)+'s':scene&&count>=target?'点击'+sceneNames[sceneExit(c).kind]:`${count} / ${target}`
  if(life)life.textContent=hp
  time.textContent=Math.max(0,Math.ceil(c.time-t))+'s'
 }
 function present(snapshot,dt=0,draw=true){
  state=snapshot
  shake=Math.max(0,shake-dt)
  for(const o of state.events||[]){
   sound.play(o.bad?'hit':'pickup')
   if(reduce)continue
   if(o.bad)shake=.2
   for(let i=0;i<12;i++)particles.push({x:o.x,y:o.y,vx:rand(-130,130),vy:rand(-130,100),tt:.5,col:o.bad?'#ff4061':'#fff6a6'})
  }
  for(const o of particles){o.x+=o.vx*dt;o.y+=o.vy*dt;o.tt-=dt}
  particles=particles.filter(o=>o.tt>0)
  if(draw||state.outcome!=='running'){refresh();paint()}
  if(state.outcome!=='running')finish()
 }
 function finish(){
  const {time:t,hp,count}=state,won=state.outcome==='won'
  setStatus('over');release()
  sound.play(won?'won':'lost')
  curtain.className='curtain dark'
  curtain.innerHTML=`<div class="result" role="status"><h2>${won?'挑战成功！':hp<=0?'生命耗尽':'时间到'}</h2><p>${avoid?`坚持了 ${Math.min(c.time,t).toFixed(1)} 秒`:`已${scene?'完成':tap?'点亮':'收集'} ${count} / ${target} · 用时 ${Math.min(c.time,t).toFixed(1)} 秒`}</p></div>${btn('run',icon('reset')+'再玩一次','btn playPrimary')}`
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
  if(!advance(elapsed,dt=>{
   present(session.step(dt,dx,dy,drag?.target??null,pad?.sample()),dt,false)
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
   session=weft.newGame(c,Math.floor(Math.random()*0x100000000),portrait)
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
   return {x:worldW/2+((e.clientX-r.left)/r.width-.5)*view.width,
           y:worldH/2+((e.clientY-r.top)/r.height-.5)*view.height}
 }
 function tapAt(e){
  const {x,y}=point(e)
  const next=session.tap(x,y)
  if(next.count>state.count){
   onInput?.()
   if(scene)next.events=[{x,y,bad:false}]
  }
  present(next)
 }
 canvas.onpointerdown=e=>{
   if(status!=='run')return
   if(tap){
    // On a swipeable tap game, resolve only a stationary release as a tap.
    if(!feedView)return tapAt(e)
    pendingTap=e.isPrimary?{id:e.pointerId,x:e.clientX,y:e.clientY}:null
    if(pendingTap)canvas.setPointerCapture(e.pointerId)
   }
   else if(!drag&&!pad?.steering()){
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,type:e.pointerType,portrait:innerHeight>=innerWidth,target:point(e)}
    onInput?.()
   }
 }
 canvas.onpointermove=e=>{
  if(pendingTap?.id===e.pointerId&&Math.hypot(e.clientX-pendingTap.x,e.clientY-pendingTap.y)>12)pendingTap=null
  if(drag?.id===e.pointerId)drag.target=point(e)
 }
 canvas.onpointerup=canvas.onlostpointercapture=e=>{
  if(pendingTap?.id===e.pointerId){
   const t=pendingTap
   pendingTap=null
   if(e.type==='pointerup'&&status==='run'&&Math.hypot(e.clientX-t.x,e.clientY-t.y)<=12)tapAt(e)
  }
  if(drag?.id===e.pointerId)endDrag()
 }
 canvas.onpointercancel=e=>{
  pendingTap=null
  // The OS can cancel a drag before resize arrives during rotation.
  if(drag?.id!==e.pointerId)return
  if(drag.type==='touch')pause()
  else endDrag()
 }
 const down=e=>{
  if($('#dialog').open)return
  if(e.key==='Escape'&&playWindow.open)return // handled by the modal's cancel event
  if(e.target.matches('input,textarea,select,button'))return
  if((e.code==='Space'||e.key==='Escape')&&['run','pause'].includes(status)){
   e.preventDefault()
   if(!e.repeat)status==='run'?pause():start()
   return
  }
  if(status==='run'&&['w','a','s','d','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)){
   e.preventDefault();keys.add(e.key);endDrag()
   if(!tap)onInput?.()
  }
 }
 const up=e=>keys.delete(e.key)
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
 window.addEventListener('pagehide',blur)
 window.addEventListener('resize',resize)
 document.addEventListener('visibilitychange',blur)
 const observer=new ResizeObserver(resize)
 observer.observe(canvas)
 setDesign(design)
 ready();resize();paint()
 game={enter,start,pause,blur,expand,exit,setDesign,previewIntro,
  settings(){showPlayerSettings(design,sound,()=>{pad?.configure(design);resize()},!!pad,portrait)},
  restart(){
   if(status==='destroyed'||status==='loading')return
   if(texture)setStatus('over')
   start()
  },
  destroy(){
   setStatus('destroyed');cancelLoading();release()
   sound.close();observer.disconnect();pad?.destroy()
   if(playWindow.open){playWindow.close();board.remove()}
   playWindow.oncancel=null
   canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=null
   window.removeEventListener('keydown',down)
   window.removeEventListener('keyup',up)
   window.removeEventListener('blur',blur)
   window.removeEventListener('pagehide',blur)
   window.removeEventListener('resize',resize)
   document.removeEventListener('visibilitychange',blur)
  }
 }
}
