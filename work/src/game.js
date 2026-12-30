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
let game=null
function mountGame(c,onStart){
 const canvas=$('#surface'),x=canvas.getContext('2d')
 let objects=[],p,particles=[],status='new',t,count,hp,keys=new Set(),touch=null,nextGood,nextBad,raf,prev,inv,shake=0
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const clamp=(n,l,h)=>Math.max(l,Math.min(h,n)),rand=(a,b)=>a+Math.random()*(b-a)
 const tap=c.mode==='tap',avoid=c.mode==='avoid',v=[0,150,205,270][c.speed]
 const red='#ff4061',gold='#fff6a6'
 const obj=(a,b,bad=false)=>({x:a,y:b,base:b,bad,seed:Math.random()*6,ttl:tap?3.7:9,vy:rand(-27,27)})
 function reset(){
  p={x:200,y:267};hp=c.lives;count=0;t=0;inv=0;shake=0;keys.clear();touch=null
  particles=[];objects=[];nextGood=.1;nextBad=1.3
 }
 function hit(a,b,r){return (a.x-b.x)**2+(a.y-b.y)**2<r*r}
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
  x.clearRect(0,0,960,540);x.save()
  if(!reduce&&shake>0)x.translate(rand(-5,5),rand(-4,4))
  x.fillStyle='#0514361c';x.fillRect(0,0,960,540)
  if(!tap){
   x.fillStyle='#fff9';for(let i=0;i<4;i++)x.fillRect(p.x-48-i*20,p.y+8+i*3,13-i*2,3)
   x.globalAlpha=inv>0&&Math.floor(inv*12)%2?.42:1
   drawSprite(ship(c),p.x,p.y,4,.05);x.globalAlpha=1
  }
  for(let o of objects)drawSprite(o.bad?'trap':c.item,o.x,o.y,tap?5:o.bad?3:3,Math.sin(t*2+o.seed)*.09)
  for(let o of particles){x.globalAlpha=o.tt*2;x.fillStyle=o.col;x.fillRect(o.x,o.y,6,6)}
  x.restore()
 }
 function refresh(){
  $('#score').textContent=avoid?Math.floor(t)+'s':`${count} / ${c.target}`
  $('#life').textContent=hp;$('#time').textContent=Math.max(0,Math.ceil(c.time-t))+'s'
 }
 function effect(o){
   if(o.bad&&inv>0)return
   o.gone=true
   if(o.bad){hp--;inv=1.1;shake=.2}
   else count++
   for(let i=0;i<12&&!reduce;i++)particles.push({x:o.x,y:o.y,vx:rand(-130,130),vy:rand(-130,100),tt:.5,col:o.bad?red:gold})
   refresh()
   if(hp<=0)finish(false)
   else if(!avoid&&count>=c.target)finish(true)
 }
 function finish(won){
   status='over';cancelAnimationFrame(raf);touch=null;keys.clear()
   $('#curtain').className='curtain dark';$('#curtain').innerHTML=`<div class="result" role="status"><h2>${won?'挑战成功！':hp<=0?'生命耗尽':'时间到'}</h2><p>${avoid?`坚持了 ${Math.min(c.time,t).toFixed(1)} 秒`:`已${tap?'点亮':'收集'} ${count} / ${c.target} · 用时 ${Math.min(c.time,t).toFixed(1)} 秒`}</p></div><button class="btn white" data-a="run">${icon('reset')}再玩一次</button>`
 }
 function spawn(bad){
   let o
   for(let i=0;i<14;i++){
    o=obj(tap?rand(64,896):990,rand(100,470),bad)
    if(!objects.some(a=>hit(a,o,tap?118:90)))break
   }
   if(!objects.some(a=>hit(a,o,tap?76:60)))objects.push(o)
 }
 function frame(now){
  if(status!=='run')return
  const dt=clamp((now-prev)/1000,0,.06);prev=now;t+=dt
  inv-=dt;shake-=dt
  if(!tap){
   if(touch){
    const f=1-Math.exp(-14*dt);p.x+=(touch.x-p.x)*f;p.y+=(touch.y-p.y)*f
   }
   const held=(a,b)=>keys.has(a)||keys.has(b)
   p.x+=dt*440*(held('ArrowRight','d')-held('ArrowLeft','a'))
   p.y+=dt*440*(held('ArrowDown','s')-held('ArrowUp','w'))
   p.x=clamp(p.x,45,915);p.y=clamp(p.y,57,505)
  }
  if(!avoid&&t>=nextGood){spawn(false);nextGood=t+(tap?.62:Math.min(1.15,(c.time-3)/(c.target*1.5)))}
  if(t>=nextBad){spawn(true);nextBad=t+(avoid?1.05-c.speed*.15:tap?1.9:2.3-c.speed*.21)}
  for(let o of objects){
   if(tap){o.y=o.base+Math.sin(o.seed+t*c.speed)*19;o.ttl-=dt}
   else{
    o.x-=v*dt;o.y=o.base+Math.sin(o.seed+t*2)*16
    if(hit(o,p,o.bad?31:44))effect(o)
   }
   if(status!=='run')break
  }
  objects=objects.filter(o=>!o.gone&&o.x>-40&&o.ttl>0)
  for(let o of particles){o.x+=o.vx*dt;o.y+=o.vy*dt;o.tt-=dt}
  particles=particles.filter(o=>o.tt>0)
  refresh();paint()
  if(status!=='run')return
  if(t>=c.time){finish(avoid);return}
  raf=requestAnimationFrame(frame)
 }
 function start(){
  if(status==='run')return
  if(status!=='pause'){
    reset()
    if(!tap)objects.push(obj(485,250,avoid),obj(780,145,avoid),obj(930,370,true))
    else objects.push(obj(290,280),obj(720,177),obj(456,368,true))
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
   status='pause';cancelAnimationFrame(raf);keys.clear();touch=null
   $('#curtain').className='curtain dark'
   $('#curtain').innerHTML=`<div class="result"><h2>已暂停</h2></div><button class="btn white" data-a="run">${icon('play')}继续游戏</button>`
 }
 function point(e){
   const r=canvas.getBoundingClientRect()
   return {x:(e.clientX-r.left)*960/r.width,y:(e.clientY-r.top)*540/r.height}
 }
 canvas.onpointerdown=e=>{
   if(status!=='run')return
   if(tap){const o=objects.filter(o=>!o.gone&&hit(o,point(e),45)).sort((a,b)=>a.bad-b.bad)[0];if(o)effect(o)}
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
 reset()
 objects=tap?[obj(180,305),obj(355,157),obj(520,266,true),obj(732,193),obj(841,331)]:[obj(338,223,avoid),obj(476,173,avoid),obj(607,210,avoid),obj(716,322,true),obj(857,232,avoid)]
 paint()
 game={start,pause,blur,restart(){status='over';cancelAnimationFrame(raf);start()},destroy(){cancelAnimationFrame(raf);window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',blur)}}
}
