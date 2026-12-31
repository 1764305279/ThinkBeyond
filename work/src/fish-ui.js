// Shared by the tiny offline page and by the editor/player.
const fishIcons={
 clock:`<g transform="rotate(-13 25 25)" stroke="#172f3c" stroke-width="3">
  <path d="M22 10V3H32V10M7 16L3 10L9 6L14 11M42 18L48 12L43 8L38 12" fill="#ffb733"/>
  <circle cx="25" cy="28" r="20" fill="#ff5726"/><circle cx="25" cy="28" r="15" fill="#fffee4" stroke-width="2"/>
  <path d="M25 17V28L34 30M15 28H13M25 39V41" fill="none"/><circle cx="25" cy="28" r="2"/>
 </g>`,
 goal:`<g stroke="#172f3c" stroke-width="3"><circle cx="24" cy="27" r="21" fill="#f04b32"/>
  <circle cx="24" cy="27" r="15" fill="#fffbe4" stroke-width="1.8"/><circle cx="24" cy="27" r="9" fill="#f04b32" stroke-width="1.8"/>
  <circle cx="24" cy="27" r="3" fill="#fff3bc" stroke="none"/>
  <path d="M25 26L42 9M36 15V8L43 1V9H50L43 16Z" fill="#ffcb19"/>
 </g>`,
 sound:'<path d="M5 19H14L26 9V43L14 33H5Z" fill="currentColor"/><path d="M34 17Q42 26 34 35M40 9Q54 26 40 43"/>',
 mute:'<path d="M5 19H14L26 9V43L14 33H5Z" fill="currentColor"/><path d="M34 20L46 32M34 32L46 20"/>',
 pause:'<path d="M14 11H20V41H14ZM32 11H38V41H32Z" fill="currentColor"/>',
 play:'<path d="M15 9L42 26L15 43Z" fill="currentColor"/>',
 full:'<path d="M8 21V9H20M32 9H44V21M8 31V43H20M32 43H44V31"/>',
 exit:'<path d="M8 21H20V9M32 9V21H44M8 31H20V43M32 43V31H44"/>',
 tap:'<path d="M4 17H1M10 9L6 5M19 6V1M28 9L34 4M32 17H38"/><path d="M15 32V16C15 10 23 10 23 16V25Q28 20 31 26Q37 22 39 29Q46 27 46 36L43 48H19L6 32Q3 23 15 32Z" fill="white" stroke="#902b16" stroke-width="2.6"/>'
}
const fishIcon=key=>`<svg aria-hidden="true" viewBox="0 0 52 52" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none">${fishIcons[key]}</svg>`
const fishTitle='这鱼会躲！'
function fishBoard(c){
 const control=(key,title)=>`<button type="button" data-fish="${key}" aria-label="${title}" title="${title}">${fishIcon(key)}</button>`
 return `<div class="board fishBoard" id="board">
  <canvas class="fishKitchen" aria-hidden="true"></canvas>
  <canvas id="surface" tabindex="0" aria-label="点击鱼身落刀，${c.time} 秒内命中 ${c.target} 刀。方向键瞄准，回车落刀，空格暂停。"></canvas>
  <div class="fishHud">
   <div class="fishLogo" aria-label="${fishTitle}">${[...'这鱼会躲!'].map(s=>'<span>'+s+'</span>').join('')}</div>
   <div class="fishMeters">
    <div class="fishMeter fishClock">${fishIcon('clock')}<b id="time">${c.time}</b><strong>秒</strong></div>
    <div class="fishMeter fishGoal">${fishIcon('goal')}<small>命中</small><b id="score">0</b><strong>/ ${c.target}</strong></div>
   </div>
   <div class="fishTools">${control('sound','关闭音效')}${control('full','全屏')}${control('pause','暂停')}</div>
  </div>
  <div class="fishFoot">
   <button type="button" class="fishGo">${fishIcon('tap')}点击鱼身落刀</button>
   <div class="fishStats" hidden>连击 <b id="fishCombo">0</b><i></i>命中率 <b id="fishRate">—</b></div>
  </div>
  <div class="fishOverlay" hidden><div class="fishReport" role="status"></div></div>
 </div>`
}

