// DOM, Canvas and Web Audio platform adapter. The instance owns all battle state.
;(()=>{
const $=id=>document.getElementById(id)
const stage=$('stage'), ctx=id=>$(id).getContext('2d')
const bytes=s=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0))
const read=(key,def)=>{try{return JSON.parse(localStorage.getItem('tb-clockout-v1-'+key))??def}catch{return def}}
function save(key,data){try{localStorage.setItem('tb-clockout-v1-'+key,JSON.stringify(data))}catch{}}
const desc=['快速单点，专治跑得快','群体减速，给同伴争取时间','键帽爆炸，群伤破重甲','派鸡拦路，累了会休息']
const bad=['今日待办','夺命连环催','铁皮公文包','飞鸽传锅','','画饼大帝']
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
let s,world,wasm,gpu,clock=0,portrait=false,scale=1,manual=false,muted=!!read('mute',false),ac
let score=read('stars',[0,0,0])
if(!Array.isArray(score)||score.length!==3||!score.every(v=>Number.isInteger(v)&&v>=0&&v<=3))score=[0,0,0]
const portraits=[],aim=[640,360],decoder=new TextDecoder()
function json(fn){const ptr=fn(),len=wasm.len();return JSON.parse(decoder.decode(new Uint8Array(wasm.memory.buffer,ptr,len)))}
function fit(){
  const w=innerWidth,h=innerHeight
  portrait=w<h
  scale=portrait?Math.min(h/1280,w/720):Math.min(w/1280,h/720)
  stage.style.transform='translate(-50%,-50%) rotate('+(portrait?90:0)+'deg) scale('+scale+')'
}
function point(e){
  const x=(e.clientX-innerWidth/2)/scale,y=(e.clientY-innerHeight/2)/scale
  return [640+(portrait?y:x),360+(portrait?-x:y)]
}
function audio(){
  if(muted)return
  try{
    if(!ac)ac=new AudioContext()
    if(ac.state==='suspended')ac.resume().catch(()=>{})
  }catch{}
}
function sounds(mask){
  if(muted||!ac||ac.state!=='running')return
  // Tiny original pops, chirps, thumps and buzzes, no music or media requests.
  const effects=[[350,870,.13,.08],[177,385,.24,.09],[650,257,.045,.035],[1150,536,.12,.022],[141,32,.16,.10],[164,71,.067,.055],[370,29,.33,.14],[288,1047,.38,.056],[210,72,.25,.08],[385,1340,.51,.095],[270,32,.63,.11]]
  for(const [i,[start,end,duration,volume]] of effects.entries()){
    if(!(mask&(1<<i)))continue
    const o=ac.createOscillator(),v=ac.createGain(),t=ac.currentTime
    o.type=[4,5,8,10].includes(i)?'triangle':'sine'
    o.frequency.setValueAtTime(start,t);o.frequency.exponentialRampToValueAtTime(end,t+duration)
    v.gain.setValueAtTime(.0001,t);v.gain.linearRampToValueAtTime(volume,t+.006)
    v.gain.exponentialRampToValueAtTime(.0001,t+duration)
    o.connect(v).connect(ac.destination);o.start();o.stop(t+duration+.012)
  }
}
function soundIcon(){
  $('audio').innerHTML='<svg viewBox="0 0 32 32"><path fill="white" stroke-width="2" d="M3 11h6l8-7v24l-8-7H3Z"/><path stroke-width="3" d="'+(muted?'M22 12l8 8m0-8-8 8':'M22 11q5 5 0 10M26 6q9 10 0 20')+'"/></svg>'
  $('audio').setAttribute('aria-pressed',String(!muted))
}
function print(id,text){const el=$(id);if(el.textContent!==String(text))el.textContent=text}
const stars=n=>'<span>'+'★'.repeat(n)+'</span><span class="empty">'+'★'.repeat(3-n)+'</span>'
const pic=i=>'<img draggable="false" alt="" class="portrait" src="'+portraits[i]+'">'
function cast(){
  wasm.input(12,1,0,0);gpu.draw()
  const canvas=$('models'),thumb=document.createElement('canvas')
  thumb.width=thumb.height=156
  for(let i=0;i<10;i++){
    const c=thumb.getContext('2d')
    c.clearRect(0,0,156,156)
    c.drawImage(canvas,(i%5*256+2)*canvas.width/1280,(Math.floor(i/5)*360+42)*canvas.height/720,
      252*canvas.width/1280,252*canvas.height/720,0,0,156,156)
    portraits.push(thumb.toDataURL())
  }
  wasm.input(12,0,0,0)
  $('heart').innerHTML='<svg viewBox="0 0 40 40"><path fill="#ff4266" stroke="#ffadb4" stroke-width="2" d="M20 36Q-5 18 5 8Q13 1 20 10Q28 1 35 8Q45 18 20 36Z"/></svg>'
}
function screen(){
  world=json(wasm.info)
  landscape(ctx('land'),s.level,world.path,world.plots,s.menu)
  $('home').hidden=!s.menu;$('battle').hidden=s.menu;$('speed').hidden=$('pause').hidden=s.menu
  print('place','0'+(s.level+1)+'  '+world.levels[s.level])
  $('best').innerHTML=stars(score[s.level])
  $('spots').innerHTML=world.plots.map(([x,y],i)=>'<button data-cmd="plot" data-id="'+i+'" class="plot" style="left:'+x+'px;top:'+y+'px"></button>').join('')
  $('cards').innerHTML=world.names.map((name,i)=>'<button data-cmd="card" data-id="'+i+'" class="card" title="'+desc[i]+'">'+pic(i)+'<strong>'+name+'</strong><small><i class="coin"></i>'+world.prices[i]+'</small></button>').join('')
  clock=performance.now()
}
function dialog(){
  const won=s.phase==='Won',lost=s.phase==='Lost'
  const panel=$('modal')
  const btn=(cmd,title,primary=false)=>'<button data-cmd="'+cmd+'" class="'+(primary?'juice':'')+'">'+title+'</button>'
  const key=manual?'book':s.paused?'pause':won?'won':lost?'lost':''
  if(panel.dataset.key===key)return
  panel.dataset.key=key
  $('curtain').hidden=!key
  if(!key){panel.replaceChildren();return}
  if(manual){
    const rows=[...world.names,'今日待办','夺命连环催','铁皮公文包','飞鸽传锅','画饼大帝']
    const text=[...desc,'漏掉一只，扣 1 点门禁','跑得快，别让它溜走','鸭子伤害减半，漏掉扣 2 点','飞行单位，保安鸡拦不住','第六波出场，漏掉直接下班失败']
    panel.innerHTML='<h1>守门小抄</h1><button id="closeHelp" data-cmd="back" aria-label="关闭图鉴">×</button><p>点空地上的 ＋ 雇队友，点已建的塔升级或回收。守住打卡口六波就赢！</p><div id="manual">'+rows.map((n,i)=>'<div class="entry">'+pic([0,1,2,3,5,6,7,8,4][i])+'<div>'+n+'<small>'+text[i]+'</small></div></div>').join('')+'<div class="entry">'+pic(9)+'<div>六点打卡口<small>满血三星，剩 6 点以上两星</small></div></div></div><p class="how">「一键撤回」点地轰炸　·　「全员摸鱼」冻住全场　·　空格开波，Esc 暂停</p>'
  }else{
    const title=won?'准点下班！':lost?'被抓去加班了…':'带薪暂停中'
    const reason=won?'门禁还剩 '+s.life+' 点，成功劝退 '+s.kills+' 件差事。':lost?'第 '+s.wave+' 波门禁归零。试试在弯道搭配减速和群攻。':'第 '+(s.level+1)+' 关　'+world.levels[s.level]+'　·　已劝退 '+s.kills+' 件差事'
    panel.innerHTML='<h1>'+title+'</h1>'+(won?'<div class="stars">'+stars(s.stars)+'</div>':'')+'<p>'+reason+'</p><footer>'+btn('menu','选关')+btn('play','重新开始',lost||won&&s.level===2)+(s.paused?btn('pause','继续',true):won&&s.level<2?btn('forward','下一关',true):'')+'</footer>'
  }
  panel.querySelector('button').focus({preventScroll:true})
}
function hud(){
  const ready=s.phase==='Ready',tower=s.towers[s.selected]
  print('life',s.life);print('cash',s.coins);print('wave','波次 '+s.wave+' / 6')
  print('speed',s.speed+'×')
  print('caption',s.freeze?'全员带薪摸鱼中':s.aim?'点路面撤回一片敌人':world.levels[s.level])
  for(const [i,el] of Array.from($('spots').children).entries()){
    const t=s.towers[i],key=t?t.kind+'-'+t.rank+'-'+(t.rest>0):'empty'
    if(el.dataset.key!==key){
      el.classList.toggle('built',!!t);el.dataset.key=key
      el.innerHTML=t?'<span>'+(t.rest?'休息':'★'.repeat(t.rank))+'</span>':'<span class="plus">+</span>'
      el.setAttribute('aria-label',(i+1)+' 号位 '+(t?world.names[t.kind]+t.rank+'级':'建塔'))
    }
    el.classList.toggle('chosen',s.selected===i)
    el.style.pointerEvents=s.aim?'none':'auto'
  }
  $('cards').hidden=!!tower;$('shop').hidden=!tower
  for(const [i,el] of Array.from($('cards').children).entries()){
    el.classList.toggle('chosen',s.buy===i);el.classList.toggle('poor',s.coins<world.prices[i])
  }
  if(tower){
    print('towerName',world.names[tower.kind]+'　'+tower.rank+' 级')
    print('towerDetail',desc[tower.kind])
    print('upgrade',s.upgrade?'升级 '+s.upgrade:'已满级')
    $('upgrade').disabled=!s.upgrade
    print('sell','回收 +'+s.refund)
  }
  const waveLabel=ready?'第 '+(s.wave+1)+' 波  ▶':'还剩 '+(s.pending+s.foes.length)+' 只'
  const types=bad.filter((n,i)=>s.next[i]).map((n,i,a)=>i===0&&a.length===1?n+' ×'+s.next[bad.indexOf(n)]:n)
  const line=ready?(s.wave===5?'画饼大帝来袭':types.length<2?types.join(' '):types.length+' 种敌人'):s.foes.some(a=>a[3]===5)?'画饼大帝来袭':'正在守门'
  if($('send').dataset.label!==waveLabel+line){
    $('send').dataset.label=waveLabel+line
    $('send').innerHTML=waveLabel+'<small>'+line+'</small>'
  }
  $('send').disabled=!ready
  for(const [i,id] of ['stamp','sleep'].entries()){
    $(id).disabled=ready||!!s.skills[i]
    const text=s.skills[i]?s.skills[i]+'s':''
    if($(id).lastElementChild.textContent!==text)$(id).lastElementChild.textContent=text
  }
  $('stamp').classList.toggle('chosen',s.aim)
  print('tip',s.notice||(s.aim?'点击地面轰炸 · 再点技能取消':
    s.buy!==null?desc[s.buy]+' · 点 ＋ 建塔':
    s.selected!==null&&!tower?'选下方队友，建在这里':
    ready&&!s.wave&&!s.towers.some(Boolean)?'点 ＋ 布置炮塔，拦住加班大军！':
    ready&&s.wave>0&&!tower?'拦截成功，奖励 40 币 · 准备好就开下一波':''))
}
function paint(){
  shadows(ctx('shadows'),s,world,aim)
  gpu.draw()
  overlay(ctx('fx'),s,reduced)
}
function sync(reset=false){
  s=json(wasm.snapshot)
  if(reset)screen()
  if(!s.menu)hud()
  if(s.stars>score[s.level]){
    score[s.level]=s.stars;save('stars',score)
  }
  dialog();sounds(s.sounds);paint()
  stage.dataset.phase=s.menu?'Menu':s.phase
}
function command(code,id=0,x=0,y=0){
  wasm.input(code,id,x,y)
  sync(code===10||code===11)
}
function act(cmd,i=0){
  audio()
  if(cmd==='help'){
    manual=true
    if(!s.menu&&!s.paused)command(8)
    else dialog()
    return
  }
  if(cmd==='back'){manual=false;if(s.paused)command(8);else dialog();return}
  if(cmd==='full'){
    const req=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.()
    req?.catch(()=>{});return
  }
  if(cmd==='audio'){muted=!muted;save('mute',muted);soundIcon();audio();sounds(1);return}
  if(['prev','next','menu','play','forward'].includes(cmd)){
    const level=(s.level+(cmd==='prev'?2:cmd==='next'||cmd==='forward'?1:0))%3
    command(cmd==='play'||cmd==='forward'?10:11,level);sounds(1);return
  }
  const code={plot:1,card:2,upgrade:3,sell:4,cancel:0,wave:5,stamp:6,sleep:6,pause:8,speed:9}[cmd]
  if(code!==undefined)command(code,cmd==='sleep'?1:i)
}
function frame(now){
  if(!document.hidden&&!manual&&wasm.advance(now-clock))sync()
  clock=now;requestAnimationFrame(frame)
}
function start(){
  fit()
  for(const id of ['land','shadows','fx']){
    const c=$(id),d=id==='land'?1.5:1
    c.width=1280*d;c.height=720*d;c.getContext('2d').scale(d,d)
  }
  const model=bytes('__GLB__')
  wasm=new WebAssembly.Instance(new WebAssembly.Module(bytes('__WASM__'))).exports
  const ptr=wasm.reserve(model.length)
  if(!ptr)throw Error('模型超过大小限制')
  new Uint8Array(wasm.memory.buffer,ptr,model.length).set(model)
  if(!wasm.load())throw Error('角色模型损坏，请重新打开完整文件')
  wasm.input(13,Number(reduced),0,0)
  gpu=graphics($('models'),wasm,model)
  cast();soundIcon();sync(true);$('loading').hidden=true
  stage.addEventListener('click',e=>{
    const btn=e.target.closest('button')
    if(btn){if(!btn.disabled)act(btn.dataset.cmd,Number(btn.dataset.id||0));return}
    if(s.menu||!$('curtain').hidden)return
    if(s.aim)command(7,0,...point(e));else command(0)
  })
  stage.addEventListener('pointermove',e=>{if(s.aim){const p=point(e);aim[0]=p[0];aim[1]=p[1]}})
  addEventListener('resize',()=>{fit();paint()})
  addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.metaKey||e.ctrlKey)return
    if(e.key==='Escape'){
      e.preventDefault()
      if(manual)act('back')
      else if(!s.menu)act(s.aim||s.selected!==null||s.buy!==null?'cancel':'pause')
    }
    if(manual||s.paused||s.phase==='Won'||s.phase==='Lost')return
    if(e.code==='Space'){e.preventDefault();act(s.menu?'play':s.phase==='Ready'?'wave':'pause')}
    if(!s.menu&&'1234'.includes(e.key))act('card',Number(e.key)-1)
    if(!s.menu&&e.code==='KeyQ')act('stamp')
    if(!s.menu&&e.code==='KeyW')act('sleep')
  })
  document.addEventListener('visibilitychange',()=>{
    clock=performance.now()
    if(document.hidden&&!s.menu&&!s.paused&&s.phase==='Fight')command(8)
  })
  $('models').addEventListener('webglcontextlost',e=>{e.preventDefault();if(!s.paused&&!s.menu)command(8)})
  $('models').addEventListener('webglcontextrestored',()=>{gpu=graphics($('models'),wasm,model);paint()})
  requestAnimationFrame(frame)
}
try{start()}catch(error){$('loading').textContent=error.message;console.error(error)}
})()
