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
function badgeArt(c){
 return `<span class="decor" aria-hidden="true">${c.mode==='tap'?sprite(c.item)+sprite(c.item)+sprite(c.item):sprite(ship(c))+sprite(c.mode==='avoid'?'trap':c.item)+sprite(c.mode==='avoid'?'trap':c.item)}</span>`
}
function board(c,studio=false){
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
     x.fill(starPath);x.restore()
    }else x.fillRect(p.x,p.y,6,6)
   }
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
const starPath=new Path2D('M0 -10 L2.8 -3.5 L10 -3 L4.5 2 L6 9 L0 5 L-6 9 L-4.5 2 L-10 -3 L-2.8 -3.5 Z')
let game=null
function mountGame(c,onStart,effects){
 const canvas=$('#surface'),x=canvas.getContext('2d')
 const tap=c.mode==='tap',avoid=c.mode==='avoid'
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 const keys=new Set()
 let session=null,status='new',raf,prev,touch=null
 // The cover is decorative. Starting a game replaces it with a Rust snapshot.
 const cover=tap
  ? [[180,305],[355,157],[520,266,true],[732,193],[841,331]]
  : [[338,223,avoid],[476,173,avoid],[607,210,avoid],[716,322,true],[857,232,avoid]]
 let state={
  player:{x:200,y:267},objects:cover.map(([x,y,bad=false],seed)=>({x,y,bad,seed})),
  time:0,inv:0
 }
 function clearInput(){
  keys.clear();touch=null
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
  const {feedback}=state
  if(feedback)x.translate(feedback.offset.x,feedback.offset.y)
  x.fillStyle='#0514361c';x.fillRect(0,0,960,540)
  if(!tap){
   x.fillStyle='#fff9';for(let i=0;i<4;i++)x.fillRect(p.x-48-i*20,p.y+8+i*3,13-i*2,3)
   x.globalAlpha=inv>0&&Math.floor(inv*12)%2?.42:1
   drawSprite(ship(c),p.x,p.y,4,.05);x.globalAlpha=1
  }
  for(let o of objects)drawSprite(o.bad?'trap':c.item,o.x,o.y,tap?5:3,Math.sin(t*2+o.seed)*.09)
  drawEffects(x,feedback)
  x.restore()
 }
 function refresh(){
  const {time:t,count,hp}=state
  $('#score').textContent=avoid?Math.floor(t)+'s':`${count} / ${c.target}`
  $('#life').textContent=hp;$('#time').textContent=Math.max(0,Math.ceil(c.time-t))+'s'
 }
 function present(snapshot){
  state=snapshot
  refresh();paint()
  if(state.outcome!=='running')finish()
 }
 function settle(now){
  if(status!=='over'||!session)return
  state.feedback=session.settle(Math.max(0,(now-prev)/1000))
  prev=now;paint()
  if(state.feedback)raf=requestAnimationFrame(settle)
  else release()
 }
 function finish(){
   const {time:t,hp,count}=state,won=state.outcome==='won'
   status='over';cancelAnimationFrame(raf);clearInput()
   if(state.feedback){prev=performance.now();raf=requestAnimationFrame(settle)}
   else release()
   $('#curtain').className='curtain dark';$('#curtain').innerHTML=`<div class="result" role="status"><h2>${won?'挑战成功！':hp<=0?'生命耗尽':'时间到'}</h2><p>${avoid?`坚持了 ${Math.min(c.time,t).toFixed(1)} 秒`:`已${tap?'点亮':'收集'} ${count} / ${c.target} · 用时 ${Math.min(c.time,t).toFixed(1)} 秒`}</p></div><button class="btn white" data-a="run">${icon('reset')}再玩一次</button>`
 }
 const held=(a,b)=>keys.has(a)||keys.has(b)
 function frame(now){
  if(status!=='run')return
  const dt=Math.max(0,Math.min((now-prev)/1000,.06))
  prev=now
  const dx=held('ArrowRight','d')-held('ArrowLeft','a')
  const dy=held('ArrowDown','s')-held('ArrowUp','w')
  present(session.step(dt,dx,dy,touch))
  if(status==='run')raf=requestAnimationFrame(frame)
 }
 function start(){
  if(status==='run'||status==='destroyed')return
  if(status!=='pause'){
   release()
   const problem=validate(c)
   if(problem){toast(problem);return}
   const seed=Math.floor(Math.random()*0x100000000)
   try{session=weft.newGame(c,seed,{effects,reducedMotion:motion.matches})}
   catch(err){
    if(effects===undefined)throw err
    session=weft.newGame(c,seed,{reducedMotion:motion.matches})
    toast('本版特效不可用，本局使用默认反馈。原设置已保留。')
   }
   present(session.snapshot())
   if(!session)return
   onStart?.()
  }
  status='run';prev=performance.now()
  $('#curtain').className='curtain hidden'
  $('#board').classList.add('active')
  canvas.focus({preventScroll:true});raf=requestAnimationFrame(frame)
 }
 function pause(){
   if(status==='pause'){start();return}
   if(status!=='run')return
   status='pause';cancelAnimationFrame(raf);clearInput()
   $('#curtain').className='curtain dark'
   $('#curtain').innerHTML=`<div class="result"><h2>已暂停</h2></div><button class="btn white" data-a="run">${icon('play')}继续游戏</button>`
 }
 function point(e){
   const r=canvas.getBoundingClientRect()
   return {x:(e.clientX-r.left)*960/r.width,y:(e.clientY-r.top)*540/r.height}
 }
 canvas.onpointerdown=e=>{
   if(status!=='run')return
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
   if(status==='run'&&['w','a','s','d','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();keys.add(e.key);touch=null}
 }
 const up=e=>keys.delete(e.key)
 const blur=()=>{if(status==='run')pause()}
 window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur)
 document.addEventListener('visibilitychange',blur)
 paint()
 game={start,pause,blur,
  restart(){
   if(status==='destroyed')return
   status='over';start()
  },
  destroy(){
   status='destroyed';release()
   canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null
   window.removeEventListener('keydown',down)
   window.removeEventListener('keyup',up)
   window.removeEventListener('blur',blur)
   document.removeEventListener('visibilitychange',blur)
  }
 }
}
