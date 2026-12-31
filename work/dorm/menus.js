function heading(str,y,size){
  label(str,W/2,y+6,size,'#c45538',ink,13)
  label(str,W/2,y,size,cream,ink,7)
  label(str,W/2,y,size,cream,cream,1)
}
function selectMenu(t){
  backdrop('night',nightSky)
  const top=tall?H/2-459:82
  heading('今晚睡哪间？',top,tall?52:56)
  label('守到早上 6 点，或打退最后一轮宿管',W/2,top+64,25,'#dadcff')
  for(let i=0;i<3;i++){
    const n=nights[i],x=tall?360:255+i*385,y=tall?top+235+i*261:399
    const w=tall?612:344,h=tall?230:407,id='night'+i
    const c=n.color
    box(x-w/2,y-h/2+10,w,h,27,'#161031',ink,6)
    box(x-w/2,y-h/2,w,h,27,grad(y-h/2,h,c,'#443675','#2c234e'),hover===id?cream:c,6)
    const px=tall?x-183:x, py=tall?y+13:y-55
    glow(px,py,154,c+'ba')
    layer(px,py,tall?.51:.62,sin(t*2+i)*.05,()=>rooster(t,i,0,.17))
    const lx=tall?x+88:x
    const ly=tall?y-70:y+53
    box(tall?x-262:x-71,tall?y-112:y-186,142,40,18,'#251b43',null)
    label(n.room+'  '+['入门','进阶','地狱'][i],tall?x-191:x,tall?y-91:y-165,21,cream)
    label(n.name,lx,ly,35,cream,ink,6)
    label(n.rule,lx,ly+44,22,'#e2dfff')
    const btnY=ly+101
    box(lx-129,btnY-26,258,57,19,i===0?yellow:c,ink,4)
    if(records[i]){
      for(let j=0;j<3;j++)medal(lx-92+j*35,btnY,15,j<records[i])
      label('再来  ›',lx+56,btnY+1,24,ink)
    }else label('入住  ›',lx,btnY+1,26,ink)
    target(id,'入住'+n.room,x-w/2,y-h/2,w,h,()=>begin(i))
  }
  circleButton('back','回到首页',48,47,'‹',()=>go('home'))
  soundButton(W-48,47)
}
function helpMenu(){
  backdrop('night',nightSky)
  const y=H/2
  heading('装睡生存指南',y-(tall?435:294),46)
  const lines=[
    ['床','睡觉赚金币','点床升级，加快每秒收入。'],
    [0,'先买拖鞋炮','点商店自动放置，也能先点空位。'],
    [2,'充电宝产电','攒电上键盘炮，冰可乐减慢出拳。'],
    [4,'别让门被砸烂','点门升级。补门可恢复四成耐久。'],
    [5,'重拳前装死','两秒内反弹伤害，冷却十四秒。']
  ]
  for(let i=0;i<lines.length;i++){
    const [icon,title,body]=lines[i],cy=y+(i-2)*(tall?142:90)-16
    const w=tall?644:952
    box(W/2-w/2,cy-(tall?62:39),w,tall?124:78,18,'#2d2255','#7865ac',3)
    layer(W/2-w/2+60,cy,icon==='床'?.205:.49,.05,icon==='床'?()=>capy(1,'sleep'):icons[icon])
    if(tall){
      label(title,164,cy-24,28,yellow,null,0,'left')
      label(body,164,cy+23,24,cream,null,0,'left',492)
    }else{
      label(title,410,cy,25,yellow)
      label(body,555,cy,23,cream,null,0,'left')
    }
  }
  if(!tall)label('快捷键    B 床    D 门    1–4 建造    Q 补门    E 装死    空格 暂停',W/2,y+226,19,'#d3caf9')
  cta('back','知道了',W/2,y+(tall?405:293),282,65,'gold',()=>go(helpFrom))
}
const gifts=[
  ['梦里暴富','每秒多赚 5 金币',()=>coin(0,0,46)],
  ['暴躁室友','所有炮台伤害 +30%',slipper],
  ['万能胶带','补门立即就绪，冷却变 12 秒',tape],
  ['满电开喷','电力 +50，键盘炮伤害 +50%',keys]
]
function delivery(){
  const y=H/2
  heading('叮！深夜外卖',y-(tall?386:233),49)
  label('选一份本局加成  ·  计时已暂停',W/2,y-(tall?310:163),24,cream)
  s.offer.forEach((gift,i)=>{
    const [title,body,icon]=gifts[gift]
    const x=tall?360:246+i*394,cy=tall?y-154+i*217:y+56
    const w=tall?630:376,h=tall?187:304
    box(x-w/2,cy-h/2,w,h,25,grad(cy-h/2,h,'#5a478d','#30274f'),hover==='take'+i?cream:colors[gift],6)
    layer(x-(tall?214:0),cy-(tall?0:57),1.05,-.16,icon)
    const tx=tall?x+55:x,ty=tall?cy-25:cy+42
    label(title,tx,ty,33,yellow,ink,5)
    label(body,tx,ty+51,23,cream,null,0,'center',tall?428:347)
    target('take'+i,'选择'+title,x-w/2,cy-h/2,w,h,()=>action('take',{gift}))
  })
}
function dialog(){
  fill(0,0,W,H,'#100d2ccf')
  if(screenName==='play'){delivery();return}
  const pauseMode=screenName==='pause',win=s.outcome==='won'
  const x=W/2,y=H/2, title=pauseMode?'暂停查寝':win?'装睡大成功！':'被抓包了！'
  box(x-298,y-299,596,598,36,grad(y-302,606,'#6552a1','#33275d'),ink,11)
  box(x-290,y-291,580,582,29,null,'#9084d1',4)
  heading(title,y-231,47)
  if(pauseMode){
    label(nights[s.stage].room+' 寝室   ·   查寝 '+Math.max(1,s.wave)+'/5',x,y-158,26,yellow)
    const bonuses=gifts.filter((_,i)=>s.perks[i]).map(v=>v[0])
    label(bonuses.join('  ·  ')||'守到 06:00，或击退最后一轮',x,y-105,23,cream)
    cta('resume','继续装睡',x,y-16,393,70,'gold',resume)
    cta('retry','重新开局',x,y+83,393,66,'purple',()=>begin(s.stage))
    cta('menu','返回首页',x,y+178,393,66,'purple',home)
    circleButton('help','玩法说明',x-61,y+252,'?',()=>go('help'))
    soundButton(x+61,y+252)
  }else{
    layer(x,y-92,.53,.05,()=>capy(1,win?'sleep':'caught'))
    if(win)for(let i=0;i<3;i++)medal(x-70+i*70,y-8,30,i<score())
    label(win?(s.boss===0?'鸡哥破防，提前下班！':'天亮了，保住了！'):'鸡哥：手机交一下。',x,y+48,28,yellow)
    label('守了 '+(s.tick/20).toFixed(1)+' 秒   ·   击退 '+s.defeated+' 次',x,y+95,23,cream)
    if(!win)label(s.charge?'看到重拳提示，马上点「装死」。':'试试升级床，再造充电宝和键盘炮。',x,y+135,21,'#d4cdff')
    else label('守住 +1 星  ·  全退 +1 星  ·  门剩半血 +1 星',x,y+135,20,'#d4cdff')
    cta('retry','再睡一局',x-132,y+214,231,68,'gold',()=>begin(s.stage))
    cta('select','换间寝室',x+132,y+214,231,68,'purple',()=>{home();go('select')})
  }
}
