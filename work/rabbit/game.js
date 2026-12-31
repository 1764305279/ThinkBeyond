const by = id=>document.getElementById(id)
const names = ['薯条蹦迪厅','汽水发射站','甜圈大乱斗']
const looks = ['微辣显眼包','溏心打工兔','香菜战神']
const tips = {'^':'↑ 跳过矮栏','-':'↑ 跳过滚杆','v':'↓ 滑铲过门','#':'↔ 换条道','=':'踩绿垫起飞','~':'避开横冲拳套'}
const shouts = ['','萝卜超频！','谁偷袭我！','兔子起飞！']
const storageKey = 'ThinkBeyond.rabbitParty.v1'
const icons = (id,n,max=3)=>Array.from({length:max},(_,i)=>'<svg class="'+(i<n?'':'empty')+'"><use href="#'+id+'"/></svg>').join('')
const stars = (n,big=false)=>'<span class="stars'+(big?' big':'')+'" aria-label="'+n+' 星">'+icons('star',n)+'</span>'
const levelName=i=>'第 '+(i+1)+' 关　'+names[i]
let settings={}
try {settings=JSON.parse(localStorage.getItem(storageKey))||{}} catch {}
const bounded=(n,max)=> Number.isInteger(n)&&n>=0&&n<=max?n:0
const best=names.map((_,i)=>bounded(settings.best?.[i],3))
const unlocked=i=>i===0 || best[i-1]>0
let audible=settings.sound!==false
let audio, wasm, gpu, state, then, frame, pointer, dialog='', lastFocus
function persist(){
  try {localStorage.setItem(storageKey,JSON.stringify({best,look:state.look,level:state.level,sound:audible}))} catch {}
}
function unlockAudio(){
  if(!audible || !window.AudioContext) return
  try {
    audio ||= new AudioContext()
    if (audio.state==='suspended') audio.resume().catch(()=>{})
  } catch {}
}
function effect(from,to,length,type='sine',volume=.072){
  if(!audio || !audible || audio.state!=='running') return
  const osc=audio.createOscillator(), gain=audio.createGain(), now=audio.currentTime
  osc.type=type
  osc.frequency.setValueAtTime(from,now)
  osc.frequency.exponentialRampToValueAtTime(to,now+length)
  gain.gain.setValueAtTime(.001,now)
  gain.gain.exponentialRampToValueAtTime(volume,now+.008)
  gain.gain.exponentialRampToValueAtTime(.001,now+length)
  osc.connect(gain).connect(audio.destination)
  osc.start();osc.stop(now+length+.01)
}
function soundIcon(){
  document.body.classList.toggle('muted',!audible)
  by('soundBtn').setAttribute('aria-label',audible?'关闭音效':'打开音效')
}
function events(f){
  if(f&1) effect(850,1720,.105)
  if(f&2) effect(270,617,.173,'triangle')
  if(f&4) effect(230,61,.18,'triangle')
  if(f&8) effect(161,32,.35,'sawtooth',.065)
  if(f&16) effect(132,1260,.38,'triangle',.135)
  if(f&32) effect(220,1660,.56,'triangle',.127)
  if(f&64) effect(350,76,.103,'square',.033)
}
function read(){
  const address=wasm.status()
  const [mode,level,look,hearts,carrots,charge,turbo,meters,length,ticks,rating,flags,call,cue,ahead,hit,lane,y,slide,capacity,goal,invul]=
    new Uint32Array(wasm.memory.buffer,address,22)
  return {mode,level,look,hearts,carrots,charge,turbo,meters,length,ticks,rating,flags,call,cue,ahead,hit,lane,y,slide,capacity,goal,invul}
}
function closePanel(){
  by('veil').hidden=true
  dialog=''
  by('lobby').inert=by('race').inert=false
  if(lastFocus?.getClientRects().length) lastFocus.focus({preventScroll:true})
  lastFocus=null
}
function panel(id,title,body,actions,canClose=true){
  if(!dialog) lastFocus=document.activeElement
  dialog=id
  by('lobby').inert=by('race').inert=true
  by('heading').textContent=title
  by('content').innerHTML=body
  by('actions').replaceChildren()
  for(const [i,[label,fn]] of actions.entries()){
    const b=document.createElement('button')
    b.textContent=label
    if(!i) b.className='primary'
    b.onclick=fn
    by('actions').append(b)
  }
  by('close').hidden=!canClose
  by('veil').hidden=false
  ;(by('actions').firstChild||by('content').querySelector('button.chosen')||by('close')).focus({preventScroll:true})
}
function guide(){
  panel('guide','逃单小抄',
    '<p>兔子自动向前跑，撑到终点就能过关。</p>'+
    '<p><strong>← → 换道　↑ 跳跃　↓ 滑铲</strong><br>也可用 WASD、空格跳，P 暂停。<br>手机朝四个方向滑，或点下方按钮。</p>'+
    '<p>红栏要跳，紫门要滑，拳套靠换道躲。<br>踩绿垫飞过高墙，捡满 '+state.capacity+' 根萝卜无敌冲刺。</p>'+
    '<p class="tip">完赛、全程无伤、收集 '+state.goal+' 根萝卜，各得一星。</p>',
    [['懂了，开溜！',()=>command(1)]])
}
function map(){
  panel('map','选一条逃跑路线',names.map((name,i)=>
    '<button class="'+(state.level===i?'chosen':'')+'" '+(unlocked(i)?'':'disabled')+'>'+
    levelName(i)+(unlocked(i)?stars(best[i]):'<small>先过第 '+i+' 关</small>')+'</button>').join(''),[])
  by('content').querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
    closePanel();command(10+i)
  })
}
function finish(g){
  const won=g.mode===4
  if(won){best[g.level]=Math.max(best[g.level],g.rating);persist()}
  const final=won && g.level===names.length-1
  const acts=[]
  if(won&&!final) acts.push(['下一关　›',()=>command(8)])
  acts.push([won?'再跑一次':'再来一把',()=>command(1)],['回到大厅',()=>command(0)])
  if(final) acts.unshift(['重跑第一关',()=>{command(0);command(10);command(1)}])
  const reason=tips[String.fromCharCode(g.hit)]||'跟着萝卜走'
  panel('end',won?(final?'全通！外卖已取消':'成功逃单！'):'差点成了外卖',
    (won?stars(g.rating,true):'')+'<p>'+names[g.level]+'　'+g.meters+' 米　'+(g.ticks/60).toFixed(1)+' 秒</p>'+
    '<p><strong>萝卜 × '+g.carrots+'　剩余爱心 × '+g.hearts+'</strong></p>'+
    '<p class="tip">'+(won?'完赛、无伤、收集 '+g.goal+' 根萝卜，各得一星。':'下次记得「'+reason+'」')+'</p>',acts,false)
  if(won) effect(330,1420,.57,'triangle',.14)
}
function update(force=false){
  const old=state, g=state=read()
  const changed=force || old?.mode!==g.mode
  if(changed){
    if(dialog) closePanel()
    pointer=null
    document.body.dataset.screen=g.mode
    by('lobby').hidden=g.mode!==0
    by('race').hidden=g.mode===0
    if(g.mode===2) panel('pause','暂停一下','<p>'+levelName(g.level)+'　'+g.meters+' 米</p>',
      [['继续跑',()=>command(3)],['重新开始',()=>command(1)],['回到大厅',()=>command(0)]])
    if(g.mode>=3) finish(g)
  }
  if(changed || old.level!==g.level || old.look!==g.look){
    document.body.dataset.level=g.level
    by('stage').textContent=names[g.level]
    by('look').textContent=looks[g.look]
    by('track').textContent=levelName(g.level)
    by('total').textContent=best.reduce((a,b)=>a+b,0)+' / 9'
    persist()
  }
  events(g.flags)
  if(g.mode===0) return
  if(changed||old.hearts!==g.hearts) by('health').innerHTML=icons('heart',g.hearts)
  if(changed||old.carrots!==g.carrots) by('count').textContent=g.carrots
  if(changed||old.meters!==g.meters){
    by('distance').textContent=g.meters+' / '+g.length+' m'
    by('fill').style.width=100*g.meters/g.length+'%'
  }
  by('juice').style.width=100*(g.turbo?g.turbo/150:g.charge/g.capacity)+'%'
  document.body.classList.toggle('boost',!!g.turbo)
  document.body.classList.toggle('hit',g.invul>65)
  const label=shouts[g.call] || (g.turbo?'无敌冲刺！':(tips[String.fromCharCode(g.cue)]||''))
  if(by('notice').textContent!==label){
    by('notice').textContent=label
    by('notice').classList.toggle('pop',!!g.call)
  }
}
function command(key){
  if(!wasm) return
  const was=state?.mode
  wasm.action(key)
  update(key===0 || key===1 || key===8)
  if(was!==state.mode || key===1) then=undefined
  if(key===1 || key===8) effect(191,679,.23,'triangle')
  if(key>=10 || key===4 || key===5) effect(443,704,.075)
  gpu.draw()
}
function dismiss(){
  if(dialog==='pause') command(3)
  else if(dialog!=='end') closePanel()
}
function bind(){
  soundIcon()
  by('soundBtn').onclick=()=>{
    audible=!audible;soundIcon();unlockAudio();effect(482,922,.1);persist()
  }
  by('guide').onclick=guide
  by('map').onclick=map
  by('prev').onclick=()=>command(13+(state.look+2)%3)
  by('next').onclick=()=>command(13+(state.look+1)%3)
  by('start').onclick=()=>command(1)
  by('stop').onclick=()=>command(2)
  by('close').onclick=dismiss
  by('veil').onclick=e=>{if(e.target===by('veil')) dismiss()}
  document.addEventListener('pointerdown',unlockAudio,true)
  const keys={ArrowLeft:4,KeyA:4,ArrowRight:5,KeyD:5,ArrowUp:6,KeyW:6,Space:6,ArrowDown:7,KeyS:7}
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey || e.altKey || e.metaKey) return
    unlockAudio()
    const key=e.code
    if(dialog){
      if(!e.repeat && (key==='Escape'||(key==='KeyP'&&dialog==='pause'))){e.preventDefault();dismiss()}
      return
    }
    if(state.mode===0 && e.target.tagName==='BUTTON' && ['Enter','Space'].includes(key)) return
    if(!(key in keys)&&!['KeyP','Escape','Enter'].includes(key)) return
    e.preventDefault()
    if(e.repeat) return
    if(state.mode===0){
      if(key==='Enter'||key==='Space') command(1)
      if(keys[key]===4 || keys[key]===5) by(keys[key]===4?'prev':'next').click()
    } else if(state.mode===1){
      if(key==='KeyP'||key==='Escape') command(2)
      else if(keys[key]) command(keys[key])
    }
  })
  document.querySelectorAll('[data-move]').forEach(button=>{
    button.onpointerdown=e=>{e.preventDefault();command(+button.dataset.move)}
    button.onclick=e=>{if(!e.detail) command(+button.dataset.move)}
  })
  by('race').onpointerdown=e=>{
    if(!e.target.closest('button') && e.isPrimary && state.mode===1) {
      pointer=e
      by('race').setPointerCapture(e.pointerId)
    }
  }
  function swipe(e){
    if(!pointer || e.pointerId!==pointer.pointerId) return
    const dx=e.clientX-pointer.clientX,dy=e.clientY-pointer.clientY
    if(Math.max(Math.abs(dx),Math.abs(dy))<24) return
    pointer=null
    command(Math.abs(dx)>Math.abs(dy)?(dx<0?4:5):(dy<0?6:7))
  }
  by('race').onpointermove=swipe
  by('race').onpointerup=e=>{swipe(e);pointer=null}
  by('race').onpointercancel=()=>{pointer=null}
  function pause(){if(state.mode===1) command(2)}
  window.addEventListener('blur',pause)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();then=undefined})
  window.addEventListener('resize',()=>gpu.draw())
  window.addEventListener('pagehide',e=>{
    if(!e.persisted){cancelAnimationFrame(frame);gpu.dispose();audio?.close()}
  })
  by('world').addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(frame);failure(new Error('图形设备已断开，请重新打开游戏。'))})
}
function loop(now){
  const elapsed=then===undefined?0:now-then
  then=now
  if(state.mode===1 || state.mode===0 && !dialog){
    wasm.advance(elapsed)
    if(state.mode===1) update()
    gpu.draw()
  }
  frame=requestAnimationFrame(loop)
}
function bytes(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function boot(){
  wasm=(await WebAssembly.instantiate(bytes('__WASM__'))).instance.exports
  const model=bytes('__ASSET__')
  const ptr=wasm.reserve(model.length)
  if(ptr) new Uint8Array(wasm.memory.buffer,ptr,model.length).set(model)
  if(!ptr || !wasm.load()) throw new Error('兔子模型校验失败，请重新获取完整游戏。')
  gpu=graphics(by('world'),wasm,model)
  wasm.action(13+bounded(settings.look,2))
  const level=bounded(settings.level,2)
  if(unlocked(level)) wasm.action(10+level)
  update(true)
  bind()
  gpu.draw()
  by('loading').hidden=true
  frame=requestAnimationFrame(loop)
}
function failure(error){
  by('veil').hidden=by('lobby').hidden=by('race').hidden=true
  by('loading').hidden=false
  by('loading').textContent=error.message
}
boot().catch(failure)
