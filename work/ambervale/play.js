'use strict'
;(() => {
const $ = s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const world=$('#world'),ctx=world.getContext('2d',{alpha:false}),decoder=new TextDecoder()
const wasmBytes=Uint8Array.from(atob('__ENGINE__'),x=>x.charCodeAt(0))
const api=new WebAssembly.Instance(new WebAssembly.Module(wasmBytes)).exports
const key='ThinkBeyond.Ambervale.game.v1'
const read=n=>{const p=api.info(n);return decoder.decode(new Uint8Array(api.memory.buffer,p,api.length()))}
const state=(n=0)=>JSON.parse(read(n))
let badSave=false,muted=false,changed=false,notice='',noticeEnd=0,game,menuKey='',bagArt,menuOpen=false
const tell=(msg,time=2000)=>{notice=msg;noticeEnd=performance.now()+time}
function restore(raw){
  const bytes=new TextEncoder().encode(raw)
  if(bytes.length>1e6)return false
  const p=api.reserve(bytes.length)
  new Uint8Array(api.memory.buffer,p,bytes.length).set(bytes)
  return !!api.restore()
}
function save(){
  if(badSave||!changed)return
  try{localStorage.setItem(key,read(1));changed=false}
  catch{tell('浏览器无法存档，请从暂停菜单导出进度',4000)}
}
try{
  const raw=localStorage.getItem(key)
  muted=localStorage.getItem(key+'.mute')==='1'
  if(raw&&!restore(raw)){badSave=true;tell('本机存档异常，已保护原数据。请在暂停菜单导入备份。',8000)}
}catch{tell('存储受限，请从暂停菜单导出进度',6000)}
function image(ptr,w,h){return new ImageData(new Uint8ClampedArray(api.memory.buffer,ptr,4*w*h),w,h)}
function asset(id,w,h){
  const el=document.createElement('canvas');el.width=w;el.height=h
  el.getContext('2d').putImageData(image(api.pixels(id,0),w,h),0,0)
  return el.toDataURL()
}
const sheet=asset(-1,32*28,40),map=asset(-2,400,300)
function icons(root){
  root.querySelectorAll('[data-icon]').forEach(i=>{
    const idx=Number(i.dataset.icon)
    i.style.backgroundImage='url('+sheet+')'
    i.style.backgroundSize='2800% 100%'
    i.style.backgroundPosition=idx*100/27+'% center'
  })
}
const icon=k=>'<i class="art" data-icon="'+k+'"></i>'
function init(){
  game=state(2)
  $('#tools').innerHTML=game.more.tools.map((t,i)=>'<button class="slot" data-do="'+(10+i)+'" aria-label="'+t+'" title="'+(i+1)+' · '+t+'">'+icon(i)+'<small>'+(i+1)+'</small><b></b></button>').join('')
  icons($('#hud'))
}
init()
const keys=new Set(),stick=[0,0],pad=$('#pad'),slots=$$('.slot')
let held=false,audio
function unlock(){
  if(!muted&&window.AudioContext){
    try{if(!audio)audio=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
  }
}
function sfx(n){
  if(muted||!audio||!n)return
  const [hz,end,len]=[[0],[360,510,.065],[670,1090,.13],[185,53,.105],[510,1320,.32],[960,470,.12],[240,62,.24],[350,88,.08]][n]
  const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime
  osc.type=n===3||n===6?'triangle':'sine';osc.frequency.setValueAtTime(hz,t)
  osc.frequency.exponentialRampToValueAtTime(end,t+len)
  gain.gain.setValueAtTime(.055,t);gain.gain.exponentialRampToValueAtTime(.0001,t+len)
  osc.connect(gain).connect(audio.destination);osc.start();osc.stop(t+len)
}
function clear(){held=false;keys.clear();stick.fill(0);pad.firstElementChild.style.transform=''}
function axis(){
  const p=(a,b)=>Number(keys.has(a)||keys.has(b))
  return [stick[0]+p('KeyD','ArrowRight')-p('KeyA','ArrowLeft'),stick[1]+p('KeyS','ArrowDown')-p('KeyW','ArrowUp')]
}
const btn=(id,label,main=false)=>'<button data-do="'+id+'" class="'+(main?'main':'')+'">'+label+'</button>'
const row=(...x)=>'<div class="row">'+x.join('')+'</div>'
const para=x=>'<p>'+x+'</p>'
function panel(s){
  menuOpen=!!s.menu
  $('#veil').hidden=!menuOpen
  if(!menuOpen){menuKey='';return}
  const sig=JSON.stringify([s.menu,s.bag,s.more,s.gold,s.peace,muted])
  if(menuKey===sig)return
  const scroller=$('#panel'),scroll=menuKey?scroller.scrollTop:0
  menuKey=sig;clear()
  const m=s.more
  $('#heading').textContent=['','行囊与装备','拾灯谷地图','守灯人的手记','风铃农舍','松果集市','料理与锻造','拾灯谷 · 已暂停','灯火的归处'][s.menu]
  let html=''
  switch(s.menu){
    case 1:{
      html=para('Lv.'+s.level+'　经验 '+s.xp+' / '+s.next+'　攻击 '+s.damage+'　生命 '+s.hp+' / '+s.max+'　金币 '+s.gold)
      html+='<div class="grid">'+m.names.map((v,i)=>{
        const val=icon(i+8)+'<div>'+v+'<b>× '+s.bag[i]+'</b></div>'
        const action=i<3?20+i:([3,4,5,9,10,11,12].includes(i)?40+i:null)
        return action?'<button class="item" data-do="'+action+'">'+val+'</button>':'<div class="item">'+val+'</div>'
      }).join('')+'</div>'
      html+=para('点种子切换品种，点食物立即食用。当前播种'+m.seeds[s.seed]+'。')
      html+=row(btn(6,'料理与锻造',true),btn(2,'地图'),btn(3,'任务日志'),btn(7,'设置 / 存档'))
      html+=para('菜地 '+m.plots+' 块　收获 '+m.harvest+' 株　钓鱼 '+m.fish+' 条　击败 '+m.kills+' 只　委托 '+m.orders+' 单')
      break
    }
    case 2:{
      const pos=([x,y])=>'left:'+(x+800)/16+'%;top:'+(y+600)/12+'%'
      html='<div id="map"><img id="cart" alt="" src="'+map+'">'+m.places.map((v,i)=>'<button data-do="'+(30+i)+'" style="'+pos(m.dest[i])+'">'+v+'</button>').join('')+'<span style="'+pos(s.pos)+'"></span></div>'
      html+=para('红点是你。点地名自动步行，移动即可取消。农庄、集市、月镜湖都很安全。')
      html+=row(btn(39,'立即回家'),btn(37,'走向任务目标',true))
      break
    }
    case 3:
      html='<h3>'+['壹','贰','叁','肆','伍','终章'][s.stage]+' · '+s.quest+'</h3>'+para(m.details)+para('当前进度　'+s.goal)
      html+=row(btn(37,'前往目标',true),btn(2,'查看地图'))
      html+='<h3>谷地生活</h3>'+para('点菜地依次播种、浇水和收获。赤萝卜、金南瓜、蓝莓浇水后分别需要 28、68、110 秒。成熟不枯萎，收获留种。')
      html+=para('过东桥能遇到怪物，长按空格连续挥剑。出现红圈时向外闪避。夜里怪物更强，力竭后会带着所有物品回家。')
      html+=para('集市每天收购不同物产，雨天鱼获翻倍。空闲时试着寻找散落在谷地四处的宝箱。')
      break
    case 4:
      html=para('门口的风铃轻轻响。睡一觉就到明天早上，恢复全部生命和体力，浇过水的作物也会继续生长。')+row(btn(40,'睡到明早',true),btn(6,'做点吃的'),btn(1,'查看背包'))
      break
    case 5:{
      const [what,n,reward,done]=m.order
      html=para('随身金币　'+s.gold)+row(done?'今天的委托已完成':btn(73,'今日委托　'+what+' ×'+n+'　报酬 '+reward+' 金币',true))
      html+='<h3>买一袋种子</h3>'+row(...[5,14,22].map((v,i)=>btn(60+i,m.names[i]+' · '+v+' 金')))
      html+='<h3>卖一件物产</h3>'+row(...[3,4,5,9,10,12].map((i,j)=>btn(60+i,m.names[i]+' ×'+s.bag[i]+'　卖 '+[12,27,45,5,30,18][j]+' 金')))
      break
    }
    case 6:
      html=para('木材 '+s.bag[6]+'　晶矿 '+s.bag[7]+'　暖锅 '+s.bag[11])+'<h3>野炊 · 每份配方做出两碗暖锅</h3>'+row(btn(80,'赤萝卜 + 野果'),btn(81,'银鳞鱼 + 木材'),btn(82,'金南瓜 + 鸡蛋'))
      html+=para('每碗恢复 65 生命和体力。点鸡收鸡蛋，点灌木摘野果。')+'<h3>装备 · 最高 +8</h3>'
      html+=row(btn(83,'短剑 +'+m.sword+'　升级需 '+(m.sword+3)+' 木材、'+(m.sword+2)+' 晶矿'),btn(84,'护甲 +'+m.coat+'　升级需 '+(m.coat+4)+' 木材、'+(m.coat+1)+' 晶矿'))
      html+=para('每次强化增加 7 攻击或 15 点生命上限。')+row(btn(1,'查看背包'))
      break
    case 7:
      html=para('思无界 ThinkBeyond　·　拾灯谷')+row(btn(0,'继续游戏',true),btn(38,s.peace?'悠闲模式 · 已开':'悠闲模式 · 已关'),btn('sound',muted?'音效 · 关':'音效 · 开'))
      html+=para('悠闲模式下普通怪物只会还击。主线没有期限。')
      html+='<h3>玩法</h3>'+para('点地面移动，点物品走近并互动。WASD 或方向键移动，E 互动，空格攻击，Shift 闪避，F 吃暖锅。')
      html+=para('数字键 1–8 选工具，再按 Q 使用。选锄头或营灯后点安全区空草地即可放置，营灯消耗 2 木材和 1 野果。点水面下竿，提示上钩后再点一次。')
      html+=para('B 背包　M 地图　J 日志　Esc 暂停或返回。手机可用左摇杆和右侧按钮，长按剑连击。')
      html+=row(btn('export','导出存档'),btn('import','导入存档'),btn('reset','新游戏'))
      html+=para('自动存档保存在当前浏览器。换浏览器或移动文件前请导出备份。')
      break
    case 8:
      html=para('风铃响过三次，远处的灯也依次亮了。从今天起，迷路的人只要抬头，就能看见你窗台上那点暖光。')+para('主线完成，获得 300 金币。你仍然可以留在谷里，种一片自己的果园，或走遍还没去过的地方。')+row(btn(0,'继续自由生活',true))
  }
  $('#content').innerHTML=html
  icons($('#content'));scroller.scrollTop=scroll
}
let W=0,H=0,last=0,acc=0,tipEnd=0
function resize(){
  const ratio=innerWidth/innerHeight
  H=Math.min(480,Math.round(Math.min(620/ratio,ratio<1?460:ratio<1.4?318:276)))
  W=Math.min(620,Math.round(H*ratio))
  world.width=W;world.height=H
}
function txt(sel,value){const el=$(sel);if(el.textContent!==String(value))el.textContent=value}
function bar(sel,v,max){
  $(sel+' b').style.width=Math.min(100,100*v/max)+'%'
  if($(sel+' span'))txt(sel+' span',v+' / '+max)
}
function paint(){
  ctx.putImageData(image(api.pixels(W,H),W,H),0,0)
  const s=game=state()
  if(s.sfx)sfx(s.sfx)
  txt('#lv','Lv.'+s.level);txt('#day','第 '+s.day+' 天 · '+s.weather);txt('#gold',s.gold);txt('#clock',s.time)
  txt('#region',s.zone);txt('#tag',s.stage<5?'主线 · '+s.quest:s.quest);txt('#goal',s.goal)
  bar('#stats .hp',s.hp,s.max);bar('.en',s.energy,100);bar('.xp',s.xp,s.next)
  $('#weather').style.filter=s.weather==='晴'?'none':'grayscale(.85) hue-rotate(160deg)'
  $('#boss').hidden=!s.boss;if(s.boss)bar('#boss .hp',...s.boss)
  if(s.started&&!tipEnd)tipEnd=performance.now()+14000
  $('#tips').hidden=!!tipEnd&&performance.now()>tipEnd
  if(s.menu && s.sfx && s.text)tell(s.text,1500)
  if(s.menu&&!menuOpen&&!s.sfx)notice=""
  const msg=performance.now()<noticeEnd?notice:(s.menu?"":s.text)
  $('#toast').hidden=!msg;txt('#toast',msg)
  $('#hint').hidden=!s.hint||s.nav>0||!!s.boss
  if($('#hint').dataset.label!==s.hint){
    $('#hint').dataset.label=s.hint;$('#hint').innerHTML='<kbd>E</kbd>'+s.hint
  }
  slots.forEach((el,i)=>{
    el.classList.toggle('sel',i===s.tool)
    const value=i===2?s.bag[s.seed]:i===6?s.bag[11]:''
    const b=el.querySelector('b')
    if(b.textContent!==String(value))b.textContent=value
  })
  if(bagArt!==s.seed){
    bagArt=s.seed;slots[2].querySelector('i').dataset.icon=8+bagArt;icons(slots[2])
  }
  $('#float').innerHTML=s.floats.map(([[x,y],t,n])=>'<span style="left:'+(50+(x-s.pos[0])*100/W)+'%;top:'+(50+(y-s.pos[1]-50+t)*100/H)+'%;color:'+(n<0?'#ff9184':'#fff093')+'">'+(n>0?'-'+n:n)+'</span>').join('')
  panel(s)
}
function frame(now){
  if(!last)last=now
  acc+=Math.min(150,now-last);last=now
  if(acc>=1000/30){
    while(acc>=1000/30){
      if(!menuOpen&&!document.hidden)api.step(...axis(),Number(held||keys.has('Space')))
      acc-=1000/30
    }
    if(!menuOpen||notice){paint();if(performance.now()>=noticeEnd)notice=''}
    if(game.started&&!menuOpen)changed=true
  }
  requestAnimationFrame(frame)
}
function act(n,x=0,y=0){
  unlock()
  if(n===104)[x,y]=axis()
  if(n===16)notice=''
  if(n==='sound'){muted=!muted;try{localStorage.setItem(key+'.mute',Number(muted))}catch{};paint();return}
  if(n==='export'){
    const a=document.createElement('a');a.download='拾灯谷-第'+game.day+'天.json'
    a.href=URL.createObjectURL(new Blob([read(1)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return
  }
  if(n==='import'){$('#file').click();return}
  if(n==='reset'){
    if(!confirm('确定重新开始？当前进度会被覆盖，建议先导出存档。'))return
    n=106;badSave=false;tipEnd=0
  }
  if(n>=10&&n<=17){
    const tool=slots[n-10]
    if(n===16)notice=''; else if(game.tool===n-10)n=103
    else tell(tool.title.split(' · ')[1]+(n===11||n===17?' · 点空草地':n===12?' · 从背包换种子':''),1100)
  }
  if(n===101||n===105||n===103||n===102||n===0)notice=''
  api.act(n,x,y);changed=true;paint()
  if(n===0||n===106||game.menu)save()
}
$('#file').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file||!confirm('用所选存档替换当前进度？'))return
  if(file.size<=1e6&&restore(await file.text())){
    badSave=false;changed=true;save();tell('已读取存档');paint()
  }else tell('无法识别该存档，原进度已保留')
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-do]')
  if(el&&el.id!=='atk'){
    el.blur()
    const str=el.dataset.do
    act(/^\d+$/.test(str)?Number(str):str)
  }
})
$('#veil').onclick=e=>{if(e.target===$('#veil'))act(0)}
world.onpointerdown=e=>{if(!menuOpen)act(105,e.clientX*W/innerWidth,e.clientY*H/innerHeight)}
$('#atk').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);held=true;act(102)}
$('#atk').onlostpointercapture=()=>{held=false}
pad.onpointerdown=e=>{unlock();pad.setPointerCapture(e.pointerId);move(e)}
function move(e){
  const r=pad.getBoundingClientRect(),dx=e.clientX-r.x-r.width/2,dy=e.clientY-r.y-r.height/2
  const m=Math.max(r.width*.29,Math.hypot(dx,dy));stick[0]=dx/m;stick[1]=dy/m
  pad.firstElementChild.style.transform='translate('+stick[0]*r.width*.29+'px,'+stick[1]*r.width*.29+'px)'
}
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))move(e)}
pad.onlostpointercapture=()=>{stick.fill(0);pad.firstElementChild.style.transform=''}
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  const k=e.code,n={Escape:7,KeyB:1,KeyM:2,KeyJ:3,KeyC:6,KeyE:101,Space:102,KeyQ:103,ShiftLeft:104,ShiftRight:104,KeyF:16}[k]
  if(e.repeat){if(k==='Space')e.preventDefault();return}
  if(menuOpen){if(n&&n<=7){e.preventDefault();act(n===7||game.menu===n?0:n)}return}
  if(n||k.startsWith('Arrow'))e.preventDefault()
  keys.add(k)
  if(n)act(n)
  else if(/^Digit[1-8]$/.test(k))act(9+Number(k.slice(-1)))
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{clear();save()})
addEventListener('pagehide',save)
document.addEventListener('visibilitychange',()=>{clear();last=0;if(document.hidden){save();if(game.started&&!menuOpen)act(7)}})
addEventListener('resize',()=>{resize();paint()})
setInterval(save,4000)
resize();paint();requestAnimationFrame(frame)
})()
