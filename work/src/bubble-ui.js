const bubbleTitle='泡泡岛大作战'
const bubbleBeaches={sky:'晴空沙滩',wood:'薄荷花园',sea:'珊瑚浅滩',neon:'霓虹礁湾'}
const bubbleIcons={
  sound:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 8q4 4 0 8 M19 5q7 7 0 14"/>',
  muted:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 9l6 6m0-6-6 6"/>',
  full:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  help:'<path d="M7 8a5 5 0 1 1 7 4.6q-2 1-2 2.6M12 19v.4" stroke-width="3.2"/>',
  play:'<path d="M6 4q0-2 2-1l13 8q1 1 0 2L8 21q-2 1-2-1z" fill="currentColor"/>',
  pause:'<path d="M8 6v12m8-12v12" stroke-width="5"/>',
  duo:'<circle cx="8" cy="8" r="3.6" fill="currentColor"/><path d="M1 20q0-7 7-7t7 7zM15 5q6 0 4 5l-2 1m1 3q5 1 5 6h-4" fill="currentColor"/>',
  next:'<path d="M8 5l7 7-7 7" stroke-width="3.5"/>',
  palm:'<path d="M13 20q4-9-2-13M3 21q8-3 18 0M2 10q0-7 9-3Q9 2 5 3m6 4Q15 1 20 5m-9 2q10-1 10 5m-10-5q-6 2-5 7"/>',
  close:'<path d="M6 6l12 12M6 18 18 6"/>'
}
function bubbleIcon(type) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">'+bubbleIcons[type]+'</svg>'
}
function bubbleButton(action,content,cls='',label='') {
  return '<button type="button" class="'+cls+'" data-bubble="'+action+'" '+(label?'title="'+label+'" aria-label="'+label+'"':'')+'>'+content+'</button>'
}
function bubbleBoard(cfg,solo=false) {
  const btn=bubbleButton,icon=bubbleIcon
  const tool=(id,text)=>btn(id,icon(id),'bbTool',text)
  const pad=(i)=>`<div class="bbPad bbP${i}" data-side="${i}">
    <div class="bbStick" role="group" aria-label="${i+1}P 方向">
      ${['右','下','左','上'].map((label,j)=>`<button type="button" class="bbDir" aria-label="${i+1}P 向${label}" data-dir="${j+1}" style="--turn:${j*90}deg">${icon('next')}</button>`).join('')}<i></i>
    </div>
    <button type="button" class="bbDrop" aria-label="${i+1}P 放泡泡"><i></i></button>
  </div>`
  return `<div class="bubbleShell" data-solo="${solo}" data-mode="title">
    <div class="bbArea">
      <div class="bbScene">
        <canvas width="1800" height="1125" tabindex="0" aria-label="泡泡岛大作战对战场地"></canvas>
        <div class="bbTitle">
          <div class="bbBrand"><i></i>思无界</div>
          <div class="bbMenu">
            ${btn('single',icon('play')+'单人挑战','bbGold')}
            ${btn('duel',icon('duo')+'双人对战','bbBlue')}
            <div class="bbMap">${solo?btn('prev',icon('next'),'','上一张地图'):''}
              <b>${icon('palm')}<span>${bubbleBeaches[cfg.theme]}</span></b>
              ${solo?btn('next',icon('next'),'','下一张地图'):''}
            </div>
          </div>
        </div>
        <div class="bbTools">${tool('sound','关闭音效')}${tool('help','玩法说明')}${tool('full','切换全屏')}${tool('pause','暂停游戏')}</div>
        <div class="bbReady" hidden></div>
        <section class="bbShade" aria-live="polite" hidden></section>
        <div class="bbStatus" role="status"></div>
      </div>
      <div class="bbTouch">${pad(0)}${pad(1)}</div>
      <div class="bbKeys"></div>
    </div>
  </div>`
}
function bubbleSounds() {
  let ctx,enabled=true
  function unlock() {
    if(!enabled || !window.AudioContext)return
    try{
      ctx??=new AudioContext()
      if(ctx.state==='suspended')ctx.resume().catch(()=>{})
    }catch{enabled=false}
  }
  function effect(kind) {
    if(!enabled || !ctx || ctx.state!=='running')return
    const [from,to,seconds]={
      pop:[420,1160,.12],wave:[550,57,.29],pick:[760,1940,.2],
      hit:[275,82,.32],start:[450,960,.18],end:[640,130,.44]
    }[kind]
    const time=ctx.currentTime,osc=ctx.createOscillator(),vol=ctx.createGain()
    osc.frequency.setValueAtTime(from,time)
    osc.frequency.exponentialRampToValueAtTime(to,time+seconds)
    vol.gain.setValueAtTime(.001,time)
    vol.gain.exponentialRampToValueAtTime(.085,time+.012)
    vol.gain.exponentialRampToValueAtTime(.001,time+seconds)
    osc.connect(vol).connect(ctx.destination)
    osc.start(time);osc.stop(time+seconds)
  }
  return {unlock,effect,toggle(){
    enabled=!enabled
    if(enabled){unlock();effect('pop')}
    return enabled
  },dispose(){ctx?.close().catch(()=>{})}}
}
function mountBubble(original,onStart,onInput,test=null,onMode=null) {
  const root=document.querySelector('.bubbleShell')
  const el=q=>root.querySelector(q),canvas=el('canvas'),shade=el('.bbShade')
  const audio=bubbleSounds(),controller=new AbortController()
  const listen=(o,type,fn)=>o.addEventListener(type,fn,{signal:controller.signal})
  const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches
  const solo=root.dataset.solo==='true',cfg={...original}
  const themeIds=Object.keys(bubbleBeaches)
  const portrait=matchMedia('(max-aspect-ratio: 11/10)')
  const draw=bubbleArt.paint(canvas,cfg)
  const paint=(snapshot,second,t)=>draw(snapshot,second,t,!snapshot&&solo&&portrait.matches)
  const keys=new Map(),pointers=new Map(),drops=[false,false],taps=[0,0]
  const btn=bubbleButton,icon=bubbleIcon
  const keymap={KeyD:1,KeyS:2,KeyA:3,KeyW:4,ArrowRight:1,ArrowDown:2,ArrowLeft:3,ArrowUp:4}
  let advance
  let mode='title',duel=false,session,state,frame,prev=0,ready=0,back='title',lastTitle=0
  function resetInput() {
    keys.clear();pointers.clear();drops.fill(false);taps.fill(0)
    root.querySelectorAll('.bbPressed').forEach(b=>b.classList.remove('bbPressed'))
  }
  function release() {session?.free();session=null}
  function setMode(next) {
    mode=next
    root.dataset.mode=mode
    onMode?.(({title:'new',end:'over',ready:'run',help:'pause'})[mode]||mode)
    resetInput()
    shade.hidden=!['pause','help','end'].includes(mode)
    el('.bbTools').inert=!shade.hidden
    el('.bbReady').hidden=mode!=='ready'
    if(shade.hidden)shade.innerHTML=''
    if(mode==='run'||mode==='ready')canvas.focus({preventScroll:true})
    prev=performance.now()
  }
  function title() {
    if(test?.locked())test.finish({duel})
    release()
    state=null
    setMode('title')
    paint(null,false,quiet?1:performance.now()/1000)
  }
  function begin(two=false) {
    release()
    duel=two
    root.dataset.duel=String(duel)
    const seed=Math.floor(Math.random()*4294967296)
    session=test?test.open(cfg,seed):weft.newGame(cfg,seed)
    if(test){advance=simulationClock();test.begin()}
    state=session.snapshot()
    ready=1.25
    el('.bbReady').innerHTML='<strong>准备！</strong><span>'+(duel?'1P 青团　 VS　 2P 桃桃':'1P 青团　 VS　 电脑桃桃')+'</span>'
    el('.bbKeys').innerHTML=duel?'<b>1P</b> WASD 移动 · 空格放泡泡　 <b>2P</b> 方向键移动 · 回车放泡泡':'<b>WASD</b> 或 <b>方向键</b> 移动　<b>空格</b> 放泡泡　<b>P</b> 暂停'
    el('.bbStatus').textContent='开局，每人 '+cfg.lives+' 条命'
    setMode('ready')
    paint(state,duel,0)
    audio.effect('start')
    onStart?.()
  }
  function panel(heading,body,actions) {
    shade.innerHTML='<div class="bbPanel"><h2>'+heading+'</h2>'+body+'<div class="bbActions">'+actions+'</div></div>'
    shade.querySelector('button')?.focus({preventScroll:true})
  }
  function pause() {
    if(mode==='pause')return resume()
    if(mode!=='run'&&mode!=='ready')return
    setMode('pause')
    panel('暂停一下','<p>'+bubbleBeaches[cfg.theme]+'　·　'+(duel?'双人对战':'单人挑战')+'</p>',
      btn('resume','继续游戏','bbGold')+btn('again','重新开局','bbBlue')+btn('home','回到首页','bbLight'))
  }
  function resume() {
    if(mode==='pause')setMode(ready>0?'ready':'run')
  }
  function help() {
    if(mode==='help')return closeHelp()
    back=mode
    setMode('help')
    panel('怎么玩？',`<div class="bbRules">
      <p><b>放泡泡，快躲开！</b> 约 2 秒后，水花沿十字方向冲出。红框是危险区，自己的泡泡也会伤到自己。水花遇到木箱会停，碰到泡泡会连爆。</p>
      <p>击碎木箱，捡起<b>蓝泡</b>增加放置数量，<b>闪电</b>延长射程，<b>靴子</b>加速。被困时连按放泡键能更快脱身。</p>
      <p>每人 <b>${cfg.lives} 条命</b>，中招扣 1 条。先耗尽生命的一方落败。${cfg.time} 秒后生命多者胜，相同则平局。</p>
      <p><b>1P</b> 用 WASD 和空格，<b>2P</b> 用方向键和回车。单人也可使用方向键。触屏滑动方向盘，点彩色泡泡放置。</p>
    </div>`,btn('close','知道了','bbGold'))
  }
  function closeHelp(){
    if(back==='title')title()
    else setMode(back)
  }
  function finish() {
    test?.finish({duel})
    release()
    setMode('end')
    const [p,q]=state.arena.players
    const won=state.outcome==='won'
    const result=state.outcome==='draw'?'平分秋色！':duel?(won?'青团获胜！':'桃桃获胜！'):won?'挑战成功！':'桃桃获胜！'
    panel(result,'<p>青团　'+p.hp+'　∶　'+q.hp+'　桃桃</p><small>'+
      (state.time>=cfg.time?'时间到，比较剩余生命':'用时 '+Math.ceil(state.time)+' 秒')+'</small>',
      btn('again','再来一局','bbGold')+btn('home','回到首页','bbBlue'))
    audio.effect(won?'start':'end')
  }
  async function toggleFull(){
    if(root.classList.contains('bbExpanded'))root.classList.remove('bbExpanded')
    else try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await root.requestFullscreen()
    }catch{root.classList.add('bbExpanded')}
  }
  const actions={
    single:()=>begin(false),duel:()=>begin(true),home:title,again:()=>begin(duel),
    pause,resume,help,close:closeHelp,full:toggleFull,
    prev:()=>map(-1),next:()=>map(1),
    sound:()=>{
      const enabled=audio.toggle(),b=el('[data-bubble=sound]')
      b.innerHTML=icon(enabled?'sound':'muted')
      b.setAttribute('aria-label',b.title=enabled?'关闭音效':'打开音效')
    }
  }
  function map(dir) {
    if(!solo||mode!=='title')return
    cfg.theme=themeIds[(themeIds.indexOf(cfg.theme)+dir+themeIds.length)%themeIds.length]
    el('.bbMap span').textContent=bubbleBeaches[cfg.theme]
    audio.effect('pop')
  }
  listen(root,'click',e=>{
    const b=e.target.closest('[data-bubble]')
    if(!b)return
    audio.unlock()
    actions[b.dataset.bubble]?.()
    if(mode==='run'||mode==='ready')canvas.focus({preventScroll:true})
  })
  function command(i) {
    let dir=0
    for(const val of keys.values())if(val.i===i)dir=val.dir
    for(const val of pointers.values())if(val.i===i && val.dir)dir=val.dir
    const input={dir:dir||taps[i],drop:drops[i]}
    if(input.dir||input.drop)onInput?.()
    drops[i]=false;taps[i]=0
    return input
  }
  listen(window,'keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,textarea,select,dialog,[contenteditable=true]'))return
    if(!solo && !root.contains(document.activeElement))return
    const k=e.code
    if(k==='Escape'||k==='KeyP'){
      if(e.repeat)return
      if(mode==='help')closeHelp()
      else pause()
      return
    }
    if(mode==='title'&&['Space','Enter'].includes(k)&&!e.target.closest?.('button')){
      e.preventDefault();audio.unlock();begin(false);return
    }
    if(mode!=='run' && mode!=='ready')return
    if(!keymap[k]&&!['Space','Enter','NumpadEnter'].includes(k))return
    e.preventDefault()
    if(e.repeat)return
    const i=duel && (k.startsWith('Arrow')||k.endsWith('Enter'))?1:0
    if(keymap[k]) {
      keys.set(k,{i,dir:keymap[k]})
      taps[i]=keymap[k]
    }else drops[i]=true
  })
  listen(window,'keyup',e=>keys.delete(e.code))
  function steer(e,item) {
    const r=item.stick.getBoundingClientRect()
    const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
    const dir=Math.hypot(x,y)<r.width*.1?0:Math.abs(x)>Math.abs(y)?(x>0?1:3):(y>0?2:4)
    if(dir!==item.dir) {
      item.stick.querySelector('.bbPressed')?.classList.remove('bbPressed')
      item.stick.querySelector('[data-dir="'+dir+'"]')?.classList.add('bbPressed')
      taps[item.i]=item.dir=dir
    }
  }
  listen(root,'pointerdown',e=>{
    const pad=e.target.closest('.bbPad')
    if(!pad||!['ready','run'].includes(mode))return
    const stick=e.target.closest('.bbStick'),drop=e.target.closest('.bbDrop')
    if(!stick&&!drop)return
    e.preventDefault()
    const i=Number(pad.dataset.side)
    pad.setPointerCapture(e.pointerId)
    const item={i,stick,drop,dir:0}
    pointers.set(e.pointerId,item)
    if(stick)steer(e,item)
    else{drops[i]=true;drop.classList.add('bbPressed')}
  })
  listen(root,'pointermove',e=>{
    const item=pointers.get(e.pointerId)
    if(item?.stick)steer(e,item)
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(root,type,e=>{
    const item=pointers.get(e.pointerId)
    if(!item)return
    item.stick?.querySelector('.bbPressed')?.classList.remove('bbPressed')
    item.drop?.classList.remove('bbPressed')
    pointers.delete(e.pointerId)
  })
  const blur=()=>{if(mode==='run'||mode==='ready')pause()}
  listen(portrait,'change',()=>paint(state,duel,state?.time||1))
  listen(root,'focusout',e=>{
    if(!solo&&e.relatedTarget&&!root.contains(e.relatedTarget))blur()
  })
  listen(window,'blur',blur)
  listen(document,'visibilitychange',()=>{if(document.hidden)blur()})
  function tick(now) {
    const elapsed=(now-prev)/1000,dt=Math.max(0,Math.min(.06,elapsed))
    prev=now
    if(mode==='title'&&!quiet&&now-lastTitle>32) {
      paint(null,false,now/1000)
      lastTitle=now
    }
    if(mode==='ready'){
      ready-=dt
      if(ready<.42)el('.bbReady strong').textContent='出发！'
      if(ready<=0){
        mode=root.dataset.mode='run'
        el('.bbReady').hidden=true
        audio.effect('pop')
      }
    }
    if(mode==='run'&&dt>0){
      const old=state.arena
      const step=seconds=>{
        state=session.bubbleStep(seconds,command(0),duel?command(1):null)
        return state.outcome==='running'
      }
      if(!test)step(dt)
      else if(!advance(elapsed,step)){pause();frame=requestAnimationFrame(tick);return}
      const a=state.arena
      if(a.players.some((p,i)=>p.hp<old.players[i].hp)) {
        audio.effect('hit')
        el('.bbStatus').textContent='剩余生命，青团 '+a.players[0].hp+'，桃桃 '+a.players[1].hp
      }else if(a.spray.some(s=>s.ttl===.38))audio.effect('wave')
      else if(a.bubbles.length>old.bubbles.length)audio.effect('pop')
      else if(a.players.some((p,i)=>['boots','capacity','reach'].some(k=>p[k]>old.players[i][k])))audio.effect('pick')
      paint(state,duel,state.time)
      if(state.outcome!=='running')finish()
    }
    frame=requestAnimationFrame(tick)
  }
  title()
  frame=requestAnimationFrame(tick)
  return {start:()=>mode==='pause'?resume():begin(false),stop:title,get active(){return !!session},restart:()=>begin(duel),pause,blur,toggleFull,
   playtestDetails:()=>({duel}),
   showReplay(snapshot,viewer,record){
    if(mode!=='replay'){
     duel=record.duel;root.dataset.duel=String(duel)
     setMode('replay');root.inert=true
    }
    state=snapshot;paint(state,duel,state.time)
   },destroy(){
    controller.abort();cancelAnimationFrame(frame);release();audio.dispose()
  }}
}
