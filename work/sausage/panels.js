function menuButton(id,title,x,y,w,p=tan,h=58) {
  at(x,y,1,()=>{
    slab(w,h,p,17)
    label(title,0,0,24,ink,ink,1)
  })
  hit(id,title,x,y,w,h+9)
}
function selection() {
  if(site!==null && state.nests[site].tower){
    const n=state.nests[site], t=n.tower
    const [x,y]=project(n.pos)
    const u=Math.max(181,Math.min(W-181,x))
    const v=y<(portrait?455:268)?y+126:y-132
    at(u,v,1,()=>{
      slab(336,115,tan)
      label(names[t.kind]+' · '+tricks[t.kind]+'   '+t.level+' 星',-16,-31,21,ink,ink,.7)
      label('×',139,-32,30,ink,ink,.8)
    })
    hit('clear','取消选择',u+139,v-33,50,46)
    menuButton('sell','卖出 +'+t.refund,u-79,v+19,142,tan,47)
    menuButton('upgrade',t.price?'升级 '+t.price:'已满星',u+76,v+19,150,t.price?green:tan,47)
  }
  const message=toast || (pick!==null?names[pick]+' · '+tricks[pick]+'   点 ＋ 建塔':site!==null&&!state.nests[site].tower?'点下方卡片，在这里建塔':'')
  if(message){
    const x=W/2, y=portrait?212:100
    const w=Math.min(W-20,Math.max(245,message.length*21+45))
    box(x-w/2,y-21,w,42,20,'#4a281fea','#fff1b1',2)
    label(message,x,y,20,'#fffbe7')
  }
}
function guide(cx,cy) {
  const rows=[
    '先点空位 ＋，再选一张卡片建塔。',
    '点塔可升级或卖出，点怪物可集火。',
    '波间奖 35 金币。全屏辣冷却 24 秒。'
  ]
  for(let i=0;i<4;i++){
    const x=cx-135+(i%2)*270, y=cy-154+Math.floor(i/2)*99
    at(x,y,1,()=>{
      slab(250,78,colors[i])
      at(-76,0,.78,()=>towers[i](clock,0,false))
      label(names[i],35,-14,24,ink,ink,1)
      label(tricks[i],35,15,19,'#673925')
    })
  }
  rows.forEach((r,i)=>label(r,cx,cy+22+i*32,21,ink,ink,.35))
  for(let i=0;i<4;i++) {
    const x=cx-200+133*i
    at(x,cy+148,.78,()=>diner(i,clock*.3))
    label(mobs[i],x,cy+201,20,ink,ink,.6)
  }
  label('漏怪扣 1 颗心，炫饭王到终点直接吃光！',cx,cy+241,22,'#ac3521',null)
}
function dialog() {
  const cx=W/2, cy=H/2
  const end=panel==='won'||panel==='lost'
  const title={guide:'保肠秘籍',pause:'中场休息',maps:'选择关卡',restart:'重新开局？',
    change:'前往'+maps[destination]+'？',won:'朕的肠，保住了！',lost:'完了，肠没了！'}[panel]
  const h=panel==='guide'?594:panel==='maps'?526:end?478:378
  const top=cy-h/2
  box(0,0,W,H,0,'#2817369e')
  at(cx,cy,1,()=>{
    slab(600,h,['#fffae2','#ffedbb','#d99542'],34)
    at(0,-h/2+36,1,()=>{
      slab(398,72,orange,24)
      label(title,0,0,33,ink,ink,1.6)
    })
  })
  if(!end) {
    at(cx+260,top+38,1,()=>{
      oval(0,2,23,23,'#e6623f',ink,3)
      label('×',0,2,33,milk,milk,1)
    })
    hit('back','返回',cx+260,top+38,66,66)
  }
  if(panel==='guide') guide(cx,cy)
  else if(panel==='maps') {
    maps.forEach((m,i)=>{
      const y=top+152+i*113
      at(cx,y,1,()=>{
        slab(514,89,[green,orange,['#f6d3ff','#d695f8','#a269c4']][i],17)
        at(-205,-3,.8,()=>diner([0,1,3][i],clock*.3))
        label((i+1)+'  '+m,-79,-12,26,ink,ink,1)
        label((6+i)+' 波  ·  '+['入门','进阶','挑战'][i],-81,18,19,ink)
        for(let j=0;j<3;j++) star(94+j*43,-1,21,j<best[i]?'#ffea3d':'#642b2238',ink,2.5)
      })
      hit('map'+i,m,cx,y,526,94)
    })
  } else if(end) {
    const won=panel==='won'
    at(cx,cy-76,1.21,()=>won?sausage(clock,false,false):diner(3,clock*.4))
    for(let i=0;i<3;i++) star(cx-72+i*72,cy+22-(i%2)*11,34,i<rating()?'#ffca19':'#d4af80',ink,3)
    label(maps[state.map]+'   ·   击退 '+state.kills+' 只   ·   剩余 '+state.lives+' 颗心',cx,cy+91,22,ink,ink,.55)
    menuButton('again','再来一局',cx-126,cy+166,214)
    const more=won && state.map<2
    menuButton(more?'next':'maps',more?'去下一关':'选择关卡',cx+126,cy+166,214,green)
  } else if(panel==='pause'){
    label(maps[state.map]+'   ·   第 '+state.wave+' / '+state.waves+' 波',cx,cy-59,26,ink,ink,.8)
    menuButton('resume','继续保肠',cx,cy+14,428,green)
    menuButton('restart','重新开始',cx-116,cy+109,197)
    menuButton('maps','选择关卡',cx+116,cy+109,197)
  } else {
    label('本局进度将会清空',cx,cy-12,26,ink,ink,.6)
    menuButton('cancel','取消',cx-119,cy+97,201)
    menuButton('confirm','确定开局',cx+119,cy+97,201,green)
  }
}