let fishMuted=false
function fishSound(){
 let audio,noise
 function unlock(){
  if(fishMuted)return
  try{
   if(!audio){
    audio=new AudioContext()
    noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*.24),audio.sampleRate)
    const data=noise.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
   }
   if(audio.state==='suspended')audio.resume().catch(()=>{})
  }catch{/* Sound is optional on local files. */}
 }
 function play(effect){
  if(fishMuted||audio?.state!=='running')return
  const t=audio.currentTime
  function sound(from,to,duration,volume,hiss=false){
   const node=hiss?audio.createBufferSource():audio.createOscillator()
   const gain=audio.createGain()
   const source=hiss?audio.createBiquadFilter():node
   if(hiss){node.buffer=noise;source.type='bandpass';node.connect(source)}
   source.frequency.setValueAtTime(from,t)
   source.frequency.exponentialRampToValueAtTime(to,t+duration)
   gain.gain.setValueAtTime(.001,t)
   gain.gain.exponentialRampToValueAtTime(volume,t+.009)
   gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
   source.connect(gain).connect(audio.destination)
   node.start(t);node.stop(t+duration)
  }
  if(effect==='swing')sound(2900,230,.145,.14,true)
  if(effect==='miss'||effect==='hit'){
   sound(240,65,.18,.32);sound(980,180,.1,.23,true)
   if(effect==='hit'){sound(550,1270,.14,.1);sound(1500,3000,.18,.18,true)}
  }
  if(effect==='jump')sound(210,560,.19,.052)
  if(effect==='win')sound(420,1700,.36,.14)
  if(effect==='lost')sound(215,60,.46,.095)
 }
 return {play,unlock,stop(){audio?.close().catch(()=>{});audio=null}}
}

function fishEffects(ctx,swings,fish,now,reduce){
 const {ink,oval,path,group,sparkle}=fishBrush(ctx)
 for(const {x,y,bad,at,combo} of swings){
  const age=now-at
  if(age<0||age>.62)continue
  ctx.save()
  ctx.globalAlpha=Math.min(1,(.62-age)*5)
  if(!reduce&&age<.35){
   const k=age/.35
   ctx.save();ctx.globalAlpha=1-k
   oval(x,y,10+k*47,4+k*21,null,bad?'#713514':'#fffff7',4)
   for(let i=0;i<10;i++){
    const u=Math.cos(i*2.4),v=Math.sin(i*2.4)
    const a=x+u*(19+k*58),b=y+v*(22+k*50)-k*47+45*k*k
    if(i%3&&!bad)oval(a,b,5,10,'#b1faff','#fff',1.8,i)
    else sparkle(a,b,9,bad?'#f4b558':'#fff33a')
   }
   ctx.restore()
  }
  if(age<.14){
   const k=age/.14
   ctx.save();ctx.globalAlpha=(1-k*k)*.98
   fishCleaver(ctx,x,y-k*17,-.03-k*.14,.79,now)
   ctx.restore()
  }
  const size=bad?22:30
  const label=bad?'躲开了！':combo>1?combo+' 连击！':'+1'
  group(x,y-40-(reduce?0:age*105),-.14,reduce?1:1+.18*Math.sin(Math.min(1,age*8)*Math.PI),()=>{
   ctx.font='1000 '+size+'px "Microsoft YaHei",sans-serif';ctx.textAlign='center'
   ctx.lineWidth=6;ctx.strokeStyle=ink;ctx.fillStyle=bad?'#fff':'#ffec46'
   ctx.strokeText(label,0,0);ctx.fillText(label,0,0)
  })
  ctx.restore()
 }
 for(const {point:{x,y},at,fall} of fish.blades){
  const p=1-Math.max(0,(at-now)/fall)
  oval(x,y,19,8,null,'#fffbe5',3)
  oval(x,y,5,3,'#ff5624')
  const dy=(1-p*p)*(reduce?35:128)
  group(x,y-dy,-.15,.9,()=>{
   if(!reduce)path('M-40 -18L-54 -125L-44 -93L-22 -12 M12 -7L16 -140L27 -17','#ffffff9e')
  })
  fishCleaver(ctx,x,y-dy,-.43*(1-p),.79,now)
 }
}

