const maps=['摸鱼小岛','脆皮沙滩','粉毛夜市']
const names=['嘴炮鸡','冰美喵','榴氓弹','电眼蛙']
const tricks=['单体连射','减速控场','范围爆炸','连锁闪电']
const mobs=['干饭团','虾着急','锅里蹲','熊猫炫饭王']
const colors=[
  ['#fff5b0','#ffbd4b','#d66c25'],['#d5ffff','#78d7ff','#2a82bf'],
  ['#fff7aa','#d2e94e','#7fa831'],['#c3ffce','#65eca6','#27a369']
]
function coin(x,y,r) {
  at(x,y,r/20,()=>{
    oval(0,2,19,19,'#e0870f',ink,3)
    oval(0,-1,19,18,grad(-18,18,'#fff48a','#ffba09'),'#9d5419',2)
    oval(0,0,13,13,'#ffc225','#e48604',2.5)
    star(0,0,10,'#fff496','#e48a13',1.5,.18)
    oval(-10,-12,5,2,'white',null,0,-.6)
  })
}
function heart(x,y,r) {
  at(x,y,r/21,()=>{
    path('M0 18C-7 12 -30 -2 -18 -15Q-9 -24 0 -13Q9 -24 18 -15C30 -2 7 12 0 18Z',grad(-18,16,'#ff8586','#ff2844','#e61d42'),ink,3)
    oval(-10,-11,5,2.8,'#fff5e3',null,0,-.56)
  })
}
function chili(x,y,r) {
  at(x,y,r,()=>{
    path('M-19 -19C-3 -38 29 8 -15 27L-34 29Q-12 18 -19 -2Z',grad(-18,23,'#ff7a46','#ff2e24','#bf1a21'),ink,3.6)
    path('M-21 -11L-25 -21L-14 -22Q-20 -35 -8 -35L-6 -31Q-14 -29 -9 -22L0 -23L5 -12L-5 -16L-11 -10L-14 -16Z','#88e052',ink,3)
    line(-13,-6,-11,5,'#ffce76',4)
    for(let i=0;i<2;i++) oval(-6+i*8,-1,1.9,3,ink)
  },.28)
}
function slab(w,h,p,r=18,pressed=false) {
  const x=-w/2,y=-h/2
  box(x,y+9,w,h,r,'#45211745')
  box(x,y+5,w,h,r,p[2],ink,4)
  box(x,y,w,h-2,r,grad(y,y+h,...p.slice(0,2)),ink,4)
  box(x+4,y+4,w-8,h-10,Math.max(2,r-4),null,'#fffdea9c',3)
  line(x+r,y+6,x+r+14,y+6,'#fffcedb5',4)
  if(pressed) box(x-3,y-3,w+6,h+8,r+2,null,'#fff857',5)
}
const tan=['#fff9dc','#ffdc88','#cf8034']
const green=['#b6fb62','#66dc3a','#279449']
const orange=['#ffe656','#ffad15','#e0670e']
function emblem(x,y,scale) {
  at(x,y,scale,()=>{
    const chars=[...'放开那根肠！']
    const row=(dy,col,sw)=>{
      chars.forEach((ch,i)=>{
        at((i-2.5)*43,Math.sin(i*.9)*3+dy,1,()=>{
          const s=i===4?56:46
          const fill=col||(i>2?grad(-24,19,'#fff997','#ffb100'):grad(-19,20,'#fff','#fff1c1'))
          label(ch,0,0,s,fill,col||fill,sw)
        },[ -.12,.07,-.06,.06,-.1,.13][i])
      })
    }
    row(5,ink,12); row(0,ink,11); row(0,null,2.2)
    star(-123,-22,9,'#ffdc29',ink,2.5,.3,4)
    star(114,21,7,'#fff444',ink,2.5,.3,4)
    crown(73,-30,.49,.19)
  },-.055)
}
function meter(x,y,w,icon,value) {
  at(x,y,1,()=>{
    box(-w/2,-18,w,40,19,'#ffefad',ink,3.6)
    box(-w/2+2,-16,w-4,35,17,'#61321e')
    box(-w/2+5,-14,w-10,32,15,'#77462d')
    icon(-w/2+7,0,24)
    label(value,14,1,icon===flag?23:26,'#fffce3','#592711',3)
  })
}
function flag(x,y) {
  at(x,y,1,()=>{
    line(-10,-22,-10,21,ink,7)
    line(-10,-21,-10,20,'#ffe497',3.3)
    path('M-9 -19Q-2 -26 8 -19Q15 -14 25 -18L18 -7L22 3Q13 7 6 2Q-1 -3 -9 1Z','#ff6333',ink,3)
    star(3,-11,7,'#ffec81',null)
  },.11)
}
function buttonIcon(id,x,y,r=26) {
  at(x,y,r/27,()=>{
    oval(0,5,27,27,'#d08736',ink,3.5)
    oval(0,0,27,27,grad(-27,27,'#fffddb','#ffca5e'),ink,3.5)
    oval(0,-1,23,22,null,'#fff6bf',2.6)
    if(id==='pause') {
      for(const k of [-1,1]) box(7*k-4.5,-12,9,24,3,ink)
    } else if(id==='sound') {
      path('M-15 -6L-9 -6L0 -13L0 13L-9 6L-15 6Z',ink,ink,2)
      if(muted) path('M6 -5L16 5M6 5L16 -5',null,ink,4)
      else path('M6 -6Q11 0 6 6M12 -11Q22 0 12 11',null,ink,3.3)
    } else if(id==='speed') label(speed+'×',0,1,22,ink,ink,1.2)
    else if(id==='guide') label('?',0,1,34,ink,ink,1.2)
  })
}
function topBar() {
  const p=portrait
  emblem(p?159:163,p?58:52,p?.93:1)
  const y=p?139:48
  meter(p?88:398,y,119,coin,state.gold)
  meter(p?248:552,y,106,heart,state.lives+'/'+6)
  meter(p?408:716,y,134,flag,'波次 '+state.wave+'/'+state.waves)
  const mx=p?572:907
  at(mx,y,1,()=>{
    slab(168,43,tan,20)
    label(''+(state.map+1)+'  '+maps[state.map],-10,0,21,ink,ink,.6)
    path('M53 -5L67 -5L60 4Z',ink,ink,2)
  })
  hit('maps','选择关卡',mx,y,172,60)
  const buttons=['guide','sound','speed','pause']
  buttons.forEach((id,i)=>{
    const x=p?361+i*86:1039+i*67, y=p?55:46
    buttonIcon(id,x,y,p?32:26)
    hit(id,['玩法图鉴',muted?'开启音效':'关闭音效','切换倍速','暂停游戏'][i],x,y,p?80:65,p?80:65)
  })
}
function storeBar() {
  for(let i=0;i<4;i++) {
    const x=portrait?125+i%2*225:125+211*i, y=portrait?1326+99*Math.floor(i/2):658
    const chosen=pick===i
    at(x,y-(chosen?10:0),1,()=>{
      slab(portrait?210:195,80,colors[i],19,chosen||site!==null&&!state.nests[site].tower)
      oval(-49,26,38,8,'#5f311e36')
      at(-49,-6+(chosen?Math.sin(clock*7)*3:0),.96,()=>towers[i](clock,0,false),-.10)
      label(names[i],39,-15,24,ink,ink,1)
      box(-2,2,85,28,14,'#41231fe6')
      coin(10,15,13)
      label(state.cost[i],48,17,21,state.gold<state.cost[i]?'#ff9988':'#fff4a1')
    })
    hit('buy'+i,names[i]+' '+tricks[i]+' '+state.cost[i]+' 金币',x,y,portrait?215:204,92)
  }
  const x=portrait?563:942, y=portrait?1318:655
  const ready=state.phase==='running'&&state.chili<=0&&state.enemies.length
  at(x,y,1,()=>{
    if(ready) oval(0,1,53,53,'#ffed745c')
    oval(0,6,45,45,'#c14627',ink,4)
    oval(0,0,45,45,grad(-45,45,'#fff27a','#ff782d'),ink,4)
    oval(0,0,40,40,null,'#fff5b4',3)
    chili(7,-7,1.04)
    if(state.chili>0) {
      oval(0,0,43,43,'#482537ab')
      label(Math.ceil(state.chili)+'s',0,-4,25,'#fff',ink,4)
    }
    label('全屏辣',0,31,19,milk,ink,6)
  })
  hit('chili','全屏辣',x,y,110,96)
  const startX=portrait?563:1135, startY=portrait?1427:658
  at(startX,startY,1,()=>{
    const active=state.phase==='running'
    slab(225,80,active?green:orange,24)
    if(active) {
      label('剩余  '+(state.enemies.length+state.queue.length)+'  只',0,0,28,ink,ink,1)
    } else {
      const dx=3*Math.sin(clock*5)
      at(-72+dx,-2,1,()=>path('M-13 -19L17 0L-13 19Z','#fffad1',ink,4.2))
      label(state.wave===1?'开始迎敌':'下一波',24,0,32,ink,ink,1.6)
      star(89,-33,12,'#fffbea','#f08f16',2,.2,4)
    }
  })
  hit('start',state.phase==='ready'?'开始迎敌':'查看剩余敌人',startX,startY,225,88)
}
