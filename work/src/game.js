// Deterministic local two-dimensional play surface. All coordinates use a 960 × 540 design grid.
const palettes={
 bullseye:['#193661','#29c9ee','#f9ffff','#ff963d'],
 star:['#753f21','#ffb126','#fff596','#fff'],
 gem:['#40288d','#9763f8','#73eaff','#fff'],
 mail:['#3c345b','#ff6969','#fff3d7','#fff'],
 light:['#56582d','#ffba31','#fcff8a','#fff'],
 trap:['#4a163d','#d22c50','#ff6766','#fff1da'],
 plane:['#263054','#9aace6','#eceefe','#fff'],
 sub:['#132344','#ef8033','#ffcf5b','#9df6ff']
}
const pixels={
 bullseye:['....11111....','..113333311..','.13322222331.','.13223332231.','1322344432231','1323444443231','1323443443231','1323444443231','1322344432231','.13223332231.','.13322222331.','..113333311..','....11111....'],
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
const fishPosters=new Map()
function fishBadge(c){
 if(!fishPosters.has(c.theme)){
  const poster=document.createElement('canvas')
  poster.width=640;poster.height=360
  const ctx=poster.getContext('2d')
  ctx.scale(2/3,2/3)
  fishKitchen(ctx,{w:960,h:540},c.theme)
  const session=weft.newGame({...fishEdition.cfg,theme:c.theme},0)
  try{
   ctx.translate(480,283);ctx.scale(1.32,1.32);ctx.translate(-480,-283)
   drawFish(ctx,session.snapshot().fish,0,{x:623,y:188})
   fishCleaver(ctx,623,188,-.23,1,0)
   fishPosters.set(c.theme,poster.toDataURL('image/webp',.88))
  }finally{session.free()}
 }
 return `<img src="${fishPosters.get(c.theme)}" alt="" width="640" height="360" class="fishPoster">`
}
let bubblePoster
function badgeArt(c){
 if(isForestDuo(c))return duoBadge()
 if(isWater(c))return waterBadge()
 if(isBadminton(c))return badmintonBadge()
 if(isDuel(c))return duelPoster()
 if(arcadeInfo[c.mode])return ''
 if(c.mode==='bubble'){
  if(!bubblePoster){
   const canvas=document.createElement('canvas')
   canvas.width=640;canvas.height=400
   bubbleArt.paint(canvas,c)(null,false,1)
   bubblePoster=canvas.toDataURL('image/webp',.92)
  }
  return '<img class="fishPoster" src="'+bubblePoster+'" alt="">'
 }
 if(c.mode==='chop')return fishBadge(c)
 if(isPlatform(c.mode))return platformBadge(c)
 if(isScene(c))return '<span aria-hidden="true" class="decor sceneBadge">'+sceneIcon(sceneTask(c)[0].kind)+sceneIcon(sceneExit(c).kind,true)+'</span>'
 return `<span class="decor" aria-hidden="true">${c.mode==='tap'?sprite(c.item)+sprite(c.item)+sprite(c.item):sprite(ship(c))+sprite(c.mode==='avoid'?'trap':c.item)+sprite(c.mode==='avoid'?'trap':c.item)}</span>`
}
function board(c,studio=false){
 const water=isWater(c)
 if(c.mode==='bubble')return bubbleBoard(c)
 if(c.mode==='chop')return fishBoard(c)
 const fps='<span id="fps" hidden></span>'
 const duo=isForestDuo(c),platform=!duo&&isPlatform(c.mode)
 return `<div class="gameSlot${platform?' platformShell':''}"><div class="board${isBadminton(c)?' badminton':isDuel(c)?' duelBoard':duo?' duoBoard':platform?' platformBoard':arcadeInfo[c.mode]?' arcade':''}" id="board" data-state="new" style="--scene:url(${posterFor(c)})">
 <div class="arena${water?' sceneArena waterArena':isScene(c)?' sceneArena':isShooting(c)?' shootingArena':''}"><canvas width="960" height="540" id="surface" aria-label="${esc(desc(c))}。${guide(c)}" tabindex="0"></canvas></div>
 ${isBadminton(c)?courtPad(c)+`<div class="hud">${courtScore(c)}${fps}</div>`:isDuel(c)?duelOverlay()+fps:`<div class="hud">
  ${water?'<span id="level">第 '+c.level+' 关</span>':''}
  <span class="score">${water?icon('drop'):duo?'光种':platform?'':isScene(c)?sceneIcon(sceneTask(c)[0].kind):c.mode==='link'?icon('star',17):sprite(c.mode==='avoid'?'trap':c.item)}<b id="score">0</b></span>
  ${isScene(c)||water||!usesLives(c.mode)?'':'<span class="health">'+icon('heart',17)+'<b id="life">'+c.lives+'</b></span>'}
  <span class="time">${icon('clock',16)}<b id="time">${c.time}s</b></span>
  ${platform?'<span id="task" role="status"></span>':''}
  ${fps}
 </div>`}
 <div class="gameControls">
  ${water?ib('retry','reset','重试本关'):''}
  ${ib('pause','pause','暂停游戏') }
  ${ib('settings','settings','游戏设置')}
  ${btn('exitGame',icon('back')+`<span>${studio?'返回创作台':'作品详情'}</span>`,'exitGame','',studio?'返回创作台':'返回作品详情')}
 </div>
 ${isSpatial(c)?spatialPad():''}
 <div class="curtain" id="curtain"></div>
 ${duo?duoControls():platform?platformDeck(c):''}
 </div></div>`
}
function supportsEffects(c){return ['tap','avoid','collect'].includes(c.mode)}
// Both the studio sample and actual play consume the ordered Rust drawing commands.
function drawEffects(x,feedback){
 if(!feedback)return
 x.save()
 let index=0
 for(const layer of feedback.layers){
  if(layer.kind==='burst'){
   const burst=feedback.bursts[index++]
   if(!burst.alpha)continue
   x.globalAlpha=burst.alpha;x.fillStyle=burst.color
   for(const p of burst.particles){
    if(burst.confetti){
     x.save();x.translate(p.x,p.y);x.rotate(p.angle);x.fillStyle=p.color
     x.fillRect(-6,-3,12,6);x.restore()
    }else if(burst.shape==='star'){
     x.save();x.translate(p.x,p.y)
     x.fill(starPath??=new Path2D('M0 -10 L2.8 -3.5 L10 -3 L4.5 2 L6 9 L0 5 L-6 9 L-4.5 2 L-10 -3 L-2.8 -3.5 Z'));x.restore()
    }else x.fillRect(p.x,p.y,6,6)
   }
  }else if(layer.kind==='sprite'){
   if(layer.alpha)drawSprite(x,layer)
  }else if(layer.kind==='motif'){
   if(layer.alpha)drawMotif(x,layer)
  }else if(layer.alpha){
   const {x:a,y:b}=layer.center,r=layer.radius
   x.globalAlpha=layer.alpha
   if(layer.kind==='ring'){
    x.strokeStyle=layer.color;x.lineWidth=layer.width
    x.beginPath();x.arc(a,b,r,0,Math.PI*2);x.stroke()
   }else{
    const gradient=x.createRadialGradient(a,b,0,a,b,r)
    gradient.addColorStop(0,layer.color);gradient.addColorStop(1,layer.color+'00')
    x.fillStyle=gradient;x.fillRect(a-r,b-r,2*r,2*r)
   }
  }
 }
 x.restore()
}
// Only paint engine commands. The same frame is used by the library, editor and game.
function drawMotif(x,layer){
 x.save()
 x.translate(layer.center.x,layer.center.y)
 x.scale(layer.radius/100,layer.radius/100)
 x.lineCap=x.lineJoin='round'
 const palette=[layer.color,layer.accent,'#ffffff','#101426']
 for(const {path,ink,opacity,width,at,angle,scale} of layer.marks){
  x.save()
  x.translate(...at);x.rotate(angle);x.scale(scale,scale)
  x.globalAlpha=layer.alpha*opacity
  const color=palette[ink]
  if(!path){
   const g=x.createRadialGradient(0,0,0,0,0,1)
   g.addColorStop(0,color);g.addColorStop(.4,color+'66');g.addColorStop(1,color+'00')
   x.globalCompositeOperation='lighter';x.fillStyle=g;x.fillRect(-1,-1,2,2)
  }else{
   const p=new Path2D(path)
   if(width){x.lineWidth=width;x.strokeStyle=color;x.stroke(p)}
   else{x.fillStyle=color;x.fill(p)}
  }
  x.restore()
 }
 x.restore()
}
let starPath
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
const gameRandom=(a,b)=>a+Math.random()*(b-a)
// Both the detail gallery and the live game draw snapshots from their own Rust session.
function gamePainter(x,c,reduce){
 const duo=isForestDuo(c),platform=!duo&&isPlatform(c.mode),water=isWater(c),duel=isDuel(c)
 const scene=isScene(c),tap=scene||['tap','memory','mole','snake','garden','link'].includes(c.mode)
 const reef=c.mode==='fish'?reefPainter(x,c.theme,reduce):null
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
 function draw(state,texture,shake=0,particles=[]){
  const {player:p,objects,time:t,inv}=state
  if(texture)x.drawImage(texture,0,0,960,540)
  else x.clearRect(0,0,960,540)
  x.save()
  if(state.feedback)x.translate(state.feedback.offset.x,state.feedback.offset.y)
  if(!reduce&&shake>0)x.translate(gameRandom(-5,5),gameRandom(-4,4))
  x.fillStyle='#0514361c';x.fillRect(0,0,960,540)
  if(water&&state.grid)paintWater(x,c,state,reduce)
  if(platform)drawPlatform(x,c,state,reduce,drawSprite)
  if(scene)paintScene(x,c,state,reduce)
  if(duo)paintDuo(x,state,reduce)
  else if(duel)paintDuel(x,state,reduce)
  else if(state.arcade)drawArcade(x,state.arcade,c,drawSprite,reef,state)
  else if(!water&&!tap&&!platform){
   x.fillStyle='#fff9';for(let i=0;i<4;i++)x.fillRect(p.x-48-i*20,p.y+8+i*3,13-i*2,3)
   x.globalAlpha=inv>0&&Math.floor(inv*12)%2?.42:1
   drawSprite(ship(c),p.x,p.y,4,.05);x.globalAlpha=1
  }
  if(!water&&!duo&&!duel&&!scene&&!platform)for(let o of objects)drawSprite(o.bad?'trap':c.item,o.x,o.y,tap?5:3,Math.sin(t*2+o.seed)*.09)
  drawEffects(x,state.feedback)
  for(let o of particles){x.globalAlpha=o.tt*2;x.fillStyle=o.col;x.fillRect(o.x,o.y,6,6)}
  x.restore()
 }
 return {draw,reef,tap}
}
function mountGame(c,title,ui,onStart,onInput,test=null,effects,rehearsal){
 try{mediaSelection(effects).forEach(mediaImage)}catch(err){toast(err.message)}
 const hasEffects=supportsEffects(c)
 if(c.mode==='bubble'){
  const match=mountBubble(c,onStart,onInput,test,screen==='studio'?updateControls:null)
  game={...match,get active(){return match.active},enter(){},expand:match.toggleFull,exit:match.blur,settings:match.pause,
   setDesign(){},previewIntro:match.restart}
  return
 }
 if(c.mode==='chop'){
  const fish=mountFish(c,onStart,onInput,test,screen==='studio'?updateControls:null)
  game={...fish,get active(){return fish.active},stop:fish.restart,enter(){},expand:fish.toggleFull,exit:fish.blur,settings:fish.pause,
   setDesign(){},previewIntro:fish.restart}
  return
 }
 const canvas=$('#surface'),x=canvas.getContext('2d')
 const board=$('#board'),slot=board.parentNode,curtain=$('#curtain'),playWindow=$('#playWindow')
 const shortcut=$('.boardBar .remixEntry'),toolbar=shortcut?.parentNode
 const studio=screen==='studio',prefs=playerSettings,sound=gameSound()
 const published=screen==='player'&&!rehearsal?lookup(chosen):null
 const duel=isDuel(c)?duelController(board,onInput):null
 let design=gameDesign(ui),texture=null,loadingId=0,loadingTimer,decodeTimer,startWhenReady=false
 const water=isWater(c)
 const duo=isForestDuo(c),platform=!duo&&isPlatform(c.mode)
 const scene=isScene(c),avoid=c.mode==='avoid'
 const court=isBadminton(c)?mountCourt(board,c):null
 const hint=board.querySelector('#duoHint')
 const target=scene?sceneGoal(c).value:c.target
 const progress=s=>c.behaviors?workshopProgress(c,s):c.secondary?`① ${s.count}/${target} · ② ${s.secondaryCount}/${c.secondary.value}`:`${s.count} / ${target}`
 // Scene playtests and published scenes use the same Rust device clock.
 const timed=scene||(!test&&!(water||platform||duo||court||duel||c.mode==='salvage'))
 let origin=0,seq=0,lastReplay=null
 let advance
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const painter=gamePainter(x,c,reduce),{reef,tap}=painter
 const keys=new Set(),pressed=new Set()
 let session=null,status='new',raf,prev,drag=null
 const spatial=isSpatial(c)?connectSpatial(board,canvas,()=>status==='run',input,action=>{
  session.camera(action)
  paint()
 }):null
 let spatialSheets=[]
 let particles=[],shake=0,nextDraw=0,drawn=0,measureFrom=0
 const fps=$('#fps'),score=$('#score'),life=$('#life'),time=$('#time')
 const focus=()=>canvas.focus({preventScroll:true})
 const controls=duo?bindDuoControls(board,onInput):platform?platformControls(c,()=>status==='run',focus,onInput):null
 const updateStage=platform?platformHud(c):null
 const updateSound=platform?platformSound(sound,focus):null
 const pauseButton=board.querySelector('[data-a=pause]')
 const retryButton=board.querySelector('[data-a=retry]'),levelLabel=$('#level')
 let stroke=null
 function setStatus(value){
  status=board.dataset.state=value
  if(studio&&value!=='destroyed')updateControls(value)
  if(rehearsal&&value!=='destroyed')queueMicrotask(()=>{
   if(status===value&&board.isConnected)rehearsal.onState()
  })
  spatial?.visible(value==='run')
  pauseButton.hidden=value!=='run'
  if(retryButton)retryButton.hidden=value!=='run'
  fps.hidden=!prefs.showFps||value!=='run'
 }
 function ready(){
  setStatus('new')
  curtain.className='curtain intro'
  curtain.innerHTML=`${duo?'<div class="duoPortrait">'+duoBadge()+'</div>':''}<div class="introText"><span class="gameMode">${icon('game',18)}${modeName(c)}</span>
   <h2>${esc(studio?project().title:title)}</h2><p>${published?esc(published.author)+' · ':''}${desc(c)}</p></div>
   ${btn('run',icon('play',20)+(published?'开始游戏':'开始试玩'),'btn playPrimary')}
   ${duel?duelLegend():`<p class="playGuide">${court?courtGuide(c):guide(c)}</p>`}`
  if(playWindow.open)curtain.querySelector('button').focus({preventScroll:true})
 }
 function cancelLoading(){
  loadingId++
  clearTimeout(loadingTimer);clearTimeout(decodeTimer)
  if(status==='loading')release()
 }
 function loadScene(autoStart){
  if(status!=='new')return
  listen()
  setStatus('loading')
  if(autoStart)test?.begin()
  startWhenReady=autoStart
  const id=++loadingId
  curtain.className='curtain gameLoading'
  curtain.innerHTML=`<div role="status">${mark}<b>${esc(title)}</b>
   <div class="loadingTrack" aria-hidden="true"><i></i><i></i><i></i></div><small>正在加载游戏…</small></div>`
  // The engine is embedded synchronously. Wait for the scene texture before starting the clock.
  const scene=court?badmintonCourt():new Image()
  if(!court)scene.src=art[duel?'neon':c.theme]
  const wait=reduce||design.loader==='off'?0:850
  const animation=wait?new Promise(resolve=>{loadingTimer=setTimeout(resolve,wait)}):Promise.resolve()
  const decoded=court?true:new Promise(resolve=>{
   decodeTimer=setTimeout(()=>resolve(false),6000)
   if(scene.decode)scene.decode().then(()=>resolve(true),()=>resolve(false))
   else{
    scene.onload=()=>resolve(true)
    scene.onerror=()=>resolve(false)
   }
  })
  const sheets=spatial&&c.fx3d?decodeSpatialEffects(c).catch(()=>null):[]
  Promise.all([animation,decoded,sheets]).then(([,ok,loaded])=>{
   if(status!=='loading'||loadingId!==id)return
   clearTimeout(decodeTimer);release()
   if(!loaded)ok=false
   if(test?.locked()&&(!ok||!startWhenReady||playSuspended()||$('#dialog').open))test.finish()
   if(!ok){
    setStatus('new')
    curtain.className='curtain dark'
    curtain.innerHTML=`<div class="result" role="alert">${loaded?'场景':'三维特效图集'}加载失败，请重试。</div>${btn('run','重新加载','btn playPrimary')}`
    return
   }
   spatialSheets=loaded
   texture=scene
   paint()
   ready()
   if(startWhenReady&&!playSuspended()&&!$('#dialog').open)startSession()
  })
 }
 function fill(){
  if(playWindow.open)return
  // Keep the same published version's shortcut inside the active modal.
  if(shortcut)board.append(shortcut)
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
  if(test?.locked())return test.stop()
  if(!playWindow.open)return
  blur()
  if(status==='loading'){cancelLoading();ready()}
  if(shortcut)toolbar.append(shortcut)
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
  if(duo||platform||boardPreview(c.mode))refresh()
  particles=[];shake=0
  setStatus('new')
  texture=null
  paint()
  enter()
  if(!playWindow.open)board.scrollIntoView({block:'center',behavior:'instant'})
 }
 function resize(){
  // Rotating during a touch drag invalidates its mapping to the game surface.
  if(drag?.type==='touch'&&drag.portrait!==(innerHeight>=innerWidth))pause()
  const cssWidth=canvas.getBoundingClientRect().width
  const width=prefs.resolution||Math.max(640,Math.min(spatial?960:1920,16*Math.round(cssWidth*devicePixelRatio/16)))
  if(canvas.width!==width){
   canvas.width=width;canvas.height=width*9/16
   x.setTransform(width/960,0,0,width/960,0,0)
   paint()
  }
 }
 // Use the actual starting terrain on the puzzle cover, independent of the live session.
 const cover=tap
  ? [[180,305],[355,157],[520,266,true],[732,193],[841,331]]
  : [[338,223,avoid],[476,173,avoid],[607,210,avoid],[716,322,true],[857,232,avoid]]
 function arcadePreview(){
  const preview=weft.newGame(c,0)
  try{return preview.snapshot()}finally{preview.free()}
 }
 const coverState=duo||boardPreview(c.mode)?arcadePreview():platform?platformPreview(c):{
  player:{x:200,y:267},objects:cover.map(([x,y,bad=false],seed)=>({x,y,bad,seed})),
  time:0,inv:0
 }
 if(rehearsal||water&&!validate(c)){
  const preview=weft.newGame(c,rehearsal?.seed)
  try{Object.assign(coverState,preview.snapshot())}finally{preview.free()}
 }
 let state=coverState
 function endDrag(){
  if(!drag)return
  const {id}=drag
  drag=null
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
 }
 function clearInput(){
  stroke=null
  keys.clear();pressed.clear();endDrag()
  controls?.clear()
  duel?.clear()
  spatial?.reset()
  court?.clear()
 }
 function listen(){
  window.addEventListener('keydown',down);window.addEventListener('keyup',up)
  window.addEventListener('blur',blur)
  window.addEventListener('pagehide',blur)
  document.addEventListener('visibilitychange',blur)
 }
 function release(){
  window.removeEventListener('keydown',down)
  window.removeEventListener('keyup',up)
  window.removeEventListener('blur',blur)
  window.removeEventListener('pagehide',blur)
  document.removeEventListener('visibilitychange',blur)

  cancelAnimationFrame(raf)
  clearInput()
  session?.free()
  session=null
 }
 function paint(){
  if(court)return paintBadminton(x,state===coverState?null:state,reduce)
  if(spatial){
   if(session)spatial.draw(session,state)
   else if(status!=='over')x.clearRect(0,0,960,540)
   return
  }
  painter.draw(state,texture,shake,particles)
 }
 function refresh(){
  if(court)return court.refresh(state)
  const {time:t,count,hp}=state
  if(duel){time.textContent=Math.max(0,Math.ceil(c.time-t));return duel.refresh(state.fighters,c.hp)}
  if(duo){
   score.textContent=count+' / '+state.target
   if(hint.textContent!==state.hint)hint.textContent=state.hint
  }else if(platform)updateStage(state.stage)
  else{
   const exit=scene&&state.entities.find(e=>e.id===sceneGoal(c).target)
   score.textContent=avoid?Math.floor(t)+'s':exit?.enabled?(spatial?'前往':'点击')+sceneLabels(c)[sceneExit(c).kind]:progress(state)
  }
  if(levelLabel)levelLabel.textContent='第 '+state.level+' 关'
  if(life)life.textContent=hp
  const preview=state.arcade?.preview
  time.textContent=preview>0?'记牌 '+Math.ceil(preview)+'s':Math.max(0,Math.ceil(c.time-t))+'s'
 }
 function present(snapshot,dt=0,draw=true){
  if(court){
   if(snapshot.rally>state.rally){
    sound.play('racket')
    if(state.phase==='serve'&&state.server===0)onInput?.()
   }
   if(snapshot.phase==='point'&&state.phase!=='point')sound.play('pickup')
  }
  if(platform&&dt>0){
   if(snapshot.stage.number!==state.stage.number){particles=[];sound.play('stage')}
   else if(snapshot.stage.actors.some((a,i)=>a.vy<0&&state.stage.actors[i].vy>=0))sound.play('jump')
  }
  if(water&&snapshot.count>state.count&&Math.floor(snapshot.count/5)>Math.floor(state.count/5))sound.play('pickup')
  state=snapshot
  shake=Math.max(0,shake-dt)
  for(const o of state.events||[]){
   sound.play(o.bad?'hit':'pickup')
   if(reduce||hasEffects)continue
   if(o.bad)shake=.2
   for(let i=0;i<12;i++)particles.push({x:o.x,y:o.y,vx:gameRandom(-130,130),vy:gameRandom(-130,100),tt:.5,col:o.bad?'#ff4061':'#fff6a6'})
  }
  for(const o of particles){o.x+=o.vx*dt;o.y+=o.vy*dt;o.tt-=dt}
  particles=particles.filter(o=>o.tt>0)
  if(draw||state.outcome!=='running'){refresh();paint()}
  if(state.outcome!=='running')finish()
 }
 function finishWater(){
  const {level,count,time,drained,outcome}=state
  const cleared=outcome==='cleared',won=outcome==='won'
  setStatus(cleared?'cleared':'over')
  if(cleared)clearInput()
  else{test?.finish();release()}
  sound.play(cleared||won?'won':'lost')
  const title=won?'小水獭泡上温泉啦！':cleared?'第 '+level+' 关完成':drained?'水量不足':'时间到'
  const message='接到 '+count+' / '+target+' 滴水 · 用时 '+time.toFixed(1)+' 秒'
  const button=cleared?'下一关':won?'再玩一次':'重试本关'
  curtain.className='curtain dark waterResult'
  curtain.innerHTML=`<div class="result" role="status"><h2>${title}</h2><p>${message}</p></div>
   ${btn('run',icon(cleared?'arrow':'reset')+button,'btn playPrimary')}`
 }
 function settle(now){
  if(status!=='over'||!session)return
  state.feedback=session.settle(Math.max(0,(now-prev)/1000))
  prev=now;paint()
  if(state.feedback)raf=requestAnimationFrame(settle)
  else release()
 }
 function finish(){
  if(water)return finishWater()
  const {time:t,hp,count}=state,won=court?c.players===2||state.outcome==='p1':duel?state.outcome!=='draw':state.outcome==='won'
  if(timed&&!test)lastReplay=session.replay()
  // Keep both the last hit and result animation alive when finish seals the recording.
  if(test&&state.feedback)session=session.takeFeedback()
  setStatus('over');test?.finish();cancelAnimationFrame(raf);clearInput()
  if(state.feedback){prev=performance.now();raf=requestAnimationFrame(settle)}
  else release()
  sound.play(won?'won':'lost')
  curtain.className='curtain dark'
  if(duo){
   const result=won?'挑战成功！':hp<=0?'生命耗尽':'时间到'
   const next=won&&!studio&&lookup(chosen)===duoRelease&&c.level===1
   curtain.innerHTML=`<div class="result" role="status"><h2>${result}</h2><p>${duoLevels[c.level]} · 光种 ${count} / ${state.target} · 用时 ${t.toFixed(1)} 秒</p></div>
    <div class="row">${btn('run',icon('reset')+'再玩一次',next?'btn playSecondary':'btn playPrimary')}
     ${next?btn('nextDuo','第 2 关'+icon('arrow'),'btn playPrimary'):''}</div>`
   if(next)curtain.querySelector('[data-a=nextDuo]').onclick=()=>{
    // Only the built-in adventure continues. Published revisions keep their own level.
    c={...c,level:2}
    if($('#playGoal'))$('#playGoal').textContent=desc(c)
    canvas.setAttribute('aria-label',desc(c)+'。'+guide(c))
    start()
   }
   return
  }
  const adjust=studio&&guidedModes.includes(c.mode)?btn('adjust','改一项再玩','btn playSecondary'):''
  curtain.innerHTML=`<div class="result" role="status">${court?court.result(state):duel?duelResult(state):`<h2>${won?'挑战成功！':state.arcade?.playable===false?'没有相连的花了':hp<=0?'生命耗尽':'时间到'}</h2><p>${platform?`已通过 ${count} / ${target} 关 · 用时 ${Math.min(c.time,t).toFixed(1)} 秒`:avoid?`坚持了 ${Math.min(c.time,t).toFixed(1)} 秒`:`已${scene?'完成':isShooting(c)?'击中':actionVerb(c.mode)} ${count} / ${target}${pointGame(c.mode)?' 分':c.mode==='link'?' 对':''} · 用时 ${Math.min(c.time,t).toFixed(1)} 秒`}</p>`}</div>${btn('run',icon('reset')+'再玩一次','btn playPrimary')}
   ${adjust}${published?.allow?btn('remixResult','二创这个版本','btn playSecondary',chosen):''}`
  if(published)curtain.insertAdjacentHTML('beforeend',`<div class="resultActions">${favoriteButton(published)}${btn('another',icon('game',17)+'换一款','btn playSecondary')}</div>`)
 }
 // Sample the same monotonic clock for events and frames. RAF's supplied
 // timestamp can predate input already delivered during this browser turn.
 function input(device,player=1){
  if(status!=='run')return
  try{session.input({ms:performance.now()-origin,seq:++seq,player,device})}
  catch(err){pause();toast(err.message)}
 }
 const held=(a,b)=>keys.has(a)||keys.has(b)||pressed.has(a)||pressed.has(b)
 function frame(){
  if(status!=='run')return
  const now=performance.now()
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
  if(timed){
   const {state:next,hits,paused,feedback}=session.frame(now-origin)
   if(paused)return pause()
   if(next.count>state.count||next.secondaryCount>state.secondaryCount){
    if(tap||spatial)onInput?.()
    if(spatial)sound.play('pickup')
   }
   if(feedback)next.feedback=feedback
   next.events=hits
   present(next,Math.max(0,next.time-state.time),draw)
  }else if(!advance(elapsed,dt=>{
   const next=court?session.badminton(court.read()):duel?session.duel(duel.sample()):controls?controls.step(session,dt):session.step(dt,dx,dy,drag?.target??null)
   if(onInput&&(c.mode==='collect'||avoid)&&(next.player.x!==state.player.x||next.player.y!==state.player.y))onInput()
   present(next,dt,false)
   pressed.clear()
   return status==='run'
  }))return pause()
  if(!timed&&draw&&status==='run'){refresh();paint()}
  if(status==='run')raf=requestAnimationFrame(frame)
 }
 function startSession(){
  if(status==='run'||status==='destroyed')return
  if(status==='cleared'){
   advance=simulationClock()
   present(session.nextLevel())
   sound.play('start')
  }else if(status!=='pause'){
   release()
   particles=[];shake=0
   const problem=validate(c)
   if(problem){test?.finish();toast(problem);return}
   if(!timed)advance=simulationClock()
   seq=0;lastReplay=null
   const retry=water&&status==='over'&&state.outcome!=='won'
   const cfg=retry?{...c,level:state.level}:c
   try{
    const seed=rehearsal?.seed??Math.floor(Math.random()*0x100000000)
    const open=options=>test?test.open(cfg,seed,spatial?spatialAssets():null,options):
     spatial?weft.spatial(c,spatialAssets()):weft.newGame(cfg,seed,options)
    if(!hasEffects)session=open()
    else try{session=open({effects,reducedMotion:reduce})}
    catch(err){
     if(effects===undefined)throw err
     session=open({reducedMotion:reduce})
     toast('本版特效不可用，本局使用默认反馈。原设置已保留。')
    }
    if(spatial&&c.fx3d)installSpatialEffects(session,spatialSheets)
    test?.begin()
   }
   catch(err){
    // Atlas installation can fail after opening a live test. Discard the
    // incomplete run without sealing it over the last usable recording.
    if(test){test.abort();session=null}
    release()
    texture=null
    spatialSheets=[]
    setStatus('new')
    curtain.className='curtain dark'
    curtain.innerHTML='<div class="result" role="alert">'+esc(err.message)+'</div>'+btn('run','重新加载','btn playPrimary')
    return
   }
   present(session.snapshot())
   if(!session)return
   listen()
   sound.play('start')
   onStart?.()
  }
  setStatus('run')
  if(timed)session.resume()
  prev=origin=measureFrom=nextDraw=performance.now()
  drawn=0;fps.textContent='– FPS'
  curtain.className='curtain hidden'
  canvas.focus({preventScroll:true});raf=requestAnimationFrame(frame)
 }
 function start(inline=false){
  if(playSuspended()||!['new','pause','over','cleared'].includes(status))return
  sound.unlock()
  if(!inline&&design.display==='fill'&&status!=='pause')fill()
  if(!texture){loadScene(true);return}
  startSession()
 }
 function pause(){
  if(status!=='run')return
  if(timed)session.pause()
  setStatus('pause');cancelAnimationFrame(raf);clearInput()
  curtain.className='curtain dark'
  curtain.innerHTML=`<div class="result"><h2>已暂停</h2><p>${desc(c)}</p></div><div class="row">
   ${btn('run',icon('play')+'继续游戏','btn playPrimary')}
   ${btn('restart',icon('reset',17)+(water?'重试本关':'重开'),'btn playSecondary')}${studio&&playWindow.open?btn('stop','停止试玩','btn playSecondary'):''}</div>`
  if(!document.activeElement.closest('.assistant'))focus()
 }
 function point(e){
   const r=canvas.getBoundingClientRect()
   if(!r.width||!r.height)return null
   // Pointer capture keeps delivering moves in the margins outside the canvas.
   return {x:Math.max(0,Math.min(960,(e.clientX-r.left)*960/r.width)),
           y:Math.max(0,Math.min(540,(e.clientY-r.top)*540/r.height))}
 }
 function cast(){
  const next=session.cast()
  if(next.arcade.cast?.id!==state.arcade.cast?.id)onInput?.()
  present(next)
 }
 function dig(e){
  const to=point(e)
  if(!to)return
  if(!to)return
  const next=session.dig(stroke.point,to)
  stroke.point=to
  if(next.dug>state.dug)onInput?.()
  present(next,0,false)
 }
 // A winning tap can put the restart button under the same finger. Pointer
 // events already handled the hit, so suppress the synthesized touch click.
 if(c.mode==='memory'||c.mode==='mole')canvas.ontouchstart=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
   if(status!=='run'||duel||court)return
   if(c.mode==='salvage'){
    if(e.isPrimary&&e.button===0){focus();cast()}
    return
   }
   if(duo||platform){focus();return}
   const target=point(e)
   if(!target)return
   if(timed){
    if(c.mode==='link'&&(!e.isPrimary||e.button!==0))return
    if(!tap){
     if(drag)return
     canvas.setPointerCapture(e.pointerId)
     drag={id:e.pointerId,type:e.pointerType,portrait:innerHeight>=innerWidth}
    }
    input({kind:'pointer',phase:'down',...target})
    return
   }
   if(water){
    if(stroke||e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    stroke={id:e.pointerId,point:target}
    dig(e)
   }else if(tap){
    if(c.mode==='link'&&(!e.isPrimary||e.button!==0))return
    const {x,y}=target
    const next=session.tap(x,y)
    if(c.mode==='snake'||next.count>state.count){
     onInput?.()
     if(scene)next.events=[{x,y,bad:false}]
    }
    present(next)
   }
   else if(!drag){
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,type:e.pointerType,portrait:innerHeight>=innerWidth,target}
    if(c.mode==='bricks'||reef)onInput?.()
    if(c.mode==='bricks'||reef)present(session.tap(drag.target.x,drag.target.y))
   }
 }
 canvas.onpointermove=e=>{
  if(stroke?.id===e.pointerId)return dig(e)
  if(drag?.id!==e.pointerId)return
  const target=point(e)
  if(!target)return
  if(timed)input({kind:'pointer',phase:'move',...target})
  else drag.target=target
 }
 function releaseDrag(){
  endDrag()
  if(timed)input({kind:'pointer',phase:'up',x:0,y:0})
 }
 canvas.onpointerup=canvas.onlostpointercapture=e=>{
  if(stroke?.id===e.pointerId){
   if(e.type==='pointerup')dig(e)
   stroke=null
   return
  }
  if(drag?.id===e.pointerId)releaseDrag()
 }
 canvas.onpointercancel=e=>{
  if(stroke?.id===e.pointerId)stroke=null
  // The OS can cancel a drag before resize arrives during rotation.
  if(drag?.id!==e.pointerId)return
  if(drag.type==='touch')pause()
  else releaseDrag()
 }
 // A winning pointerdown can put a result button under the same finger.
 // Suppress the compatibility click for touches that ended on the canvas.
 function endTouch(e){
   if(e.cancelable&&(status==='over'||status==='pause'))e.preventDefault()
 }
 canvas.addEventListener('touchend',endTouch,{passive:false})
 const control=e=>['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.code)
 const sendKey=(e,down)=>input({kind:'key',code:e.code,down},c.mode==='duo'&&e.code.startsWith('Arrow')?2:1)
 const down=e=>{
  if($('#dialog').open)return
  if(spatial&&status==='run'&&e.code==='KeyE'){
   e.preventDefault()
   if(!e.repeat)sendKey(e,true)
   return
  }
  if(e.key==='Escape'&&playWindow.open)return // handled by the modal's cancel event
  if(e.target.matches('input,textarea,select,button')&&!e.target.closest('.duelPads'))return
  if(c.mode==='salvage'&&status==='run'&&e.code==='Space'){
   e.preventDefault()
   if(!e.repeat)cast()
   return
  }
  if((e.code==='Space'||e.key==='Escape')&&['run','pause'].includes(status)){
   e.preventDefault()
   if(!e.repeat)status==='run'?pause():start()
   return
  }
  if(water)return
  if(status==='run'&&court)return court.down(e)
  if(status==='run'&&duel)return duel.down(e)
  if(controls)return controls.keydown(e)
  if(timed&&status==='run'&&control(e)){
   e.preventDefault()
   if(!e.repeat){endDrag();sendKey(e,true)}
   return
  }
  if(status==='run'&&['w','a','s','d','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)){
   e.preventDefault();keys.add(e.key);endDrag()
   if(c.mode==='snake'||c.mode==='bricks'||reef)pressed.add(e.key)
   if((!tap&&c.mode!=='salvage')||c.mode==='snake')onInput?.()
  }
 }
 const up=e=>{
  court?.up(e);duel?.up(e);keys.delete(e.key);controls?.keyup(e)
  if(timed&&(control(e)||(spatial&&e.code==='KeyE')))sendKey(e,false)
 }
 const blur=()=>{
  startWhenReady=false
  if(status==='run')pause()
 }
 playWindow.oncancel=e=>{
  e.preventDefault()
  if(status==='run')pause()
  else exit()
 }
 window.addEventListener('resize',resize)
 const observer=new ResizeObserver(resize)
 observer.observe(canvas)
 setDesign(design)
 if(duo||platform||boardPreview(c.mode)||rehearsal)refresh()
 if(rehearsal)board.dataset.trial='yes'
 if(rehearsal?.hud)board.dataset.rehearsal='yes'
 ready();resize();paint()
 game={enter,start,pause,blur,expand,exit,setDesign,previewIntro,
  replay:()=>timed?(session?.replay()??lastReplay):null,
  showReplay(snapshot,viewer){
   if(status!=='replay'){
    cancelLoading();release();setStatus('replay')
    board.inert=true
    curtain.className='curtain hidden'
    particles=[];shake=0
    if(!texture){texture=court?badmintonCourt():new Image();if(!court)texture.src=art[duel?'neon':c.theme]}
    if(spatial)session=viewer
   }
   state=snapshot;refresh();paint()
  },
  get active(){return status==='loading'||(session!==null&&!(test&&status==='over'))},
  stop(){
   if(status==='destroyed')return
   exit();cancelLoading();release()
   state=coverState;particles=[];shake=0
   if(duo||platform||boardPreview(c.mode))refresh()
   ready();paint()
   curtain.querySelector('button').focus({preventScroll:true})
  },
  settings(){showPlayerSettings(design,sound,()=>{updateSound?.();resize()})},
  restart(){
   if(playSuspended()||['destroyed','loading','replay'].includes(status))return
   if(texture)setStatus('over')
   start(studio&&!playWindow.open)
  },
  destroy(){
   setStatus('destroyed');cancelLoading();release()
   sound.close();observer.disconnect()
   if(playWindow.open){playWindow.close();board.remove()}
   playWindow.oncancel=null
   canvas.removeEventListener('touchend',endTouch)
   canvas.ontouchstart=canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=null
   window.removeEventListener('keydown',down)
   window.removeEventListener('keyup',up)
   window.removeEventListener('blur',blur)
   window.removeEventListener('resize',resize)
  }
 }
}
