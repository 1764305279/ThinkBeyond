const canvas=$('ocean')
const names=['显眼包小丑鱼','带薪摸鱼','气鼓鼓河豚','恋爱脑鲷','熬夜刺球','嘴替剑鱼','加班灯笼鱼','发光咸鱼','甲方大王鱿']
const bios=['游得慢，但很会抢镜。','它在公司游了八年。','别问，问就是没生气。','每天都在等一句在吗。','黑眼圈已经进化成刺了。','长了张很会回嘴的嘴。','自己发电，省下电费。','躺平了也能闪闪发光。','八只手改稿，没一只签字。']
const depths=['摸鱼浅滩','加班峡谷','甲方深渊']
const key='thinkbeyond.dive.v1'
const keys=new Set(), pointers=new Map()
// Preserve taps shorter than one simulation tick, including the clicked position.
let tapFire=false, tapDash=false, tapAim=null
let W,H,mobile,menuSea,water,bottom,sunset,ledge,waterline
let run, s, screenMode='home', paused=false, muted=false, profile={}, returnTo='home'
let clock=0, last=0, carry=0, camX=0, camY=0, stickX=0, stickY=0
let popupUntil=0, noticeTimeout, audio
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const show=(id,visible)=>$(id).hidden=!visible
function resize() {
  mobile=matchMedia('(max-aspect-ratio: 9/10)').matches
  const u=mobile?Math.min(innerWidth/270,innerHeight/480):Math.min(innerWidth/480,innerHeight/270)
  W=canvas.width=round(innerWidth/u)
  H=canvas.height=round(innerHeight/u)
  pen=canvas.getContext('2d')
  pen.imageSmoothingEnabled=false
  menuSea=background(W,H,true)
  water=background(W,H,false)
  bottom=tile(780,115,()=>seafloor(780,115,false))
  sunset=tile(W,H,()=>pier(W,H))
  waterline=tile(W,32,()=>ripples(W,23,random(900)))
  ledge=tile(162,98,()=>{
    const rand=random(22)
    grass(65,64,45,rand)
    reef(92,68,15,0,rand)
    reef(38,47,11,3,rand)
    sponge(96,70,rand)
    grass(120,74,22,rand)
    for(let x=12;x<=117;x+=22) rock(x,50+x*.24,23,16,rand,true)
    rock(55,77,34,12,rand,true)
  })
  clearInput()
}
function notify(text) {
  $('notice').textContent=text
  clearTimeout(noticeTimeout)
  noticeTimeout=setTimeout(()=>$('notice').textContent='',2800)
}
function pop(text) {
  $('pop').textContent=text
  popupUntil=clock+1.25
}
function unlock() {
  if(muted) return
  try {
    audio ||= new AudioContext()
    if(audio.state==='suspended') audio.resume().catch(()=>{})
  } catch {}
}
function fx(from,to,length=.13,wave='sine') {
  if(muted || !audio || audio.state!=='running') return
  const o=audio.createOscillator(), gain=audio.createGain(), at=audio.currentTime
  o.type=wave
  o.frequency.setValueAtTime(from,at)
  o.frequency.exponentialRampToValueAtTime(to,at+length)
  gain.gain.setValueAtTime(.065,at)
  gain.gain.exponentialRampToValueAtTime(.001,at+length)
  o.connect(gain).connect(audio.destination)
  o.start()
  o.stop(at+length)
}
function createRun() {
  run?.free()
  const seed=crypto.getRandomValues(new Uint32Array(1))[0]
  try {run=weft.newDive(profile,seed)}
  catch {
    run=weft.newDive({},seed)
    notify('旧存档无法读取，本次从头开始')
  }
  s=run.swim()
  profile=s.profile
}
function save() {
  profile=s.profile
  try { localStorage.setItem(key,JSON.stringify({profile,muted})) }
  catch { notify('浏览器未开放存储，进度只在本页保留') }
}
function clearInput() {
  tapFire=tapDash=false
  tapAim=null
  pointers.clear()
  keys.clear()
  stickX=stickY=0
  $('stick').firstElementChild.style.transform=''
  $('fire').classList.remove('pressed')
  $('rush').classList.remove('pressed')
}
function page(mode) {
  clearInput()
  screenMode=mode
  paused=mode==='pause'
  show('layer',!['home','dive'].includes(mode))
  show('brand',mode==='home')
  show('home',mode==='home')
  show('pause',mode==='dive')
  show('hud',mode==='dive')
  $('panel').replaceChildren()
  $('panel').className=mode
  carry=0
  last=0
}
function openPanel(title,html,buttons) {
  $('panel').innerHTML='<h2 id="heading">'+title+'</h2>'+html+'<div class="row"></div>'
  const row=$('panel').lastChild
  for(const [label,action,style] of buttons) {
    const b=document.createElement('button')
    b.className=style||''
    b.textContent=label
    b.onclick=action
    row.append(b)
  }
  mountIcons()
}
function home() {
  page('home')
  $('start').querySelector('span').textContent=profile.trips?'继续摸鱼':'开始摸鱼'
}
function start() {
  createRun()
  page('dive')
  popupUntil=0
  fx(600,85,.34)
  hud()
}
function pause() {
  if(screenMode!=='dive') return
  page('pause')
  openPanel('摸鱼暂停中','<p>氧气和鱼都等你。重新下潜会放弃本趟渔获。</p>',[
    ['继续潜水',()=>page('dive'),'primary'],['重新下潜',start],['回首页',home]
  ])
}
function guide() {
  page('guide')
  openPanel('摸鱼说明书',
    '<div class="help"><p><em>01　游起来</em>　方向键或 WASD 移动，空格冲刺。手机用左摇杆和右侧按键。</p>'+
    '<p><em>02　按住抓鱼</em>　按 J 自动抓黄框里的鱼，也能按住鼠标选鱼。深海鱼要多搋几下。</p>'+
    '<p><em>03　留氧返航</em>　躲开水母和墨汁，碰绿十字补氧。一直向上游到水面就能摆摊。</p>'+
    '<p><em>04　撒料收钱</em>　指针到金色区时出手，多赚五成！升级后去 70 米深处会会甲方大王鱿。</p></div>',
    [['知道了',home],['下水试试',start,'primary']])
}
function portrait(k,width=45) {
  const c=surface(width,width)
  const ctx=c.getContext('2d'), img=creatures[k][0]
  ctx.imageSmoothingEnabled=false
  const h=round(width*img.height/img.width)
  ctx.drawImage(img,0,round((width-h)/2),width,h)
  return c
}
function book() {
  returnTo=screenMode
  page('book')
  const count=profile.book.filter(Boolean).length
  openPanel('鱼类图鉴　'+count+' / 9','<div class="grid"></div>',[['返回',()=>returnTo==='dock'?dock():home(),'primary']])
  for(let k=0;k<9;k++) {
    const card=document.createElement('div')
    const caught=profile.book[k]
    card.className=caught?'caught':'unknown'
    card.append(portrait(k))
    const label=document.createElement('div')
    label.innerHTML='<b>'+names[k]+'</b><small>'+(caught?'已售 '+caught+' · '+run.prices[k]+' 币':depths[Math.floor(k/3)])+'</small>'
    card.append(label)
    card.title=bios[k]
    $('panel').querySelector('.grid').append(card)
  }
}
function cook() {
  page('cooking')
  const value=s.total-s.treasure
  openPanel('阿牛深夜大排档','<div class="catch"></div><p>渔获 '+value+' 币　宝箱 '+s.treasure+' 币</p>'+
    (value?'<div id="track"><div id="marker"></div></div><p>瞄准金色区撒料，鱼价最高加成 50%</p>':'<p>今天只卖宝箱，明天再摸鱼。</p>'),
    [[value?'撒料开卖！':'收下金币',serve,'primary']])
  s.bag.forEach(k=>$('panel').querySelector('.catch').append(portrait(k)))
  marker()
}
function marker() {
  if($('marker')) $('marker').style.left=(60-Math.abs(s.spice-60))/60*100+'%'
}
function serve() {
  if(screenMode!=='cooking') return
  s=run.serve()
  save()
  fx(330,1080,.27,'triangle')
  dock()
}
function dock() {
  page('dock')
  const gotBoss=s.bag.includes(8)
  const title=gotBoss?'甲方被你炒了！':s.total?['原汁原味！','火候不错！','撒料封神！'][s.grade]:'空军归来'
  openPanel(title,'<p>本趟 <em>+'+s.total+' 币</em>　含撒料奖励 '+s.bonus+' 币　余额 <em>'+profile.coins+' 币</em></p>'+
    '<div class="shop"></div><p class="minor">累计出摊 '+profile.trips+' 次　最高收入 '+profile.best+' 币</p>',
    [['再潜一趟',start,'primary'],['图鉴',book],['首页',home]])
  const descriptions=['每级多 12 秒','每级多装 2 条','射程和射速提升，二级双倍伤害']
  for(const [i,label] of ['氧气瓶','鱼篓','搋子'].entries()) {
    const level=profile.gear[i], price=run.costs[level]
    const row=document.createElement('div')
    row.innerHTML='<b>'+label+' Lv.'+level+'</b><small>'+descriptions[i]+'</small>'
    const b=document.createElement('button')
    b.disabled=!price||price>profile.coins
    b.textContent=price?'升级 '+price+' 币':'已满级'
    b.onclick=()=>{
      s=run.buy(i)
      save()
      fx(480,1270)
      dock()
    }
    row.append(b)
    $('panel').querySelector('.shop').append(row)
  }
}
function rescued() {
  page('rescued')
  fx(220,52,.5,'triangle')
  openPanel('鸭子把你捞回来了','<p>氧气耗尽，这趟白忙活啦！已赚到的金币还在。</p><p>下次提前向上游，绿色十字能补 14 秒氧气。</p>',
    [['重新下潜',start,'primary'],['回首页',home]])
}
function controls() {
  const down=(...codes)=>codes.some(k=>keys.has(k))
  const active=[...pointers.values()]
  const cursor=active.find(p=>p.action==='aim')||tapAim
  return {
    dx:stickX+Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft')),
    dy:stickY+Number(down('KeyS','ArrowDown'))-Number(down('KeyW','ArrowUp')),
    fire:tapFire||down('KeyJ','KeyF')||active.some(p=>p.action==='fire'||p.action==='aim'),
    boost:tapDash||down('Space','ShiftLeft')||active.some(p=>p.action==='rush'),
    aim:cursor?[camX+cursor.x*W*2/innerWidth,camY+cursor.y*H*2/innerHeight]:null
  }
}
function input(e) {
  const p=pointers.get(e.pointerId)
  if(!p) return
  p.x=e.clientX
  p.y=e.clientY
  if(p.action==='stick') {
    const r=$('stick').getBoundingClientRect()
    const x=p.x-r.left-r.width/2, y=p.y-r.top-r.height/2
    const d=Math.max(r.width*.32,Math.hypot(x,y))
    stickX=x/d
    stickY=y/d
    $('stick').firstElementChild.style.transform='translate('+stickX*75+'%,'+stickY*75+'%)'
  }
}
function release(e) {
  const p=pointers.get(e.pointerId)
  if(!p) return
  pointers.delete(e.pointerId)
  if(p.action==='stick') {
    stickX=stickY=0
    $('stick').firstElementChild.style.transform=''
  } else if(p.action!=='aim') $(p.action).classList.remove('pressed')
}
for(const el of [canvas,$('fire'),$('rush'),$('stick')]) {
  el.onpointerdown=e=>{
    if(screenMode!=='dive'||e.button!==0) return
    e.preventDefault()
    const action=el===canvas?'aim':el.id
    if([...pointers.values()].some(p=>p.action===action)) return
    el.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{action})
    input(e)
    if(action==='aim') tapAim={...pointers.get(e.pointerId)}
    if(action==='fire'||action==='aim') tapFire=true
    if(action==='rush') tapDash=true
    if(action==='rush'||action==='fire') el.classList.add('pressed')
  }
  el.onlostpointercapture=release
}
window.addEventListener('pointermove',input)
window.addEventListener('pointerup',release)
window.addEventListener('pointercancel',release)
window.addEventListener('pointerdown',e=>{
  unlock()
  if(e.target.closest('button')) fx(620,390,.07,'triangle')
})
window.addEventListener('keydown',e=>{
  unlock()
  const code=e.code
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(code)) e.preventDefault()
  if(e.repeat) return
  if(code==='Escape'||code==='KeyP') {
    if(paused) page('dive')
    else if(screenMode==='dive') pause()
    else if(screenMode==='guide') home()
    else if(screenMode==='book') returnTo==='dock'?dock():home()
  } else if((code==='Enter'||code==='Space')&&screenMode==='cooking') {
    e.preventDefault()
    serve()
  } else if((code==='Enter'||code==='Space')&&screenMode==='home'&&document.activeElement.tagName!=='BUTTON') {
    e.preventDefault()
    start()
  } else if(screenMode==='dive') {
    keys.add(code)
    if(code==='KeyJ'||code==='KeyF') tapFire=true
    if(code==='Space'||code==='ShiftLeft') tapDash=true
  }
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',()=>{clearInput();pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden) {clearInput();pause()}})
$('start').onclick=start
$('guide').onclick=guide
$('book').onclick=book
$('pause').onclick=pause
$('sound').onclick=()=>{
  muted=!muted
  if(!muted) {unlock();fx(300,730)}
  setIcon('sound',muted?'mute':'sound',muted?'开启音效':'关闭音效')
  save()
}
$('full').onclick=async()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {notify('当前浏览器不支持全屏')}
}
document.addEventListener('fullscreenchange',()=>{
  const full=!!document.fullscreenElement
  setIcon('full',full?'exit':'full',full?'退出全屏':'进入全屏')
})
function update(steps) {
  if(!steps || !['dive','cooking'].includes(screenMode)) return
  const prev=s
  s=run.swim(steps,controls())
  tapFire=tapDash=false
  tapAim=null
  if(prev.phase==='cooking') {marker();return}
  if(s.phase==='rescued') return rescued()
  if(s.phase==='cooking') return cook()
  if(s.phase==='dock') return dock()
  if(s.reload>prev.reload) fx(290,73,.09,'triangle')
  if(s.dash>prev.dash) fx(130,440,.18)
  if(s.hurt>prev.hurt) {fx(138,46,.19,'sawtooth');pop('扎心了！ 氧气 −6 秒')}
  else if(s.bag.length>prev.bag.length) {
    const k=s.bag.at(-1)
    fx(560,1150,.17)
    pop(names[k]+(s.order===k?' ×2':'')+'  +'+run.prices[k]*(s.order===k?2:1))
  } else if(s.treasure>prev.treasure) {fx(370,950);pop('捞到私房钱！ +35')}
  else if(s.air>prev.air) {fx(290,890);pop('满血吸氧！')}
  else if(s.air<600&&Math.floor(s.air/60)!==Math.floor(prev.air/60)) fx(410,370,.08)
  hud()
}
function hud() {
  const pct=s.air/s.tank
  $('air').textContent=Math.ceil(s.air/60)+'s'
  $('gauge').firstElementChild.style.width=pct*100+'%'
  $('gauge').classList.toggle('low',s.air<720)
  $('bag').textContent=s.bag.length+' / '+s.capacity
  $('money').textContent=s.total
  $('meters').textContent=(s.y/20).toFixed(1)+' m'
  $('location').textContent=depths[Math.floor(s.y/600)]
  $('rush').style.opacity=s.cooldown ? .55 : 1
  let hint=s.y>1340?'海域中央 · 甲方大王鱿出没':'今日双倍 · '+names[s.order]
  if(s.tick<390 && !s.bag.length) hint=touchMode()?'左摇杆游动　按住右侧搋子抓鱼':'WASD 游动　按住 J 抓鱼　空格冲刺'
  if(s.total>0&&s.y<280) hint='↑ 向上游出水面，摆摊卖鱼'
  if(s.bag.length===s.capacity) hint='鱼篓满了！ ↑ 上浮摆摊'
  if(s.air<720) hint='氧气告急！ ↑ 立即上浮'
  $('hint').classList.toggle('warn',s.air<720)
  $('hint').textContent=hint
}
function touchMode() {return navigator.maxTouchPoints>0||mobile||matchMedia('(pointer:coarse)').matches}
function world(t) {
  const y0=clamp(s.y-H*.97,-90,Math.max(-90,1850-H*2))
  camX=clamp(s.x-W,Math.min(0,720-W),Math.max(720-W,1440-2*W))
  camY=y0
  const depth=Math.max(0,y0/1260)
  pen.drawImage(water,0,0)
  shimmer(W,H,t,27)
  if(depth>0) box('rgba(21,6,76,'+Math.min(.84,depth*.74)+')',0,0,W,H)
  bubbles(W,H,t,17)
  const px=x=>round((x-camX)/2), py=y=>round((y-camY)/2)
  if(y0<0) {
    wash(0,py(0),['#68e4fe','#ffe997'])
    box('#0aa1c3',0,py(0)-7,W,8)
    pen.drawImage(waterline,0,py(0)-6)
    for(let i=0;i<W;i+=4) box('#defff4',i,py(0)-6+sin(i*.12+t*3),4,2)
  }
  for(let i=0;i<6;i++) {
    stamp(ledge,px(24),py(270+i*280),1,1)
    stamp(ledge,px(1416),py(390+i*280),1,-1)
  }
  for(const a of s.actors) if(a.kind===11) stamp(ledge,px(a.x)-12,py(a.y)+19,.68)
  pen.drawImage(bottom,px(-60),py(1850)-115)
  const f=Math.floor(t*8)%8
  for(const [i,a] of s.actors.entries()) {
    const x=px(a.x), y=py(a.y)
    if(!a.hp || x< -50||x>W+50||y< -50||y>H+50) continue
    const boss=a.kind===8
    const frames=creatures[a.kind]
    const size=boss ? .94 : a.kind>=9 ? .77 : .63+.067*Math.floor(a.kind/3)
    if(a.kind>=10 || a.kind===s.order) star(x-9,y-14,2+round(sin(t*4)),sun)
    if(a.flash>0) pen.globalAlpha=.54
    stamp(frames[(f+i)%frames.length],x,y,size,a.facing)
    pen.globalAlpha=1
    if(a.max>1 && (a.hp<a.max||boss)) {
      const len=boss?51:17, by=y-(boss?53:16)
      box(navy,x-len/2-1,by-1,len+2,4)
      box(boss?red:sun,x-len/2,by,len*a.hp/a.max,2)
    }
    if(boss&&s.warning>0) {
      box(red,x-2,y-67,5,8)
      box(red,x-2,y-57,5,2)
    }
    if(i===s.lock) {
      const r=boss?40:18
      for(const j of [-1,1]) for(const l of [-1,1]) {
        const xx=x+j*r, yy=y+l*(r-4)
        for(const [c,w] of [[navy,3],[sun,2]]) line(c,w,xx-j*5,yy,xx,yy,xx,yy-l*5)
      }
    }
  }
  const x=px(s.x), y=py(s.y)
  for(let i=0;i<5;i++) {
    const r=(t*.67+i*.2)%1
    bubble(x+s.facing*(12+sin(r*12)*3-r*24),y-8-r*44,i%3,true)
  }
  if(s.dash) for(let i=0;i<5;i++) bubble(x-38*s.facing+sin(i+t*2)*15,y-10+i*5,3,true)
  if(s.hurt>0&&s.hurt%10<4) pen.globalAlpha=.5
  stamp((s.air<720?scared:uncle)[f],x,y,.46,s.facing)
  pen.globalAlpha=1
  if(s.shot) {
    const xx=px(s.shot.x), yy=py(s.shot.y)
    line(navy,2,x+17*s.facing,y+13,xx,yy)
    line('#ffed91',1,x+17*s.facing,y+13,xx,yy)
    oval(navy,xx,yy,6)
    oval(red,xx,yy,4)
    box('#ffdfaf',xx-2,yy-3,3)
  }
  for(const p of s.ink) {
    oval('#c34ec3',px(p.x),py(p.y),9)
    oval(navy,px(p.x),py(p.y),7)
    box('#d07bf4',px(p.x)-4,py(p.y)-4,4,2)
  }
  if(s.hurt>78) box('#ff435334',0,0,W,H)
  show('pop',popupUntil>clock)
  $('pop').style.left=clamp(x/W*100,26,74)+'%'
  $('pop').style.top=clamp((y-38)/H*100,22,78)+'%'
}
function frame(time) {
  const dt=last?Math.min(.1,(time-last)/1000):0
  last=time
  if(!paused&&!document.hidden) {
    clock+=dt
    carry+=dt*60
    const steps=Math.min(6,Math.floor(carry))
    carry-=steps
    update(steps)
  }
  if(['dive','pause'].includes(screenMode)) world(clock)
  else if(['dock','cooking','rescued'].includes(screenMode)) pen.drawImage(sunset,0,0)
  else {
    pen.drawImage(menuSea,0,0)
    titleScene(W,H,clock,mobile)
  }
  requestAnimationFrame(frame)
}
try {
  const data=JSON.parse(localStorage.getItem(key))
  profile=data?.profile||{}
  muted=data?.muted===true
} catch {notify('本页暂时无法读取存档')}
if(muted) setIcon('sound','mute','开启音效')
createRun()
resize()
window.addEventListener('resize',resize)
window.addEventListener('pagehide',e=>{if(!e.persisted)run.free()})
home()
requestAnimationFrame(frame)