function mountFish(c,onStart,onInput,test=null,onMode=null){
 const root=document.querySelector('.fishBoard')
 const find=s=>root.querySelector(s)
 const canvas=find('#surface'),ctx=canvas.getContext('2d'),kitchen=find('.fishKitchen')
 const go=find('.fishGo'),stats=find('.fishStats'),panel=find('.fishOverlay')
 const speaker=find('[data-fish=sound]'),pauseBtn=find('[data-fish=pause]'),full=find('[data-fish=full]')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const audio=fishSound(),listeners=new AbortController(),options={signal:listeners.signal}
 let advance
 let mode='ready',last=0,frameId,view,session,state,swings=[],idle=0,ending=0,aim=null
 const focus=()=>canvas.focus({preventScroll:true})
 const rate=()=>state.count+state.fish.misses?Math.round(100*state.count/(state.count+state.fish.misses))+'%':'—'
 const update=(s,v)=>{const e=find(s);if(e.textContent!==String(v))e.textContent=v}
 function sync(){
  const seconds=Math.max(0,Math.ceil(c.time-state.time))
  update('#time',seconds);update('#score',state.count)
  update('#fishCombo',state.fish.combo);update('#fishRate',rate())
  find('.fishClock').classList.toggle('urgent',seconds<=5)
 }
 function resize(){
  const w=root.clientWidth,h=root.clientHeight
  if(!w||!h)return
  const scale=Math.min(h/540,w/(w/h>=1.2?890:724))
  view={w:w/scale,h:h/scale,scale}
  root.style.fontSize=(16*scale)+'px'
  const pixel=Math.min(devicePixelRatio||1,2.5,3200/w,3000/h)
  for(const el of [kitchen,canvas]){
   el.width=Math.round(w*pixel);el.height=Math.round(h*pixel)
   const x=el.getContext('2d')
   x.translate(el.width/2,el.height/2);x.scale(pixel*scale,pixel*scale);x.translate(-480,-270)
  }
  fishKitchen(kitchen.getContext('2d'),view,c.theme)
  paint()
 }
 function paint(){
  if(!view||!state)return
  const {w,h}=view,fish=state.fish,t=state.time+idle+ending
  const ready=mode==='ready'
  const pointer=aim||{x:628,y:188}
  ctx.clearRect(479-w/2,269-h/2,w+2,h+2)
  ctx.save()
  const time=state.time+ending
  const age=time-(swings.findLast(s=>!s.bad)?.at??-1)
  if(age<.13&&!reduced)ctx.translate(Math.sin(age*140)*3,Math.cos(age*91)*3)
  if(state.outcome==='won'&&ending>=.12)serveFish(ctx,fish,reduced?1:ending-.12)
  else drawFish(ctx,fish,t,pointer,Math.max(0,1-age/.22))
  const {path,group,sparkle,oval,ink}=fishBrush(ctx)
  if(ready){
   const bob=reduced?0:Math.sin(t*2.6)*5
   const y=188+bob-(h>800?25:0)
   fishCleaver(ctx,w<800?591:623,y,-.23+bob*.006,w<800?1.14:1.04,t)
   group(262,231+bob*.6,-.16,1,()=>{
    path('M-1 0Q-36 -13 -22 -21Q-13 -27 -1 0 M-3 12Q-38 18 -32 4Q-29 -5 -3 12','#c0ffff','#1f5161',2.4)
    oval(-11,-36,4,7,'#edffff',ink,1.7,-.35)
   })
   sparkle(707,270,7+bob*.45,'#fffdd8')
   sparkle(682,363,5-bob*.52)
  }
  if(aim&&(ready||mode==='run')&&!fish.blades.length){
   group(aim.x,aim.y,0,1,()=>{
    oval(0,0,15,15,null,'#122c448c',4);oval(0,0,15,15,null,'#fff',2)
    path('M0 -21V-10 M0 21V10 M-21 0H-10 M21 0H10',null,'#fff',2.5)
    oval(0,0,3,3,'#f33',ink,1.5)
   })
  }
  fishEffects(ctx,swings,fish,time,reduced)
  ctx.restore()
 }
 function tick(now){
  if(!['ready','run','ending'].includes(mode))return
  const elapsed=(now-last)/1000,dt=Math.max(0,Math.min(elapsed,.06));last=now
  if(mode==='ready'){
   idle+=dt
  }else if(mode==='ending'){
   ending+=dt
   const duration=state.outcome==='won'&&!reduced ? .79 : .46
   if(ending>=duration){paint();report();return}
  }else{
   const step=seconds=>{
    const before=state.fish.action
    state=session.step(seconds,0,0,null)
    if(state.fish.action==='jump'&&before!=='jump')audio.play('jump')
    for(const hit of state.events){
     audio.play(hit.bad?'miss':'hit')
     swings.push({...hit,at:state.time,combo:state.fish.combo})
    }
    return state.outcome==='running'
   }
   if(!test)step(dt)
   else if(!advance(elapsed,step))return pause()
   swings=swings.filter(s=>state.time-s.at<.64)
   sync()
   if(state.outcome!=='running'){
    mode='ending';test?.finish();session.free();session=null;pauseBtn.disabled=true
   }
  }
  paint()
  if(mode!=='ready'||!reduced)frameId=requestAnimationFrame(tick)
 }
 function animate(){
  cancelAnimationFrame(frameId);last=performance.now();frameId=requestAnimationFrame(tick)
 }
 function reset(){
  if(test?.locked())test.finish()
  session?.free()
  const seed=Math.floor(Math.random()*0x100000000)
  session=test?test.open(c,seed):weft.newGame(c,seed)
  if(test)advance=simulationClock()
  state=session.snapshot()
  mode='ready';onMode?.('new');swings=[];idle=ending=0;aim=null
  go.hidden=false;stats.hidden=true;panel.hidden=true;pauseBtn.disabled=false
  panel.classList.remove('served')
  setIcon(pauseBtn,'pause','暂停')
  sync();paint();animate()
 }
 function start(){
  if(mode==='pause'){resume();return}
  if(mode==='over')reset()
  if(mode!=='ready')return
  test?.begin()
  audio.unlock();mode='run';onMode?.('run');go.hidden=true;stats.hidden=false
  root.classList.add('active');focus();animate();onStart?.()
 }
 function strike(pt){
  if(mode==='ready')start()
  if(mode!=='run')return
  onInput?.()
  aim=pt
  state=session.tap(pt.x,pt.y)
  audio.play('swing')
  paint()
 }
 function setIcon(button,key,label){
  button.innerHTML=fishIcon(key)
  button.title=label;button.setAttribute('aria-label',label)
 }
 function report(){
  const paused=mode==='pause',won=state.outcome==='won'
  if(!paused){mode='over';onMode?.('over');stats.hidden=true;audio.play(won?'win':'lost')}
  root.classList.remove('active')
  panel.hidden=false
  panel.classList.toggle('served',won)
  const title=paused?'已暂停':won?'刀法了得！':'时间到！'
  const score=paused?`还差 <b>${c.target-state.count}</b> 刀 · 剩余 <b>${Math.ceil(c.time-state.time)}</b> 秒`:
   `命中 <b>${state.count} / ${c.target}</b> 刀 · 用时 <b>${state.time.toFixed(1)}</b> 秒`
  find('.fishReport').innerHTML=`<h2>${title}</h2><div class="fishTotals"><p>${score}</p>
   <p>最高连击 <b>${state.fish.best}</b> · 命中率 <b>${rate()}</b></p></div>
   <button class="fishAgain" type="button">${paused?'继续游戏':'再玩一次'}</button>
   ${paused?'<button class="fishReset" type="button">重新开始</button>':''}`
  find('.fishAgain').onclick=paused?resume:restart
  if(paused)find('.fishReset').onclick=restart
  if(document.hasFocus())find('.fishAgain').focus({preventScroll:true})
 }
 function pause(){
  if(mode==='pause'){resume();return}
  if(mode!=='run'&&mode!=='ready')return
  cancelAnimationFrame(frameId)
  mode='pause';onMode?.('pause');setIcon(pauseBtn,'play','继续游戏');report()
 }
 function resume(){
  if(mode!=='pause')return
  if(!go.hidden){reset();focus();return}
  mode='run';onMode?.('run');panel.hidden=true;root.classList.add('active');setIcon(pauseBtn,'pause','暂停')
  audio.unlock();focus();animate()
 }
 function restart(){root.classList.remove('active');reset();focus()}
 function blur(){if(mode==='run')pause()}
 function point(e){
  const r=canvas.getBoundingClientRect()
  return {x:480+(e.clientX-r.left-r.width/2)/view.scale,y:270+(e.clientY-r.top-r.height/2)/view.scale}
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||!view)return
  e.preventDefault();strike(point(e))
 }
 canvas.onpointermove=e=>{if(view&&e.pointerType==='mouse')aim=point(e)}
 canvas.onpointerleave=()=>{aim=null}
 go.onclick=()=>strike({x:480,y:283})
 pauseBtn.onclick=pause
 function showSound(){
  setIcon(speaker,fishMuted?'mute':'sound',fishMuted?'开启音效':'关闭音效')
  speaker.setAttribute('aria-pressed',String(!fishMuted))
 }
 speaker.onclick=()=>{
  fishMuted=!fishMuted;showSound()
  if(fishMuted)audio.stop()
  else{audio.unlock();audio.play('hit')}
  focus()
 }
 function showFull(){
  const active=document.fullscreenElement===root||root.classList.contains('expanded')
  setIcon(full,active?'exit':'full',active?'退出全屏':'全屏')
 }
 async function toggleFull(){
  if(root.classList.contains('expanded'))root.classList.remove('expanded')
  else if(document.fullscreenElement===root)await document.exitFullscreen()
  else try{await root.requestFullscreen()}catch{root.classList.add('expanded')}
  showFull();focus()
 }
 full.onclick=toggleFull
 document.addEventListener('fullscreenchange',showFull,options)
 window.addEventListener('blur',blur,options)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)blur()},options)
 window.addEventListener('keydown',e=>{
  if(e.target.matches('input,textarea,select')||document.querySelector('dialog[open]'))return
  if(e.target.matches('button')&&!(mode==='pause'&&root.contains(e.target)))return
  if(e.key==='Escape'&&root.classList.contains('expanded')){
   root.classList.remove('expanded');showFull();return
  }
  if((e.code==='Space'||e.key==='Escape')&&mode!=='over'){
   e.preventDefault();if(!e.repeat)pause();return
  }
  if(e.target.matches('button')||!['ready','run'].includes(mode))return
  if(e.key==='Enter'){e.preventDefault();if(!e.repeat)strike(aim||{x:480,y:283});return}
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(!dir)return
  e.preventDefault();aim??={x:480,y:283}
  aim={x:Math.max(145,Math.min(815,aim.x+24*dir[0])),y:Math.max(75,Math.min(460,aim.y+24*dir[1]))}
  paint()
 },options)
 const observer=new ResizeObserver(resize)
 showSound();reset();resize();observer.observe(root)
 return {start,pause,restart,blur,toggleFull,
 get active(){return mode==='run'||mode==='pause'},
 showReplay(snapshot){
  cancelAnimationFrame(frameId)
  mode='replay';root.inert=true;go.hidden=panel.hidden=true;stats.hidden=false
  aim=null;swings=[];idle=ending=0
  state=snapshot;sync();paint()
 },destroy(){
  mode='destroyed';cancelAnimationFrame(frameId);observer.disconnect();listeners.abort()
  audio.stop();session?.free();session=null
 }}
}
