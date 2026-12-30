const $=s=>document.querySelector(s)
const ui=$('#ui'),labels=$('#labels'),overlay=$('#overlay')
const names=['鹅霸天','拆迁柴','奶茶熊','蛙神医','猪头三','猪大王','芋泥猪']
const jobs=['近战先锋 · 抡勺冲锋，攻速最快','重装拆迁 · 优先抡塔，拆楼伤害高','远程输出 · 珍珠弹会溅射周围敌人','随队治疗 · 大葱回血，落单也能打']
const jokes=['拿下食堂，给我加蛋！','我拆的是违建，真的。','三分糖，七分弹药。','大葱蘸酱，包治饿病。']
const colors=['red','blue','purple','green']
const places=['村口大食堂','摸金小铺','躺平稻田','干饭营','铁锅大炮','咕咕箭塔']
const features=['全队攻击和生命随食堂等级提升。守村时一定要保住它！','自动攒金币，金币用来建造和升级。','自动攒米饭，米饭用来招募永久队员。','每次升级增加 3 个出战名额。','瞄准最近的敌人，一炮轰飞一片。','射程更远，擅长收拾落单的敌人。']
const raids=['摸鱼新村','真香小镇','加班地狱','躺赢山庄','暴富大队','猪总食堂']
const guards=['蹭饭小分队','白嫖大队','夜宵突袭','抢碗天团','干饭特种兵','全猪总动员']
const quests=['收一次菜','建造或升级一次','招募一名队员','出征赢一次','守住一次食堂']
const storage='thinkbeyond.goose.v1'
let game,state,stamp=Date.now(),muted=false,noSave=false,panel='',moving=-1,hovered=-1
let speed=1,chosen=0,clock=0,toastTimer,audio,prior=performance.now(),lastHit=0
try{
  const raw=localStorage.getItem(storage)
  if(raw){
    const record=JSON.parse(raw)
    if(!record.save||!Number.isFinite(record.stamp))throw Error()
    game=weft.newVillage(record.save)
    stamp=record.stamp
    muted=Boolean(record.muted)
  }
}catch{noSave=true}
game??=weft.newVillage()
state=game.state
function persist(){
  if(noSave)return
  try{localStorage.setItem(storage,JSON.stringify({save:state.save,stamp,muted}))}
  catch{noSave=true;toast('当前浏览器无法保存进度')}
}
function toast(msg){
  const el=$('#toast')
  el.textContent=msg
  el.classList.add('on')
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>el.classList.remove('on'),1950)
}
function sound(key){
  if(!audio||muted)return
  const t=audio.currentTime
  if(key==='boom'&&t-lastHit<.092)return
  if(key==='boom')lastHit=t
  const [start,end,duration,shape]=({coin:[887,1560,.15,'sine'],hit:[210,68,.09,'square'],
    go:[332,673,.29,'triangle'],boom:[117,24,.31,'sawtooth'],duck:[519,314,.19,'sawtooth'],
    win:[448,1180,.47,'triangle']})[key]||[371,588,.071,'sine']
  const osc=audio.createOscillator(),amp=audio.createGain()
  osc.type=shape
  osc.frequency.setValueAtTime(start,t)
  osc.frequency.exponentialRampToValueAtTime(end,t+duration)
  amp.gain.setValueAtTime(.001,t)
  amp.gain.linearRampToValueAtTime(shape==='sawtooth'?.042:.116,t+.012)
  amp.gain.exponentialRampToValueAtTime(.001,t+duration)
  osc.connect(amp).connect(audio.destination)
  osc.start()
  osc.stop(t+duration)
}
function act(type,opts={}){
  try{state=game.act({type,...opts})}
  catch(e){toast(e.message);return false}
  if(type!=='time'||state.battle?.finished)persist()
  syncWorld()
  return true
}
const button=(code,html,style='',disabled=false)=>'<button class="'+style+'" data-do="'+code+'" '+(disabled?'disabled':'')+'>'+html+'</button>'
const btn=(code,text,style='',disabled=false)=>button(code,text,'act '+style,disabled)
const square=(code,art,title,style='brown')=>'<button aria-label="'+title+'" data-do="'+code+'" class="square '+style+'">'+icon(art)+'</button>'
const stars=n=>'<div class="starline">'+'★'.repeat(n)+'<i>'+'★'.repeat(3-n)+'</i></div>'
const tab=(code,art,name,color)=>button(code,art+'<span>'+name+'</span>','tab '+color)
const amount=(kind,value)=>icon(kind)+' '+value.toLocaleString('en-US')
const sum=a=>a.reduce((a,b)=>a+b,0)
const myStage=id=>(id<6?raids:guards)[id%6]
function troops(b){
  const a=b?b.pool:state.save.army
  const cards=a.map((n,i)=>button((b?'select:':'unit:')+i,pic(portraits[i])+'<em>×'+n+'</em><b>'+names[i]+'</b>',
    'troop '+colors[i]+(b&&i===chosen?' chosen':''),!n)).join('')
  const label=b?'':'<div class="camp">干饭小队　'+sum(a)+' / '+state.capacity+'</div>'
  return '<div class="squad">'+label+cards+'</div>'
}
function home(){
  const s=state.save
  const profile='<div class="profile">'+button('guide',pic(portraits[0])+'<b class="badge">'+s.built[0]+'</b>','avatar')+
    '<div><div class="name">干饭第一村</div>'+button('progress',amount('trophy',sum(s.stars))+' / 36','score')+'</div></div>'
  const counters=['coin','rice'].map((k,i)=>button('store:'+i,amount(k,i?s.rice:s.gold)+'<i>'+icon('plus')+'</i>','counter')).join('')
  const wallet='<div class="wallet">'+counters+'<div class="tools">'+square('sound',muted?'mute':'sound',muted?'开启音效':'静音')+square('settings','book','玩法与设置')+'</div></div>'
  const side='<div class="side">'+button('quests',icon('quest')+'<span>任务</span>','square '+(s.quests.includes(1)?'notify':''))+
    button('roster',pic(portraits[3])+'<span>图鉴</span>','square green')+'</div>'
  const dock='<div class="dock"><div class="actionBar">'+tab('build',icon('build'),'建造','')+tab('recruit',pic(portraits[1]),'招募','green')+'</div>'+
    troops()+'<div class="actionBar">'+tab('defend',icon('shield'),'守村','blue')+tab('raid',icon('sword'),'出征','red major')+'</div></div>'
  ui.innerHTML=profile+wallet+(moving<0?side+dock:'<div class="controls">'+btn('cancel','取消搬家','red')+'</div><div class="hint">点选新地块，已有建筑会互换</div>')+
    '<div class="zoom">'+button('in','＋')+button('out','−')+'</div>'
  layoutLabels()
}
function layoutLabels(){
  const s=state.save
  if(state.battle){labels.innerHTML='';return}
  function at(x,y,z,code,html,style){
    const [l,top]=screen(x,y,z)
    return '<button class="'+style+'" style="left:'+l+'px;top:'+top+'px" data-do="'+code+'">'+html+'</button>'
  }
  if(moving>=0){
    labels.innerHTML=state.sites.map(([x,z],i)=>at(x,.87,z,'place:'+i,s.slots[moving]===i?'原位':icon('plus'),'site green')).join('')
    return
  }
  let html=''
  s.built.forEach((lv,i)=>{
    if(!lv)return
    const [x,z]=state.sites[s.slots[i]],k=state.types[i]
    html+=at(x,0,z+(k===0?2.01:1.687),'house:'+i,places[k]+'<span>Lv.'+lv+'</span>','mark')
    if(i===1||i===2){
      const a=i-1
      html+=at(x,4.439,z,'collect',icon(i===1?'coin':'rice')+'<span id="stock'+a+'">'+s.stock[a]+'</span>','collect')
    }
  })
  const [x,y]=screen(-2.064,2.42,2.794)
  if(s.slots[0]===0&&size.w>size.h&&size.h>440)html+='<button class="chat" data-do="unit:0" style="left:'+x+'px;top:'+y+'px">饿了，干一架！</button>'
  labels.innerHTML=html
}
function battleHud(){
  const b=state.battle
  const info=b.defense?'守住食堂 · 第 '+Math.max(1,b.wave)+'/3 波':'拆掉敌方食堂'
  const hint=b.defense?'点村内空地布防，扛住三波蹭饭猪':b.elapsed===0?'选兵后点虚线外投放，或点全军出击':'点虚线外继续投兵'
  const action=btn('speed',speed+'×','blue')+square('pause','pause','暂停')
  ui.innerHTML='<div class="battleHud"><div><div class="name">'+myStage(b.stage)+'</div><div id="stars">'+stars(b.stars)+'</div></div>'+
    '<div class="center stroke"><span id="time">'+Math.ceil(b.left)+' 秒</span><small id="mission">'+info+'</small></div><div class="tools">'+action+'</div></div>'+
    '<div id="tip" class="hint" '+(sum(b.pool)?'':'hidden')+'>'+hint+'</div><div class="controls">'+troops(b)+
    button('rush',icon('sword')+'全军出击','tab red',!sum(b.pool))+
    button('rage',icon('hot')+'<span id="rage">爆辣狂暴</span>','tab purple',b.used)+'</div>'+
    '<div class="side" id="finish" '+(b.stars&&!b.defense?'':'hidden')+'>'+btn('finish','收兵','green')+'</div>'
}
function modal(id,title,body,wide=false,lock=false){
  panel=id
  overlay.hidden=false
  overlay.innerHTML='<section class="panel '+(wide?'wide':'')+'" role="dialog" aria-modal="true" aria-label="'+title+'"><h2 class="title">'+title+'</h2>'+
    (lock?'':square('close','close','关闭','red close'))+'<div class="scroll">'+body+'</div></section>'
}
function close(){
  overlay.hidden=true
  overlay.innerHTML=''
  panel=''
  prior=performance.now()
}
function inspect(i){
  const k=state.types[i],lv=state.save.built[i],cost=state.costs[i]
  const info=['全队攻击 +'+(lv-1)*14+'% · 生命 +'+(lv-1)*14+'%','每秒 '+state.rates[0]+' 金币','全村每秒 '+state.rates[1]+' 碗饭','队伍上限 '+state.capacity+' 人','范围炮击 · 射程 6.2','单体速射 · 射程 7.6'][k]
  modal('house',places[k]+(lv?'　Lv.'+lv:''),pic(tiles[k]).replace('<img','<img class="detail"')+'<p>'+features[k]+'</p><h3>'+(lv?info:'新建后立即生效')+'</h3><br><div class="row">'+
    (lv?btn('move:'+i,'搬家','blue'):'')+btn('upgrade:'+i,(lv===5?'已满级':(lv?'升级 ':'建造 ')+amount('coin',cost)),'green',lv===5)+'</div>')
}
function unit(i){
  const s=state.save
  modal('unit',names[i],'<div class="avatar '+colors[i]+'" style="width:10rem;height:10rem;margin:.5rem auto 1.5rem">'+pic(portraits[i])+'</div><h2>“'+jokes[i]+'”</h2>'+
    '<p>'+jobs[i]+'</p><p>已加入 '+s.army[i]+' 人 · 队伍 '+sum(s.army)+' / '+state.capacity+'</p><div class="row">'+btn('recruit','全队','blue')+btn('hire:'+i,'招募 '+amount('rice',state.prices[i]),'green')+'</div>')
}
function roster(isHire){
  const s=state.save
  const rows=jobs.map((j,i)=>'<div class="line">'+pic(portraits[i])+'<div><b>'+names[i]+' × '+s.army[i]+'</b><small>'+j+'</small></div>'+
    (isHire?btn('hire:'+i,amount('rice',state.prices[i]),'green'):btn('unit:'+i,'查看',colors[i]))+'</div>').join('')
  modal(isHire?'recruit':'roster',isHire?'招募队员':'干饭图鉴',rows+'<p>队伍 '+sum(s.army)+' / '+state.capacity+' · 永久入队，每局满员出发</p>'+
    (sum(s.army)>=state.capacity?btn('house:3','升级干饭营','blue'):''))
}
function stages(def){
  const s=state.save
  const list=def?guards:raids
  const grid=list.map((n,i)=>{
    const j=i+(def?6:0),locked=i&&!s.stars[j-1]
    return button('start:'+j,pic(portraits[i===5?5:i%2?6:4])+'<strong>'+(i+1)+'. '+n+'</strong>'+(locked?'<small>通过前一关解锁</small>':stars(s.stars[j])), 'stage '+(def?'blue':'red'),locked)
  }).join('')
  modal(def?'defend':'raid',def?'守村大作战':'隔壁村踢馆','<div class="grid">'+grid+'</div><p>'+(def?'三波来袭，保住食堂。建筑战后自动复原。':'60 秒内拆掉食堂，拆光全村拿三星。')+'</p>点关卡开战 · 首胜额外奖励 '+amount('coin',200)+' '+amount('rice',150),true)
}
function board(){
  const s=state.save
  modal('quests','村长任务',quests.map((q,i)=>'<div class="line"><div><b>'+q+'</b><small>'+amount('coin',150)+'　'+amount('rice',100)+'</small></div>'+
    btn(s.quests[i]===1?'claim:'+i:['collect','build','recruit','raid','defend'][i],['去完成','领奖','已领取'][s.quests[i]],s.quests[i]===1?'green':'',s.quests[i]===2)+'</div>').join(''))
}
function start(stage){
  if(!act('start',{stage,seed:(Date.now()>>>0)}))return
  speed=1
  chosen=0
  close()
  layoutLabels()
  battleHud()
  sound('go')
}
function pause(){
  if(!state.battle||panel)return
  modal('pause','先歇一口气','<p>重开或撤退不会损失兵力。</p><div class="row">'+btn('quit','撤退','red')+btn('retry','重开','blue')+btn('close','继续','green')+'</div>')
}
function result(){
  const b=state.battle,win=b.stars>0,all=state.save.stars.every(Boolean)
  sound(win?'win':'boom')
  const desc=b.defense?'食堂幸存得一星，血量过半、全村无损各加一星。':'拆掉食堂得一星，摧毁七成和全部建筑各加一星。'
  modal('result',win?(all?'干饭之王！':b.defense?'食堂保住啦！':'这顿我请！'):'大意了，没有饭',pic(portraits[win?0:5]).replace('<img','<img class="detail"')+
    stars(b.stars)+'<h2>'+myStage(b.stage)+'</h2><p>'+(win?amount('coin',b.gold)+'　'+amount('rice',b.rice):'试试先招募队员，再开爆辣狂暴。')+'</p><p>'+desc+'</p><div class="row">'+
    btn('quit','回村','blue')+btn('retry','再来一次')+(win&&b.stage%6!==5?btn('next','下一关','green'):'')+'</div>',false,true)
}
function updateBattle(){
  const b=state.battle
  if(b.finished){result();return}
  const update=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value}
  update('#time',Math.ceil(b.left)+' 秒')
  update('#rage',b.rage>0?'爆辣 '+Math.ceil(b.rage)+'s':b.used?'辣完了':'爆辣狂暴')
  if(b.defense)update('#mission','守住食堂 · 第 '+Math.max(b.wave,1)+'/3 波')
  if(!b.defense&&b.stars){
    $('#finish').hidden=false
    if($('#stars').dataset.n!==String(b.stars)){
      $('#stars').innerHTML=stars(b.stars)
      $('#stars').dataset.n=b.stars
    }
  }
}
function perform(code){
  const [action,param]=code.split(':'),i=Number(param)
  const s=state.save,b=state.battle
  switch(action){
    case 'sound':muted=!muted;persist();home();break
    case 'close':if(panel!=='result')close();break
    case 'guide':case 'settings':
      modal('guide','村口争霸：鹅又来啦！','<h3>我是鹅霸天，这村归我罩！</h3><p>点金币或米饭收菜。用金币建房、移动防线，花米饭招募四种队员。升级大食堂能提升全队战力。</p><p>出征时点虚线外投兵，守村时点地面布防。爆辣狂暴每局一次，立刻给在场队员回复 25% 生命，7 秒内移速和伤害提升。</p><p>拖动画面移动，滚轮或 ＋ / − 缩放。战斗中按空格暂停，数字 1–4 选兵，R 全军出击，F 狂暴。</p><p>思无界 ThinkBeyond · 单机离线版<br>'+(noSave?'存档不可用，本次仅在内存中游玩。':'本浏览器自动存档，战斗中途退出会回村。')+'</p><div class="row">'+btn('full',document.fullscreenElement?'退出全屏':'全屏','blue')+btn('close','开饭！','green')+'</div>')
      break
    case 'full':
      if(document.fullscreenElement)document.exitFullscreen()
      else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>toast('此浏览器不支持全屏'))
      else toast('此浏览器不支持全屏')
      close();break
    case 'store':modal('store',i?'米饭仓库':'小金库','<h2 data-stock="'+i+'">'+amount(i?'rice':'coin',s.stock[i])+' / '+state.rates[i]*120+'</h2><p>每秒产出 '+state.rates[i]+'，最多积攒两分钟。<br>点一次就能同时收取金币和米饭。</p><div class="row">'+btn('house:'+(i+1),'去升级','blue')+btn('collect','全部收取','green')+'</div>');break
    case 'collect':
      if(!sum(s.stock)){toast('还在生产，再等一秒');break}
      if(act('collect')){
        sound('coin');close();home()
        for(const index of [1,2]){const [x,z]=state.sites[s.slots[index]];burst(x,3,z,19)}
        toast('金币 +'+s.stock[0]+'　米饭 +'+s.stock[1])
      }
      break
    case 'house':inspect(i);break
    case 'build':
      modal('build','村庄建设','<div class="grid">'+s.built.map((lv,j)=>button('house:'+j,pic(tiles[state.types[j]])+'<strong>'+places[state.types[j]]+'</strong><small>'+(lv?'Lv.'+lv+' · 查看':'新建 '+amount('coin',state.costs[j]))+'</small>','stage '+(lv?'cream':'green'))).join('')+'</div><p>点建筑升级或搬家，调整守村阵型。</p>',true);break
    case 'upgrade':
      if(act('build',{i})){
        const [x,z]=state.sites[s.slots[i]]
        close();home();burst(x,2,z,43);sound('go');toast(places[state.types[i]]+(s.built[i]?'升级成功！':'建好了！'))
      }
      break
    case 'move':moving=i;close();home();break
    case 'place':if(act('move',{i:moving,site:i})){moving=-1;home();toast('搬家完成！')}break
    case 'cancel':moving=-1;home();break
    case 'unit':unit(i);if(!i)sound('duck');break
    case 'recruit':case 'roster':roster(action==='recruit');break
    case 'hire':if(act('recruit',{i})){home();roster(true);sound('go');toast(names[i]+' +1')}break
    case 'quests':board();break
    case 'claim':if(act('claim',{i})){board();home();sound('coin');toast('金币 +150　米饭 +100')}break
    case 'progress':
      modal('progress','干饭荣誉榜','<h2>'+amount('trophy',sum(s.stars))+' / 36</h2><p>出征 '+sum(s.stars.slice(0,6))+' / 18　守村 '+sum(s.stars.slice(6))+' / 18</p><div class="row">'+btn('raid','去出征','red')+btn('defend','去守村','blue')+'</div>');break
    case 'raid':case 'defend':stages(action==='defend');break
    case 'start':start(i);break
    case 'select':chosen=i;battleHud();break
    case 'rush':if(act('rush')){battleHud();sound('go')}break
    case 'rage':
      if(!b.defense&&!b.units.some(u=>u.kind<4)){toast('先投放队员再开狂暴！');break}
      if(act('rage')){battleHud();sound('duck');toast('生命回复！全员爆辣 7 秒！')}break
    case 'pause':pause();break
    case 'speed':speed=speed===1?2:1;battleHud();break
    case 'finish':if(act('finish'))result();break
    case 'retry':case 'next':if(act('leave'))start(b.stage+Number(action==='next'));break
    case 'quit':if(act('leave')){close();home()}break
    case 'in':case 'out':magnify(action==='in'?1.17:1/1.17);break
  }
}
function magnify(factor){
  if(state.battle||panel)return
  zoom=Math.min(1.86,Math.max(.91,zoom*factor))
  if(zoom<=1.01)panX=panZ=0
  positionView()
  layoutLabels()
}
function findAt(x,y){
  ray.setFromCamera(new T.Vector2(x/size.w*2-1,1-y/size.h*2),camera)
  const hit=ray.intersectObjects(world.children.concat(villagers.children),true)[0]
  if(!hit)return ''
  let obj=hit.object
  while(obj.parent!==world&&obj.parent!==villagers)obj=obj.parent
  if(obj.parent===villagers)return 'unit:'+villagers.children.indexOf(obj)%4
  for(const [id,item] of objects)if(item===obj)return 'house:'+id
  return ''
}
function tap(x,y){
  const b=state.battle
  if(!b){
    if(moving>=0)return
    const name=findAt(x,y)
    if(name)perform(name)
    return
  }
  if(!sum(b.pool))return
  const pos=groundAt(x,y)
  if(act('deploy',{kind:chosen,x:pos.x,z:pos.z})){
    if(!state.battle.pool[chosen])chosen=state.battle.pool.findIndex(n=>n>0)
    battleHud()
    sound('go')
  }
}
let drag=null
document.addEventListener('pointerdown',e=>{
  try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
  if(panel||e.target!==view)return
  view.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,startX:panX,startZ:panZ,id:e.pointerId,moved:false}
})
view.addEventListener('pointermove',e=>{
  if(panel||state.battle)return
  if(drag&&drag.id===e.pointerId){
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(Math.hypot(dx,dy)>6)drag.moved=true
    if(drag.moved){
      panX=Math.min(6,Math.max(-6,drag.startX-dx/size.unit))
      panZ=Math.min(5,Math.max(-5,drag.startZ-dy/size.unit/.72))
      positionView()
      layoutLabels()
    }
  }else if(moving<0){
    const name=findAt(e.clientX,e.clientY)
    view.style.cursor=name?'pointer':'grab'
    hovered=name.startsWith('house:')?Number(name.slice(6)):-1
  }
})
view.addEventListener('pointerup',e=>{
  if(drag&&drag.id===e.pointerId&&!drag.moved&&!panel)tap(e.clientX,e.clientY)
  drag=null
})
view.addEventListener('pointercancel',()=>drag=null)
view.addEventListener('wheel',e=>magnify(e.deltaY>0?.925:1.082))
document.addEventListener('click',e=>{
  if(e.target===overlay){perform('close');return}
  const hit=e.target.closest('button')
  if(!hit||!hit.dataset.do||(panel&&!overlay.contains(hit)))return
  sound('tap')
  perform(hit.dataset.do)
})
document.addEventListener('keydown',e=>{
  if(e.repeat)return
  if(e.code==='Escape'||e.code==='Space'){
    e.preventDefault()
    if(panel)perform('close')
    else if(moving>=0)perform('cancel')
    else pause()
  }else if(state.battle&&!panel){
    if(e.code==='KeyR')perform('rush')
    if(e.code==='KeyF'&&!state.battle.used)perform('rage')
    if(/[1-4]/.test(e.key)&&state.battle.pool[+e.key-1])perform('select:'+(+e.key-1))
  }
})
function income(){
  if(state.battle)return
  const seconds=Math.floor((Date.now()-stamp)/1000)
  if(seconds<0){stamp=Date.now();return}
  if(seconds<1)return
  stamp+=seconds*1000
  if(state.save.stock.some((v,i)=>v<state.rates[i]*120)){
    act('income',{seconds:Math.min(120,seconds)})
    if(panel==='store'){
      const idx=$('.scroll h2').dataset.stock
      $('.scroll h2').innerHTML=amount(idx==='1'?'rice':'coin',state.save.stock[idx])+' / '+state.rates[idx]*120
    }
    state.save.stock.forEach((n,i)=>{const el=$('#stock'+i);if(el)el.textContent=n})
  }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();persist()}else income()})
window.addEventListener('pagehide',e=>{persist();if(!e.persisted)game.free()})
window.addEventListener('resize',()=>{resize();layoutLabels();drawScene(clock,0)})
function frame(now){
  const dt=Math.max(0,Math.min(.125,(now-prior)*.001))
  prior=now
  if(!state.battle)income()
  if(!panel){
    clock+=dt
    if(state.battle){
      if(act('time',{dt:dt*speed}))updateBattle()
    }
    drawScene(clock,dt)
  }
  requestAnimationFrame(frame)
}
resize()
syncWorld()
income()
home()
drawScene(0,0)
$('#boot').hidden=true
if(noSave)toast('存档不可用，本次进度仅在内存中保留')
requestAnimationFrame(frame)
