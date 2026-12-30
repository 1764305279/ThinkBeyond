const floors=['','总监办公室','夺命会议室','摸鱼茶水间','复印机房','工位迷宫']
const accents=['','#ff8763','#ee82cb','#6cf5b4','#bb95ff','#72e7ff']
const backdrops=['','#543248','#412e52','#204052','#33335b','#293958']
const perks=[
  ['钉子户','每发伤害 +1','+1',gold],
  ['手速拉满','开火间隔缩短 28%','»',sky],
  ['一键三连','每次多射两发','×3','#ff9078'],
  ['带薪回血','生命上限 +2，额外回 3 血','♥','#ff7586'],
  ['丝滑跑路','冲刺冷却减半','½','#b8f179'],
  ['一穿到底','子弹贯穿敌人','↗',gold],
  ['原地炸毛','冲刺时向四周发射弹幕','✹','#fdaa67'],
  ['暴击反卷','25% 概率双倍伤害','×2','#db98ff'],
  ['摸鱼续命','每累计击退 7 只回 1 血','+♥','#96ffd8']
]

function plant(x,y) {
  at(x,y,1,0,()=>{
    oval(0,2,23,6,'#14112f99')
    for(let i=-2;i<=2;i++)at(0,-12,1,i*.48,()=>{
      path('M0 0Q-18 -23 0 -45Q16 -34 0 0',i%2?'#1ca998':'#69df97',3)
      path('M0 -1V-35',null,2,'#157570')
    })
    path('M-16 -17H16L12 3H-12Z','#cf735d',3)
    box(-19,-21,38,8,'#ffc67c',1,3)
  })
}
function office(s) {
  const f=s.floor, tint=accents[f]
  box(0,0,960,540,'#181632')
  box(24,120,912,404,backdrops[f])
  for(let j=0;j<9;j++)for(let i=0;i<19;i++){
    const x=24+i*48, y=126+j*48
    box(x,y,47,47,(i+j)%2?'#ffffff05':'#1112340b')
    box(x,y,1,48,'#11122a48')
    box(x,y,48,1,'#10142b52')
    box(x+2,y+2,46,1,'#ffffff0b')
    if(sin(i*287+j*45)>.03) {
      box(x+10,y+22,11,2,'#cbc7e50c')
      box(x+24,y+22,3,2,'#cbc7e510')
    }
  }
  // Faint lift markings, pool of window light and stray documents.
  box(26,122,908,395,linear(130,120,'#11102a8c','#16132700'))
  for(const x of [85,604]) path('M'+x+' 135h229l-107 175h-233Z',tint+'0a')
  at(480,322,1,0,()=>{
    oval(0,0,99,99,null,3,tint+'21')
    oval(0,0,93,93,null,1,tint+'1c')
    label('0'+f+'F',0,4,64,tint+'1f')
  })
  for(let i=0;i<11;i++){
    at(65+((i*379+55*f)%815),181+((i*67+31*f)%299),.43,sin(13*i),()=>{
      c.globalAlpha=.32
      paper(0,0,0,1)
    })
  }
  for(const x of [0,930]){
    box(x,93,30,429,'#14172f')
    for(let i=0;i<6;i++){
      box(x+2,102+i*69,24,65,'#403e68',2)
      box(x+5,106+i*69,4,55,'#625686')
      box(x+11,105+i*69,12,57,'#2b2b4f')
    }
    for(const y of [197,345,484])box(x+12,y,11,17,tint,2,3)
  }
  box(0,513,960,27,ink)
  box(0,515,960,4,'#81789b')
  for(let i=0;i<21;i++)box(i*48+1,521,46,19,'#383356',2)
  for(const x of [178,690]){
    for(let i=0;i<6;i++)path('M'+(x+i*17)+' 519l-9 15h10l9 -15Z','#e7a952')
  }
  box(20,51,920,78,'#494466',0,6)
  box(25,120,910,10,'#232040')
  box(25,123,910,3,'#68648a')
  for(const x of [88,576]){
    box(x,49,294,72,linear(49,67,'#574598',tint),0,5)
    at(x,52,1,0,()=>{
      c.beginPath()
      c.rect(0,0,294,66)
      c.clip()
      for(let j=0;j<17;j++){
        const h=25+19*sin(j*78+f)
        box(j*19,66-h,18,h,'#37335c')
        for(let i=0;i<h/7-1;i++)for(let k=0;k<2;k++)
          if(sin(i*91+k*43+j)>0)box(j*19+k*6+4,70-h+i*7,4,4,i%2?tint:gold)
      }
      for(let i=0;i<6;i++){
        box(i*59,0,5,69,ink)
        path('M'+(i*59+8)+' 0h22l-29 57h-17Z','#ffffff10')
      }
      box(0,17,294,4,ink)
    })
    box(x-3,117,300,5,'#9f96bf',1,2)
  }
  // Elevator and call buttons.
  box(414,47,132,84,'#747398',2,4)
  box(421,68,118,61,ink,2)
  for(const x of [425,482]){
    box(x,70,53,59,linear(70,60,'#3b395b','#65658d'))
    box(x+4,70,2,57,'#8583ac')
  }
  box(451,53,58,16,ink,3)
  label('▼  '+f+'F',480,62,12,tint)
  box(548,84,14,26,'#242140',3)
  oval(555,92,3,3,tint)
  oval(555,102,3,3,'#736b9b')
  plant(66,137)
  plant(893,137)
  for(const x of [123,838]){
    box(x-30,53,60,9,tint,3,3)
    box(x-24,56,48,2,white)
  }
}
function furniture(d,i) {
  const {x,y,w,h}=d
  at(x-w/2,y-h/2,1,0,()=>{
    box(-3,9,w+6,h+2,'#0e102953',6)
    box(0,0,w,h,'#593a47',4,4)
    for(let k=0;k<2;k++){
      box(4+k*w/2,h-15,w/2-8,13,'#985c59',2,2)
      box(13+k*w/2,h-11,w/2-27,3,'#e9ab77',1)
    }
    box(0,-8,w,h-9,'#dd8c63',5,4)
    box(3,-6,w-6,4,'#ffd78e',2)
    for(let j=9;j<h-17;j+=12)box(4,j,w-8,1,'#b96556')
    at(w*.31,h-28,1,0,()=>{
      oval(0,1,22,6,'#6f3c46a6')
      box(-10,-8,22,10,'#837eaa',2,3)
      box(-22,-37,44,31,'#b3b4d7',4,3)
      box(-18,-33,36,21,'#232446',2)
      for(let j=0;j<3;j++)box(-14,-29+j*5,11+(j%2)*8,2,i%2?gold:sky)
      box(-19,3,39,10,'#e3e3ee',2,2)
      for(let i=0;i<6;i++)box(i*6-16,5,4,4,'#8382a5')
    })
    if(h>65)at(w-20,15,.34,.27,()=>paper(0,0,0,1))
    at(w-20,h-31,1,0,()=>{
      oval(0,3,11,5,'#844552')
      oval(9,-6,5,6,white,2)
      box(-8,-12,16,15,white,3,2)
      oval(0,-12,8,4,'#643940',2)
      box(-6,-6,12,4,red)
    })
  })
}
function heart(x,y,color) {
  at(x,y,1,0,()=>{
    path('M0 9C-22 -5 -6 -15 0 -7C6 -15 22 -5 0 9Z',color,2)
    if(color===red)oval(-5,-5,2.3,1.6,white)
  })
}
function hud(s,touch) {
  box(0,0,960,51,'#17152d')
  box(0,50,960,3,'#0c0c20')
  box(12,5,42,41,sky,7,2)
  at(32,34,.2,0,()=>actor(s.hero,0,0,0,0,false,false))
  for(let i=0;i<s.max;i++)heart(73+i*22,16,i<s.hp?red:'#4a4567')
  const cd=s.perks.includes(4)?.8:1.6
  label(s.cooldown>0?s.cooldown.toFixed(1)+'s':'冲刺',63,37,13,sky,'left')
  box(98,32,96,9,'#373052',4)
  if(s.cooldown<cd)box(98,32,96*(1-s.cooldown/cd),9,sky,4)
  if(!touch)label('SPACE',201,37,11,'#aaa6c7','left')
  const color=accents[s.floor]
  box(340,9,51,32,color,6)
  label(s.floor+'F',365,26,21,ink)
  label(floors[s.floor],405,26,20,white,'left')
  label(s.floor===1?'BOSS':'第 '+s.wave+' / 2 波',574,26,17,color)
  label('击退',723,26,15,'#b7b1d9')
  label(String(s.kills).padStart(2,'0'),766,26,25,gold)
  if(s.floor===1) {
    const boss=s.enemies.find(e=>e.kind===3)
    if(!boss)return
    box(300,61,360,38,'#15112bf5',8,3)
    label(s.wave===1?'饼王总监':'暴怒总监',357,81,18,gold)
    box(411,74,227,14,'#433055',5)
    box(411,74,227*boss.hp/boss.max,14,red,5)
  }
}

