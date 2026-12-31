const nights=[
  {room:'404',name:'鸡哥查寝',rule:'普通查寝 · 第三拳双倍',color:'#9170ff'},
  {room:'502',name:'急眼鸡哥',rule:'半血暴走 · 出拳加速',color:'#4acaf3'},
  {room:'996',name:'卷王鸡皇',rule:'王者重拳 · 三倍伤害',color:'#ff7998'}
]
function layout(){
  const extra=tall?H-1100:0
  const row=tall?291+extra*.31:336
  const floor=tall?207+extra*.31:216
  const bottom=tall?H-298:558
  const pads=Array.from({length:6},(_,i)=>({
    x:tall?128+i%3*232:368+i%3*149,
    y:tall?row+258+extra*.23+Math.floor(i/3)*(145+extra*.23):301+Math.floor(i/3)*155
  }))
  return {extra,row,floor,bottom,pads,bedX:tall?146:160,doorX:tall?363:827,bossX:tall?570:1083,
    buyY:tall?row+138:511,scale:tall?.72:1}
}
function windowArt(x,y,w,h) {
  box(x-8,y-8,w+16,h+16,13,'#9580c1',ink,5)
  box(x,y,w,h,6,grad(y,h,'#18164a','#544fa4','#a787ff'),ink,4)
  crescent(x+w*.3,y+h*.36,h*.21)
  for(let i=0;i<12;i++){
    const dx=x+9+(i*61)%(w-15)
    star(dx,y+9+(i*19)%(h*.6),i%4+2,cream)
    const bh=(i*31)%(h*.32)+5
    fill(x+1+i*(w-2)/12,y+h-bh,(w-2)/12,bh,'#2b245d')
    if(i%3 && bh>12)fill(x+5+i*(w-2)/12,y+h-bh+4,4,5,'#ffcc7d')
  }
  line(x+w/2,y,x+w/2,y+h,ink,6)
  box(x-16,y+h-4,w+32,12,5,'#9f89bc',ink,4)
}
function poster(x,y,a,words,color){
  layer(x,y,1,a,()=>{
    box(-49,-35,98,71,3,color,ink,4)
    box(-18,-40,36,14,2,'#fff5c0b3',null)
    label(words,0,6,23,ink)
    line(-31,23,32,23,ink,3)
  })
}
function garland(x,y,w){
  for(let i=0;i<12;i++){
    const a=i/12,b=(i+1)/12
    const cx=x+a*w, cy=y+sin(a*pi)*30
    line(cx,cy,x+b*w,y+sin(b*pi)*30,ink,4)
    const color=['#ffe368','#ff81a0','#79ffdf'][i%3]
    glow(cx,cy+7,20,color+'8a')
    oval(cx,cy+6,5,7,color,ink,2)
  }
}
function wall(L){
  const {floor,doorX,extra,bottom}=L
  fill(0,0,W,H,grad(0,floor,'#39306d','#7064a2'))
  for(let x=0;x<W;x+=48)fill(x,0,19,floor,'#24194515')
  fill(0,floor,W,H-floor,grad(floor,H-floor,'#ca866f','#af6964','#72405f'))
  for(let i=0;i<17;i++){
    const y=floor+i*57
    line(0,y,W,y,'#54274985',3);line(0,y+3,W,y+3,'#ffcf904a',3)
    for(let j=-1;j<6;j++){
      const x=j*220+(i%2)*112
      line(x,y,x,y+57,'#5124537d',3)
      line(x+16,y+18,x+61,y+18,'#ffd9b036',3)
      oval(x+140,y+36,16,3,'#64275638',null)
    }
  }
  box(-14,floor-19,W+32,25,3,'#594374',ink,5)
  const cX=doorX+(tall?24:44),end=tall?L.row+174:bottom
  fill(cX,0,W-cX,end,grad(70,end,'#282149','#594575','#372455'))
  for(let y=floor-56;y<end-15;y+=48){
    line(cX,y,W,y,'#23183466',3)
    for(let x=cX+(y%96<48?0:55);x<W;x+=110)line(x,y,x,Math.min(end,y+48),'#23183466',3)
  }
  fill(cX,0,21,end,'#150f3461')
  for(const y of [floor-73,floor-55])line(cX,y,W,y,'#966799',5)
  const cx=L.bossX
  glow(cx,floor-50,178,'#ff5f6787')
  box(cx-66,floor-75,132,19,8,'#ffc28e',ink,5)
  fill(cx-56,floor-70,112,6,'#ffebe0')
  for(const dir of [-1,1]){
    line(doorX+dir*27,66,doorX+dir*27,end,ink,6)
    line(doorX+dir*19,66,doorX+dir*19,end,'#b693bd',8)
  }
  box(doorX-19,65,38,end-65,1,'#665278',ink,3)
  if(tall){
    line(0,end,W,end,ink,6)
    line(0,end+5,W,end+5,'#ffbc6c',4)
    if(extra>160)garland(0,121,cX)
    else garland(0,108,277)
  }else{
    windowArt(59,102,198,88)
    garland(281,75,466)
    poster(374,152,-.12,'勿扰',yellow)
    poster(490,156,.09,'补觉','#f9a4bd')
    box(577,175,138,15,4,'#df9368',ink,4)
    for(let i=0;i<4;i++)box(585+i*16,132+i%2*8,16,42-i%2*8,2,colors[i],ink,3)
    layer(682,154,.32,.12,soda)
    glow(145,209,145,'#ffd06d61')
  }
  const first=L.pads[0],last=L.pads[5]
  const px=tall?99:77,py=tall?76:72
  box(first.x-px,first.y-py,last.x-first.x+2*px,last.y-first.y+2*py,32,'#623b68','#432449',6)
  box(first.x-px+8,first.y-py+8,last.x-first.x+2*px-16,last.y-first.y+2*py-16,25,'#845179','#d48486',4)
  for(let i=0;i<18;i++)line(first.x-px+24+i*(last.x-first.x+2*px-48)/17,last.y+py,
    first.x-px+24+i*(last.x-first.x+2*px-48)/17,last.y+py+7,'#f19c8d',5)
}
function pad(p,i,t){
  const {x,y}=p, towerState=s.slots[i], on=selected===i
  const w=tall?158:121,h=tall?121:110
  layer(x,y,1,0,()=>{
    box(-w/2,-h/2+5,w,h,19,'#382046',ink,4)
    box(-w/2,-h/2,w,h,19,on?'#975c51':towerState?'#534775':'#6b3e68',on?yellow:'#ca8293',on?6:3)
    g.setLineDash([7,8])
    box(-w/2+9,-h/2+9,w-18,h-18,13,null,on?'#ffe5a3':'#ffcbba5c',3)
    g.setLineDash([])
    if(!towerState){
      const color=on?yellow:'#f6bcaa'
      line(0,-15,0,15,color,10);line(-15,0,15,0,color,10)
    }else{
      const kick=Math.max(0,1-(s.tick-lastShot[i])/5)
      layer(0,-2,.87,0,()=>tower(towerState.item,towerState.level,kick,t))
      box(-29,30,58,25,9,ink,null)
      label('Lv.'+towerState.level,0,43,17,cream)
      if(afford(towerState.next))label('↑',w/2-12,-h/2+13,26,mint,ink,6)
    }
  })
  target('slot'+i,(i+1)+'号'+(towerState?items[towerState.item]:'空位'),x-w/2,y-h/2,w,h,()=>{selected=on?-1:i})
}
function speech(str,x,y,w){
  box(x-w/2,y-25,w,50,16,cream,ink,5)
  pathAt(x,y,'M-17 22 L-6 39 L5 22',cream,ink,4)
  line(x-17,y+21,x+6,y+21,cream,6)
  label(str,x,y+1,22,ink,null,0,'center',w-15)
}
function pathAt(x,y,d,...args){layer(x,y,1,0,()=>path(d,...args))}
function drawBoss(L,t){
  const {row:y,bossX:x,scale}=L
  const waiting=!s.boss
  const eta=Math.ceil((s.arrival-s.tick)/20)
  const type=nights[s.stage]
  if(waiting && eta>2) {
    const off=tall?7:16
    layer(x,y+off,scale,0,()=>{
      box(-96,-99,192,232,13,'#332548','#17132e',6)
      box(-82,-88,164,209,10,'#513861','#9379b3',4)
      fill(-3,-86,6,206,'#2a2045')
      for(const dir of [-1,1])box(17*dir-5,-5,10,49,4,'#bca9cd',ink,3)
      box(-50,-126,100,36,8,ink,null)
      label('▼  '+type.room,0,-106,21,pink)
      if(started){
        label(eta+'s',0,-23,56,yellow,ink,9)
        label('第 '+(s.wave+1)+' 轮',0,36,24,cream,ink,6)
      }else{
        label('嘘…',0,-9,46,yellow,ink,6)
        label('尚未计时',0,43,24,cream,ink,6)
      }
    })
    speech(started?(s.wave?'我还会回来的！':'马上来查寝！'):'先买个拖鞋炮！',x,y-(tall?116:184),tall?209:238)
    return
  }
  const enter=waiting?clamp((s.arrival-s.tick)/40,0,1):0
  const wind=s.heavy?1-s.attack/s.interval:0
  const punch=Math.max(0,1-(s.tick-lastHit)/6)
  const bx=x+enter*243
  oval(bx,y+scale*150,scale*120,scale*24,'#130e3080',null)
  if(s.heavy)glow(bx,y,164,'#ff3f4fb0')
  if(s.slow)glow(bx,y,150,'#5ffaffad')
  layer(bx-23*punch,y+sin(t*11)*enter*21,scale*(tall?.89:1.03),enter*.23,()=>rooster(t,s.stage,punch,wind,s.tick-parried<9))
  if(waiting)speech('开门！查寝！',x,y-(tall?110:169),190)
  else {
    const hy=y-(tall?135:209), w=tall?204:288
    const text=s.heavy?'重拳蓄力！':s.slow?'冰镇鸡哥':type.name
    label(text,x,hy,23,s.heavy?'#ffb492':cream,ink,5)
    meter(x,hy+28,w,24,s.boss/s.max_boss,pink,s.boss+' / '+s.max_boss)
    meter(x,y+scale*171,w*.82,14,1-s.attack/s.interval,s.heavy?'#ff3c37':yellow)
    if(s.heavy)label(s.guard?'反弹中！':'快装死！',x,y+scale*123,27,s.guard?mint:yellow,ink,7)
  }
}
function battle(L,t){
  const {row,bedX,doorX,scale,buyY}=L
  backdrop('room'+s.stage,()=>wall(L))
  for(let i=0;i<6;i++)pad(L.pads[i],i,t)
  layer(bedX,row,scale*(tall?1.2:1),0,()=>bed(t,s.outcome==='lost'?'caught':s.guard?'sleep':'play',s.bed))
  if(started){
    const float=t%1
    g.save();g.globalAlpha=1-float**3
    coin(bedX-22,row-129-float*31,12)
    label('+'+s.income,bedX+9,row-128-float*31,21,yellow,ink,5);g.restore()
  }
  drawBoss(L,t)
  const jolt=Math.max(0,1-(s.tick-lastHit)/7)
  layer(doorX-jolt*9,row,scale,-.05*jolt,()=>door(s.door,s.hp/s.max_hp,s.guard))
  const hy=row-(tall?118:168)
  meter(doorX,hy,tall?153:172,29,s.hp/s.max_hp,s.hp/s.max_hp<.33?pink:mint,s.hp+' / '+s.max_hp)
  upgradeButton('bed','床',bedX,buyY,s.bed,s.next_bed)
  upgradeButton('door','门',doorX,buyY,s.door,s.next_door)
  const size=scale*250
  target('pillow','升级床铺',bedX-size/2,row-size*.48,size,size*.91,()=>action('bed'))
  target('wall','加固宿舍门',doorX-scale*70,row-scale*142,scale*140,scale*277,()=>action('door'))
  for(const effect of effects){
    const a=(s.tick-effect.start+accum/50)/effect.duration
    if(a<0||a>1)continue
    if(effect.slot!=null) {
      const p=L.pads[effect.slot]
      const x=p.x+a*(L.bossX-45-p.x),y=p.y+(row-25-p.y)*a-sin(pi*a)*83
      line(x-38,y+7,x,y,colors[effect.item],7)
      layer(x,y,.32,a*6+1,icons[effect.item])
      if(a>.7)star(L.bossX-50,row-20,37*(1-a)*4,'#fff9b6')
    }else{
      const x=effect.who==='boss'?L.bossX:effect.who==='bed'?bedX:doorX
      g.save();g.globalAlpha=1-a*a
      label(effect.text,x+effect.dx,row-56-a*79,30,effect.color,ink,7);g.restore()
    }
  }
}
