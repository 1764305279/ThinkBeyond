function startSki() {
  const $=id=>document.getElementById(id)
  const mountain=createMountain($('slope'),$('powder')), audio=skiAudio()
  const tracks=['晴川林海','焰霞断谷','极光之巅'], grades=['入门','进阶','挑战']
  const stored=k=>{try{return localStorage.getItem('thinkbeyond.ski.v1.'+k)}catch{return null}}
  const save=(k,v)=>{try{localStorage.setItem('thinkbeyond.ski.v1.'+k,v)}catch{}}
  const record=()=>Number(stored('best.'+level))||0
  let level=1, game, s, mode='menu', last=0, clock=0, noteEnd=0, dialog='', muted=stored('muted')==='true'
  const touch=matchMedia('(pointer:coarse)').matches
  $('calm').checked=stored('calm')===null?matchMedia('(prefers-reduced-motion: reduce)').matches:stored('calm')==='true'
  $('calm').onchange=()=>save('calm',$('calm').checked)
  const keys=new Set(),pointers=new Map(),pulses=new Set()
  const controls=[...document.querySelectorAll('[data-control]')]
  const codes={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',KeyW:'tuck',ArrowUp:'tuck',
    ArrowDown:'brake',KeyS:'brake',KeyE:'weave',Space:'jump'}
  function held(action) {
    return pulses.has(action)||[...keys].some(k=>codes[k]===action)||[...pointers.values()].includes(action)
  }
  function release() {
    pointers.clear();keys.clear();pulses.clear()
    controls.forEach(button=>button.classList.remove('pressed'))
  }
  function setMode(next) {
    document.activeElement.blur()
    mode=next;document.body.dataset.mode=next
    $('hud').hidden=mode!=='play';$('veil').hidden=mode!=='modal'
    release()
    audio.mix(null)
    last=performance.now()
  }
  function init() {
    game?.free()
    game=weft.newSki(level)
    s=game.snapshot()
    mountain.load(game.course)
  }
  function menu(n=level) {
    level=(n+2)%3+1
    init()
    $('track').innerHTML='<i>0'+level+'</i>'+tracks[level-1]
    $('detail').textContent=grades[level-1]+'　/　'+game.course.length+' m　/　'+game.course.goal+' 风环'
    $('best').textContent=record()?'个人最佳　'+record().toLocaleString()+' 分':''
    setMode('menu')
  }
  function play(n=level) {
    audio.unlock()
    if(mode!=='menu'||n!==level) {level=n;init()}
    $('length').textContent=' / '+game.course.length+' m'
    $('goal').textContent='/ '+game.course.goal
    $('notice').textContent=''
    $('prompt').textContent=''
    setMode('play')
    audio.chord([392,523,784])
    hud()
  }
  function resume() {
    audio.unlock()
    setMode('play')
    hud()
  }
  function panel(type,title,tag,html,action,callback) {
    dialog=type
    setMode('modal')
    $('heading').textContent=title
    $('eyebrow').textContent=tag
    $('message').innerHTML=html
    $('options').hidden=type==='result'
    $('primary').textContent=action
    $('primary').onclick=callback
    $('retry').hidden=type==='help'||action==='重新出发'
    $('home').hidden=type==='help'
    $('panel').scrollTop=0
    $('primary').focus({preventScroll:true})
  }
  function pause() {
    if(mode!=='play')return
    panel('pause','滑行暂停',tracks[level-1],'<p>已滑行 <b>'+Math.floor(s.distance)+' m</b>，雪崩落后 '+Math.ceil(s.lead)+' m。</p>'+
      '<p>穿蓝环蓄能，能量满后在裂谷前织雪，沿着冰桥去拿金环。也可以跟着橙色箭头绕行。</p>','继续滑行',resume)
  }
  function help() {
    panel('help','滑行指南','RIDGE ECHO',
      '<p>沿雪道自动下滑，<b>赶在雪崩前冲线</b>就赢。撞上障碍会减速，雪崩逼近 32 米。</p>'+
      '<p>'+(touch?'左侧按住转向，右侧点跳跃或织雪。':'<b>A / D</b> 或左右键转向，空格起跳，<b>E</b> 织雪。上下键加减速，P 暂停。')+'跳过横木和石头，绕过松树。</p>'+
      '<p>蓝环每个充能 30%，满能后织出 <b>3.8 秒</b>的冰桥。提前约 20 米发动，转向对准空中金环。没满能就跟着箭头绕开裂谷。</p>'+
      '<p>冲线、达成蓝环目标、全程无碰撞各得一星。</p>','知道了',()=>setMode('menu'))
  }
  function result() {
    const won=s.outcome==='won', best=record()
    if(won && s.score>best) save('best.'+level,s.score)
    const stars=won?1+Number(s.rings>=game.course.goal)+Number(!s.hits):0
    const reason={pine:'松树要从侧面绕过。',rock:'提前约 12 米起跳，越过岩石。',log:'接近横木时跳跃。',rift:'先穿蓝环蓄能，在裂谷前织雪或沿箭头绕行。'}
    const line=won?'★'.repeat(stars)+'☆'.repeat(3-stars)+'　'+(s.score>best?'个人新纪录':'已冲线'):
      '还差 '+Math.ceil(game.course.length-s.distance)+' m。'+(reason[s.last_hit]||'保持速度，别在雪道边缘停留太久。')
    const advance=won&&level<3
    panel('result',won?'成功冲线！':'被雪崩追上了',tracks[level-1],
      '<strong>'+s.score.toLocaleString()+'</strong> 分<p>'+line+'</p>'+
      '<p>风环 <b>'+s.rings+' / '+game.course.goal+'</b>　金环 <b>'+s.sky+'</b>　碰撞 <b>'+s.hits+'</b></p>'+
      '<p>滑行 '+Math.floor(s.distance)+' m　用时 '+(s.ticks/120).toFixed(1)+' 秒</p>',
      advance?'下一条雪道':'重新出发',()=>play(advance?level+1:level))
    audio.chord(won?[523,659,784,1047]:[294,220,147],.14)
    game.free();game=null
  }
  function announce(msg,notes) {
    $('notice').textContent=msg
    noteEnd=clock+.95
    audio.chord(notes)
  }
  function feedback(prev) {
    if(s.hits!==prev.hits) announce((s.last_hit==='rift'?'落入裂谷':'碰撞减速')+'　−32 m',[116,87,58])
    else if(s.sky>prev.sky) announce('金环穿越　+'+(s.score-prev.score),[784,988,1175,1568])
    else if(s.rings>prev.rings) announce('风环　+'+(s.score-prev.score),[660,880])
    else if(s.bridge>prev.bridge) announce('织雪启动',[440,659,880,1318])
    else if(prev.height===0&&s.height>0) audio.chord([330,494])
    else if(s.height===0&&prev.height>0) audio.chord([102])
  }
  function hud() {
    const {course}=game,ready=s.energy===100
    $('speed').textContent=Math.round(s.speed*3.6)
    $('rings').textContent=s.rings
    $('score').textContent=s.score.toLocaleString()
    $('combo').textContent=s.combo>1?'×'+Math.min(s.combo,5):''
    $('distance').textContent=Math.floor(s.distance)
    $('travel').style.width=(100*s.distance/course.length)+'%'
    $('lead').textContent=Math.ceil(s.lead)
    document.querySelector('.danger').classList.toggle('alert',s.lead<42)
    $('energy').textContent=s.bridge>0?'冰桥 '+s.bridge.toFixed(1)+' s':ready?(touch?'织雪就绪':'E 织雪'):'织雪 '+s.energy+'%'
    $('power').style.width=(s.bridge>0?s.bridge/3.8*100:s.energy)+'%'
    $('charge').classList.toggle('ready',ready)
    document.querySelector('[data-control="weave"]').classList.toggle('ready',ready)
    if(clock>noteEnd) $('notice').textContent=''
    const f=course.features[s.passed]
    let hint=''
    if(s.distance<39) hint=touch?'按住左右键，穿过蓝环蓄能':'← → 转向，穿过蓝环蓄能'
    else if(s.bridge>0) hint=f?.kind==='sky'||f?.kind==='rift'?'转向对准金环':''
    else if(f) {
      const gap=f.at-s.distance
      if(f.kind==='rift'&&gap<56) {
        hint='裂谷 '+Math.ceil(gap)+' m　'+(ready?(touch?'点织雪':'按 E 织雪')+' 或':'')+(f.x<0?'向右绕行':'向左绕行')
      } else if(gap<32 && f.kind==='pine') hint='绕开松树'
      else if(gap<30 && (f.kind==='log'||f.kind==='rock')) hint=(touch?'点跳跃':'空格起跳')+'　'+Math.ceil(gap)+' m'
    } else hint='冲向终点！'
    if(s.lead<33 && !hint) hint='雪崩逼近！'+(touch?'回到雪道中央':'按住 ↑ 加速')
    if(!hint && Math.abs(s.x)>8) hint='深雪减速，回到雪道中央'
    if(!hint && f?.kind==='ring' && f.at-s.distance<42 && Math.abs(f.x-s.x)>3) {
      hint=f.x<s.x?'←　风环在左侧':'风环在右侧　→'
    }
    $('prompt').textContent=hint
  }

  function sound() {
    audio.mute(muted)
    $('sound').setAttribute('aria-label',muted?'打开声音':'关闭声音')
    $('sound').querySelector('use').setAttribute('href',muted?'#muted':'#wave')
  }
  $('sound').onclick=()=>{muted=!muted;save('muted',muted);sound();if(!muted){audio.unlock();audio.chord([660])}}
  $('full').hidden=!document.fullscreenEnabled
  $('full').onclick=async()=>{
    try {if(document.fullscreenElement) await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch { $('full').hidden=true }
  }
  $('prev').onclick=()=>menu(level-1)
  $('next').onclick=()=>menu(level+1)
  $('start').onclick=()=>play()
  $('help').onclick=help
  $('pause').onclick=pause
  $('home').onclick=()=>menu()
  $('retry').onclick=()=>play()
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey) return
    if(e.code==='Escape'||e.code==='KeyP') {
      if(e.repeat)return
      if(mode==='play')pause()
      else if(mode==='modal' && dialog!=='result') $('primary').click()
      return
    }
    if(mode==='menu') {
      if(e.code==='ArrowLeft'||e.code==='ArrowRight') {
        e.preventDefault()
        if(!e.repeat)menu(level+(e.code==='ArrowLeft'?-1:1))
      } else if(e.code==='Enter'&&!e.repeat&&document.activeElement.tagName!=='BUTTON')play()
    } else if(mode==='play'&&codes[e.code]) {
      e.preventDefault()
      if(!e.repeat){keys.add(e.code);pulses.add(codes[e.code])}
    }
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  controls.forEach(button=>{
    const action=button.dataset.control
    button.onpointerdown=e=>{
      if(mode!=='play')return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,action);pulses.add(action)
      button.classList.add('pressed')
    }
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
      pointers.delete(e.pointerId)
      if(![...pointers.values()].includes(action))button.classList.remove('pressed')
    }
  })
  addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch') document.body.classList.add('touch')
  },{capture:true})
  addEventListener('blur',pause)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
  addEventListener('resize',()=>{mountain.resize();mountain.draw(s,clock,0,mode==='menu',$('calm').checked)})
  function frame(now) {
    const elapsed=Math.min(.15,Math.max(0,(now-last)/1000))
    last=now
    if(mode!=='modal' && !document.hidden) {
      clock+=elapsed
      if(mode==='play'&&elapsed>0) {
        const prev=s,input={turn:Number(held('right'))-Number(held('left')),jump:held('jump'),weave:held('weave'),brake:held('brake'),tuck:held('tuck')}
        const parts=Math.ceil(elapsed/.06)
        for(let i=0;i<parts;i++) s=game.step(elapsed/parts,input)
        pulses.clear()
        feedback(prev);hud();audio.mix(s)
      }
      mountain.draw(s,clock,elapsed,mode==='menu',$('calm').checked)
      if(s.outcome!=='running')result()
    }
    requestAnimationFrame(frame)
  }
  menu()
  sound()
  requestAnimationFrame(frame)
}
try {startSki()} catch(error) {
  document.body.dataset.mode='modal'
  document.getElementById('veil').hidden=false
  document.getElementById('panel').textContent='雪道加载失败。请开启硬件加速，使用支持 WebGL 2 和 WebAssembly 的浏览器重新打开。'
  console.error(error)
}
