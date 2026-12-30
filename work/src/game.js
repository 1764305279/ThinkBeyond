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
 return `<span class="decor" aria-hidden="true">${c.mode==='tap'?sprite(c.item)+sprite(c.item)+sprite(c.item):sprite(ship(c))+sprite(c.mode==='avoid'?'trap':c.item)+sprite(c.mode==='avoid'?'trap':c.item)}</span>`
}
function board(c,studio=false){
 if(c.mode==='bubble')return bubbleBoard(c)
 if(c.mode==='chop')return fishBoard(c)
 if(isPlatform(c.mode))return platformBoard(c,studio)
 return `<div class="board" id="board" style="background-image:url(${art[c.theme]})">
 <canvas width="960" height="540" id="surface" aria-label="${esc(desc(c))}。${guide(c)}" tabindex="0"></canvas>
 <div class="hud">
 <div class="leftHud"><span class="score">${sprite(c.mode==='avoid'?'trap':c.item)}<b id="score">${c.mode==='avoid'?'0':'0 / '+c.target}</b></span>
 <span class="health">${icon('heart',17)}<b id="life">${c.lives}</b></span></div>
 <div class="time">${icon('clock',16)}<b id="time">${c.time}s</b></div>
 <button class="pause" data-a="pause" title="暂停或继续" aria-label="暂停或继续">${icon('pause',18)}</button>
 </div>
 <div class="curtain" id="curtain"><div class="result"></div><button data-a="run" class="btn big white">${icon('play',19)}${studio?'开始试玩':'开始游戏'}</button></div>
 </div>`
}
let game=null
function mountGame(c,onStart){
 if(c.mode==='bubble'){game=mountBubble(c,onStart);return}
 if(c.mode==='chop'){game=mountFish(c,onStart);return}
 const canvas=$('#surface'),x=canvas.getContext('2d')
 const tap=c.mode==='tap',avoid=c.mode==='avoid'
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const rand=(a,b)=>a+Math.random()*(b-a)
 const keys=new Set()
 let session=null,status='new',raf,prev,touch=null
 let particles=[],shake=0
 const platform=isPlatform(c.mode)
 const focus=()=>canvas.focus({preventScroll:true})
 const controls=platform?platformControls(c,()=>status==='run',focus):null
 const audio=platform?platformSound(focus):null
 const updateStage=platform?platformHud(c):null
 // The cover is decorative. Starting a game replaces it with a Rust snapshot.
 const cover=tap
  ? [[180,305],[355,157],[520,266,true],[732,193],[841,331]]
  : [[338,223,avoid],[476,173,avoid],[607,210,avoid],[716,322,true],[857,232,avoid]]
 let state=platform?platformPreview(c):{
  player:{x:200,y:267},objects:cover.map(([x,y,bad=false],seed)=>({x,y,bad,seed})),
  time:0,inv:0
 }
 function clearInput(){
  keys.clear();touch=null
  controls?.clear()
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
  x.clearRect(0,0,960,540);x.save()
  if(!reduce&&shake>0)x.translate(rand(-5,5),rand(-4,4))
  if(platform)drawPlatform(x,c,state,reduce,drawSprite)
  else{
   x.fillStyle='#0514361c';x.fillRect(0,0,960,540)
   if(!tap){
    x.fillStyle='#fff9';for(let i=0;i<4;i++)x.fillRect(p.x-48-i*20,p.y+8+i*3,13-i*2,3)
    x.globalAlpha=inv>0&&Math.floor(inv*12)%2?.42:1
    drawSprite(ship(c),p.x,p.y,4,.05);x.globalAlpha=1
   }
   for(let o of objects)drawSprite(o.bad?'trap':c.item,o.x,o.y,tap?5:3,Math.sin(t*2+o.seed)*.09)
  }
  for(let o of particles){x.globalAlpha=o.tt*2;x.fillStyle=o.col;x.fillRect(o.x,o.y,6,6)}
  x.restore()
 }
 function refresh(){
  const {time:t,count,hp}=state
  if(platform)updateStage(state.stage)
  else $('#score').textContent=avoid?Math.floor(t)+'s':`${count} / ${c.target}`
  const life=$('#life'),clock=$('#time'),remaining=Math.max(0,Math.ceil(c.time-t))+'s'
  if(life.textContent!==String(hp))life.textContent=hp
  if(clock.textContent!==remaining)clock.textContent=remaining
 }
 function present(snapshot,dt=0){
  if(dt>0)audio?.play(state,snapshot)
  if(platform&&snapshot.stage.number!==state.stage.number)particles=[]
  state=snapshot
  shake=Math.max(0,shake-dt)
  if(!reduce){
   for(const o of state.events){
    if(o.bad)shake=.2
    for(let i=0;i<12;i++)particles.push({x:o.x,y:o.y,vx:rand(-130,130),vy:rand(-130,100),tt:.5,col:o.bad?'#ff4061':'#fff6a6'})
   }
   for(const o of particles){o.x+=o.vx*dt;o.y+=o.vy*dt;o.tt-=dt}
   particles=particles.filter(o=>o.tt>0)
  }
  refresh();paint()
  if(state.outcome!=='running')finish()
 }
 function finish(){
   const {time:t,hp,count}=state,won=state.outcome==='won'
   status='over';release()
   $('#board').classList.remove('active')
   const elapsed=Math.min(c.time,t).toFixed(1)
   const result=platform?`已通过 ${count} / ${c.target} 关 · 用时 ${elapsed} 秒`:
    avoid?`坚持了 ${elapsed} 秒`:`已${tap?'点亮':'收集'} ${count} / ${c.target} · 用时 ${elapsed} 秒`
   $('#curtain').className='curtain dark';$('#curtain').innerHTML=`<div class="result" role="status"><h2>${won?'挑战成功！':hp<=0?'生命耗尽':'时间到'}</h2><p>${result}</p></div><button class="btn white" data-a="run">${icon('reset')}再玩一次</button>`
 }
 const held=(a,b)=>keys.has(a)||keys.has(b)
 function frame(now){
  if(status!=='run')return
  const dt=Math.max(0,Math.min((now-prev)/1000,.06))
  prev=now
  const dx=held('ArrowRight','d')-held('ArrowLeft','a')
  const dy=held('ArrowDown','s')-held('ArrowUp','w')
  present(controls?controls.step(session,dt):session.step(dt,dx,dy,touch),dt)
  if(status==='run')raf=requestAnimationFrame(frame)
 }
 function start(){
  if(status==='run'||status==='destroyed')return
  if(status!=='pause'){
   release()
   particles=[];shake=0
   const problem=validate(c)
   if(problem){toast(problem);return}
   session=weft.newGame(c,Math.floor(Math.random()*0x100000000))
   present(session.snapshot())
   if(!session)return
   onStart?.()
  }
  audio?.unlock()
  status='run';prev=performance.now()
  $('#curtain').className='curtain hidden'
  $('#board').classList.add('active')
  focus();raf=requestAnimationFrame(frame)
 }
 function pause(){
   if(status==='pause'){start();return}
   if(status!=='run')return
   status='pause';cancelAnimationFrame(raf);clearInput();focus()
   $('#curtain').className='curtain dark'
   $('#curtain').innerHTML=`<div class="result"><h2>已暂停</h2></div><button class="btn white" data-a="run">${icon('play')}继续游戏</button>`
 }
 function point(e){
   const r=canvas.getBoundingClientRect()
   return {x:(e.clientX-r.left)*960/r.width,y:(e.clientY-r.top)*540/r.height}
 }
 canvas.onpointerdown=e=>{
   if(status!=='run')return
   if(platform){focus();return}
   if(tap){
    const {x,y}=point(e)
    present(session.tap(x,y))
   }
   else{canvas.setPointerCapture(e.pointerId);touch=point(e)}
 }
 canvas.onpointermove=e=>{if(touch&&!tap)touch=point(e)}
 canvas.onpointerup=canvas.onpointercancel=()=>{touch=null}
 const down=e=>{
   if(e.target.matches('input,textarea,select,button')||$('#dialog').open)return
   if((e.code==='Space'||e.key==='Escape')&&['run','pause'].includes(status)){e.preventDefault();if(!e.repeat)pause();return}
   if(platform)return controls.keydown(e)
   if(status==='run'&&['w','a','s','d','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();keys.add(e.key);touch=null}
 }
 const up=e=>{keys.delete(e.key);controls?.keyup(e)}
 const blur=()=>{if(status==='run')pause()}
 window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur)
 document.addEventListener('visibilitychange',blur)
 if(platform)refresh()
 paint()
 game={start,pause,blur,
  restart(){
   if(status==='destroyed')return
   status='over';start()
  },
  destroy(){
   status='destroyed';release()
   audio?.destroy()
   canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null
   window.removeEventListener('keydown',down)
   window.removeEventListener('keyup',up)
   window.removeEventListener('blur',blur)
   document.removeEventListener('visibilitychange',blur)
  }
 }
}