let floorArt, particles=[], shake=0, recoil=0, hurt=0
function resetArt() {
  floorArt=null
  particles=[]
  shake=recoil=hurt=0
}
function spray(kind,p,text,color,n) {
  if(text)particles.push({x:p.x,y:p.y-25,life:.64,total:.64,dx:0,dy:-50,text,color,kind})
  for(let i=0;i<n;i++){
    const a=Math.random()*PI*2, speed=60+Math.random()*145
    particles.push({x:p.x,y:p.y,life:.26,total:.26,dx:cos(a)*speed,dy:sin(a)*speed,color:i%3?color:white,kind})
  }
}
function processEffects(s,dt) {
  shake=Math.max(0,shake-25*dt)
  recoil=Math.max(0,recoil-dt*9)
  hurt=Math.max(0,hurt-dt*3)
  particles=particles.filter(p=>(p.life-=dt)>0)
  for(const p of particles){p.x+=dt*p.dx;p.y+=dt*p.dy}
  for(const {kind,pos,value} of s.effects) {
    if(kind==='fire')recoil=1
    if(kind==='hurt'){shake=7;hurt=1;spray(kind,pos,'-1',red,15)}
    if(kind==='heal')spray(kind,pos,'+1','#73ff9f',9)
    if(kind==='spark')spray(kind,pos,'',sky,3)
    if(kind==='hit')spray(kind,pos,String(value),value>4?gold:white,4)
    if(kind==='dash')spray(kind,pos,'',sky,14)
    if(kind==='stamp')spray(kind,pos,'驳回！',red,18)
    if(kind==='ko'){
      shake=Math.max(shake,2.5)
      spray(kind,pos,['已读不回！','已关机！','洒了！','下班！'][value],gold,14)
    }
  }
  if(s.dash>0)particles.push({x:s.pos.x,y:s.pos.y,life:.13,total:.13,dx:0,dy:0,kind:'ghost'})
}
function warning(e) {
  const {x,y}=e.pos
  if(e.warm>0) {
    oval(x,y+12,30+10*e.warm,14,'#ff5c7240',3,'#ff679c')
    return
  }
  if(e.kind===0||e.timer>.4||e.rush>0)return
  at(x,y,1,e.angle,()=>{
    const w=e.kind===1?135:206
    path('M0 -13H'+w+'V13H0Z','#ff3a5a40')
    for(let i=38;i<w;i+=26)path('M'+i+' -8l10 8-10 8',null,3,'#ff7382')
  })
  label('!',x,y-(e.kind===3?80:60),28,red,'center',5)
}
function drawEnemy(e,t) {
  const {x,y}=e.pos, s=e.kind===3?.84:.43
  oval(x,y+eRadius(e),s*56,s*16,'#13102e88')
  at(x,y,s,0,()=>{
    if(e.warm>0) c.globalAlpha=Math.max(.22,1-e.warm)
    if(e.flash>0)c.globalAlpha=.55
    enemy(e.kind,t+e.id,e.timer<.4)
  })
  if(e.kind!==3 && e.hp<e.max) {
    box(x-18,y-37,36,6,ink,2)
    box(x-16,y-35,32*e.hp/e.max,2,'#ff655b')
  }
}
function eRadius(e) {return e.kind===3?34:17}
function drawHero(s,stride) {
  const {x,y}=s.pos
  oval(x,y+18,23,7,'#0d102aa6')
  at(x,y,1,0,()=>{
    if(s.inv>0) {
      oval(0,-4,30,30,'#77eefe27',2,sky)
      if(sin(s.time*42)>.35)c.globalAlpha=.53
    }
    const left=cos(s.facing)<0
    if(!left)c.scale(-1,1)
    const turn=Math.atan2(-sin(s.facing),Math.abs(cos(s.facing)))
    at(0,0,.245,0,()=>actor(s.hero,s.time,.9*stride,turn,recoil))
    // Gun tip and flash in logical units, with recoil applied.
    if(recoil>.2)at(-5,6,1,turn,()=>burst(-28,0,12*recoil,10*recoil,7,'#fffa98',1.4))
  })
  if(s.elapsed<2.5) {
    path('M'+x+' '+(y-38+sin(s.time*6)*3)+'l-8 -10h16Z',gold,2)
    label('你',x,y-58,14,white,'center',4)
  }
}
function drawShot(b,s) {
  const {x,y}=b.pos
  at(x,y,1,Math.atan2(b.vel.y,b.vel.x),()=>{
    if(b.hostile){
      oval(0,0,12,12,'#ff355632')
      oval(0,0,7,7,red,2,'#671132')
      oval(1,-1,3.6,3.6,'#fff1cd')
    }else{
      path('M-27 0L0 -5V5Z','#ffe36a6b')
      if(s.hero===2)at(0,0,1,s.time*17,()=>path('M-11 -4Q-1 4 10 -5Q6 13 -11 -4Z',gold,2))
      else if(s.hero===1)box(-7,-3,16,6,gold,1,1,'#ff7d2c')
      else path('M-5 -4H4V4H-5',null,3,sky)
    }
  })
}
function renderArena(s,stride,touch,pointer) {
  floorArt??=cache(()=>office(s))
  const t=s.time
  at(0,0,1,0,()=>{
    if(shake)c.translate(sin(120*t)*shake,cos(184*t)*shake)
    c.drawImage(floorArt,0,0,960,540)
    s.desks.forEach(furniture)
    if(s.stamp){
      const {x,y}=s.stamp
      oval(x,y,66,66,'#ff374e49',3,'#ff4e60')
      oval(x,y,66*s.countdown,66*s.countdown,null,3,'#ffb965')
      at(x,y,1,-.27,()=>label('加急',0,0,29,'#ff7989','center',4))
    }
    for(const e of s.enemies)warning(e)
    for(const p of particles)if(p.kind==='ghost')oval(p.x,p.y,18,19,'#7ef8ff80')
    for(const e of s.enemies)drawEnemy(e,t)
    drawHero(s,stride)
    for(const b of s.shots)drawShot(b,s)
    for(const p of particles)if(p.kind!=='ghost')at(p.x,p.y,1,p.text?-.12:p.life*13,()=>{
      c.globalAlpha=Math.min(1,p.life/p.total*2)
      if(p.text)label(p.text,0,0,p.kind==='hit'?16:21,p.color,'center',4)
      else box(-2,-4,4,8,p.color)
    })
  })
  if(hurt>0)box(0,0,960,540,'rgba(255,36,67,'+hurt*.18+')')
  if(!touch && s.floor===5 && t<6){
    box(286,505,388,31,'#121127ea',8)
    label('WASD 移动    按住 J 自动瞄准    空格冲刺',480,521,15,white)
  }
  hud(s,touch)
  if(pointer && !touch)at(pointer.x,pointer.y,1,0,()=>{
    for(let i=0;i<4;i++)at(0,0,1,i*PI*.5,()=>{
      box(6,-1.5,8,3,white,1,1)
    })
    oval(0,0,2,2,gold,1)
  })
}
