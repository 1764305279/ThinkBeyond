function logo(t) {
  // Draw each glyph as an individual tilted piece of the two-tone sign.
  const rows=[['鼠鼠我啊',172,108,111],['就吃亿口！',303,126,125]]
  start(355,0,1,1,-.045)
  c.translate(-15,16)
  for(let row=0;row<2;row++){
    const [str,y,size,step]=rows[row]
    const palette=row?['#26172b','#a33627','#ff8533','#ffdc3a']:['#211631','#643047','#fb9970','#fff5c8']
    for(let pass=0;pass<4;pass++){
      const off=[12,10,5,0][pass]
      for(let i=0;i<str.length;i++){
        const x=(i-(str.length-1)/2)*step+(row?13:0)
        const drop=(i%2?3:-4)+sin(t*2+i*.8)*2
        start(x,y+off+drop,1,row?1.02:1,[-.115,.035,-.044,.082,.17][i])
        c.font='1000 '+size+'px '+font
        c.textBaseline='middle'; c.textAlign='center'
        c.lineWidth=[25,15,7.5,1.6][pass]
        c.strokeStyle=palette[pass]
        c.fillStyle=pass===3?grad(-60,120,row?'#fff28b':'#fffef0',palette[3],row?'#ffb521':'#ffda98'):palette[pass]
        c.strokeText(str[i],0,0)
        c.fillText(str[i],0,0)
        end()
      }
    }
  }
  start(245,151,1,1,.28)
  for(let j=0;j<3;j++){
    start(0,0,1,1,j*.53)
    p('M7 -19 L9 -53 Q15 -62 22 -53 L13 -17Z',gold,ink,4)
    end()
  }
  end()
  for(const [x,y] of [[-275,184],[210,207],[-117,379],[282,352]]){
    sparkle(x,y,11+sin(t*3+x)*3)
  }
  end()
}
function cover(t){
  motes(t,60)
  glow(985,474,382,'255,176,55',.32)
  // The inspector is looking past his suspect.
  shadow(1074,483,120)
  start(1071,488,2.32)
  p('M53 -61 L259 -214 L256 -47 L53 -47Z','#fff4a85c',null)
  end()
  cat(1071,487,2.42,1,t,'sleep')
  start(1165,208+sin(t*3)*4,1,1,.18)
  label('Z',0,0,36,'#fdf3bf',ink,7)
  label('z',22,-29,28,'#fdf3bf',ink,5)
  end()
  steam(670,398,t,1.2)
  shadow(848,622,182)
  mouse(844,623,3.62,-1,t,'sneak',1)
  for(const [x,y] of [[640,425],[700,566],[979,341],[812,174],[695,276]]){
    sparkle(x,y,10+sin(x+t*5)*4)
  }
  steamer(1177,747,1.74,2,true)
  steam(1158,590,t,1.7)
  steamer(16,749,1.22,2,true)
  duck(584,606+sin(t*4)*3,.89)
  bamboo(0,755,.86,1,'#17132c')
  bamboo(1295,744,.97,-1,'#16162c')
  logo(t)
}
function ladder(x){
  start(x,343)
  for(const a of [-30,30]){
    box(a-6,-53,12,330,5,'#cd8445',ink,3.5)
    line(a-2,-50,a-2,269,'#ffd477',3)
  }
  for(let j=-24;j<275;j+=30){
    box(-39,j,78,10,4,'#ffc363',ink,3)
    for(const a of [-30,30]){
      line(a-2,j-1,a-2,j+11,'#8a573f',3)
      line(a+2,j-1,a+2,j+11,'#a9623e',2)
    }
  }
  end()
}
function drawBridge(o,s){
  start(o.x,343)
  for(const a of [-1,1]){
    start(a*80,0,a,1)
    box(-7,-30,13,56,3,'#885545',ink)
    oval(0,-28,8,8,s.open?'#70fbd0':'#ff5361',ink)
    end()
  }
  if(s.open){
    line(-82,-16,82,-16,'#804535',5)
    for(let i=-75;i<75;i+=25)box(i,0,25,18,3,'#e89b42',ink)
    line(-74,4,74,4,'#ffe484',2)
  }else{
    for(let i=-2;i<=2;i++){
      start(i*27,8)
      p('M-6 5 L2 -6 L7 -6 L-1 5Z','#ff9a43',null)
      end()
    }
    label('断 桥',0,-21,19,'#ffc491',ink,5)
  }
  end()
}
function basket(x,y,hidden,t) {
  start(x,y)
  p('M-44 -53 L-34 -2 Q0 6 34 -2 L44 -53Z',grad(-52,51,'#efad50','#a85835'),ink,4)
  for(let i=-24;i<=24;i+=12)line(i,-3,i*1.25,-49,'#88432d',4)
  for(let i=-41;i<-8;i+=11)line(-34,i,34,i,'#ffc26a',4)
  box(-46,-58,92,12,5,'#feb44b',ink,3.5)
  box(-37,-9,74,9,4,'#f09943',ink,3)
  if(hidden){
    oval(0,-58,39,9,'#38213b')
    for(const a of [-12,12]){
      oval(a,-73,13,16,milk,ink)
      oval(a+sin(t*4)*5,-74,5,8,ink)
    }
    oval(0,-63,8,6,'#ff7393',ink)
  }else{
    p('M-45 -58 Q-36 -77 0 -76 Q37 -77 45 -58Z','#ffbd53')
    p('M-10 -76 Q0 -95 10 -76',null,ink,5)
  }
  end()
}
function bell(x,y,t,active){
  start(x,y)
  box(-6,-11,12,101,4,'#875548',ink)
  box(-33,81,66,10,4,'#b9693d',ink)
  start(0,0,1,1,sin(t*(active?20:4))*(active?.28:.09))
  oval(0,-29,8,10,'#ffaf37',ink)
  oval(0,22,9,10,gold,ink)
  p('M-30 21 Q-20 11 -20 -4 Q-19 -25 0 -25 Q20 -25 20 -4 Q20 10 30 21Z',grad(-24,44,'#ff8760','#ec2f37','#b21d41'),ink,4)
  oval(-10,-10,4,8,'#ffc181',null,1,.42)
  box(-32,14,64,10,5,'#ffc53f',ink)
  for(const a of [-1,1]){
    start(a*31,-6,a,1)
    p('M0 -8 Q9 0 0 9 M8 -15 Q22 1 8 16',null,active?'#88fcea':'#ffe284',3)
    end()
  }
  end();end()
}
function hole(x,y,on){
  start(x,y)
  p('M-50 0 L-50 -49 C-50 -118 50 -118 50 -49 V0Z','#8a513e',ink,5)
  p('M-38 0 L-38 -49 C-38 -102 38 -102 38 -49 V0Z','#150e29',ink,4)
  for(const a of [-1,1]){
    line(24*a,-79,32*a,-88,ink,3)
    line(38*a,-52,49*a,-52,ink,3)
  }
  if(on)glow(0,-38,76,'79,255,176',.67)
  p('M-20 -39 H3 V-52 L21 -33 L3 -14 V-26 H-20Z',on?'#72ffbc':'#907889',null)
  end()
}
function key(x,y,s){
  start(x,y,s,s,-.52)
  p('M-4 -5 H32 V10 H23 V5 H17 V12 H9 V5 H-4Z','#ffbf34')
  oval(-11,0,14,14,'#ffe667',ink)
  oval(-11,0,6,6,'#9c5633',ink,2)
  end()
}
function prop(o,s,t){
  const x=o.x,y=floorY(o.lane),bob=sin(t*3+x)*4
  switch(o.kind){
    case 'ladder': ladder(x); return
    case 'bridge': drawBridge(o,s); return
    case 'exit': hole(x,y,s.food); return
    case 'basket': basket(x,y,s.hidden&&s.lane===o.lane&&s.x===o.x,t); return
    case 'bell': {
      const active=s.cats.some(cat=>cat.lane===o.lane && cat.busy)
      if(!active)glow(x,y-92,76,'255,156,40',.57)
      bell(x,y-94,t,active)
      return
    }
    case 'plate':
      box(x-56,y-11,112,13,5,s.open?'#53edb4':gold,ink,4)
      for(let i=-40;i<=40;i+=20)line(x+i,y-8,x+i+6,y-1,ink,5)
      label('猫 爪',x,y-34,18,s.open?'#78ffd9':milk,ink,5)
      return
    case 'crank':
      box(x-30,y-48,60,48,8,'#487390',ink,4)
      line(x,y-32,x+(s.open?24:-24),y-87,ink,14)
      line(x,y-32,x+(s.open?24:-24),y-87,'#c8d2e2',6)
      oval(x+(s.open?24:-24),y-87,16,16,s.open?'#49ffa7':'#ff4e49',ink,4)
      oval(x,y-25,12,12,s.open?'#5cffc9':gold,ink)
      return
    case 'duck':
      if(!s.duck) { shadow(x,y,22); duck(x,y-22+bob*.45,.88); sparkle(x+22,y-47+bob,5) }
      return
    case 'key':
      if(!s.key){
        glow(x,y-55,67,'255,215,64',.67)
        key(x,y-53+bob,1.26); sparkle(x-24,y-85-bob,9)
      }
      return
    case 'food':
      steamer(x,y,.84,1)
      if(!s.food){
        glow(x,y-71,95,'255,198,43',.74)
        dish(s.level,x,y-67+bob,1.13)
        for(let i=0;i<3;i++)sparkle(x+cos(t+i*2.1)*54,y-67+sin(t+i*2.1)*45,6+sin(t*3+i)*3)
        if(!s.key && s.spots.some(o=>o.kind==='key')){
          start(x,y)
          p('M-51 -27 V-75 C-51 -151 51 -151 51 -75 V-27Z','#9cf7ff46','#b6e9fe',4)
          p('M-38 -78 Q-38 -105 -20 -108',null,milk,5)
          p('M-10 -38 V-46 C-10 -63 10 -63 10 -46 V-38',null,ink,7)
          box(-16,-40,32,25,5,gold,ink,3)
          oval(0,-29,4,6,ink)
          end()
        }
      }
  }
}
function beam(cat,s){
  if(cat.busy)return
  const y=floorY(cat.lane)
  start(cat.x,y,cat.dir,1)
  // End the light exactly at the simulation's sight distance or a broken edge.
  let reach=cat.range
  const gap=s.spots.find(o=>o.kind==='bridge' && o.lane===cat.lane)
  if(gap && !s.open && (gap.x-cat.x)*cat.dir>0)reach=Math.min(reach,Math.abs(gap.x-cat.x)-75)
  const g=c.createLinearGradient(40,0,reach,0)
  g.addColorStop(0,s.alert?'#ff5154cb':'#ffed89dc')
  g.addColorStop(1,s.alert?'#ff535369':'#ffdb5955')
  c.beginPath()
  c.moveTo(36,-41);c.lineTo(reach,-102);c.lineTo(reach,-1);c.lineTo(36,-18);c.closePath()
  c.fillStyle=g;c.fill()
  line(reach,-98,reach,-4,s.alert?'#ff7155':'#ffe979aa',3)
  oval((38+reach)/2,-2,(reach-38)/2,5,'#fff38861')
  end()
}
const tagText={bell:'敲铃',ladder:'爬梯',exit:'回家',key:'钥匙',basket:'躲藏',crank:'拉杆'}
function tag(o,i,s,t,pointed){
  if(o.kind==='key' && s.key || o.kind==='food' && s.food || o.kind==='crank' && s.open)return
  let word=tagText[o.kind]
  if(o.kind==='food')word=stalls[s.level-1][1]
  if(o.kind==='basket' && s.hidden && s.x===o.x && s.lane===o.lane)word='出来'
  if(o.kind==='bell'){
    const left=s.cats.find(q=>q.lane===o.lane).busy
    if(left)word=Math.ceil(left/60)+' 秒'
  }
  if(!word)return
  const y=floorY(o.lane)-({ladder:109,exit:134,food:164,bell:165,basket:121,key:125,crank:140}[o.kind])
  const hi=pointed||hover===i, warm=o.kind==='food'||o.kind==='exit'&&s.food
  start(o.x,y+(hi?sin(t*6)*4:0),hi?1.12:1)
  if(hi)glow(0,0,68,'255,225,123',.7)
  const w=word.length*20+24
  const color=hi?'#fff9cd':warm?'#ffdc62':o.kind==='bell'?'#ff7255':'#2c2242'
  box(-w/2,-16,w,32,10,color,ink,3)
  p('M-6 14 L0 22 L6 14',color,ink,3)
  box(-7,11,14,5,0,color)
  label(word,0,1,19,hi||warm?ink:'#fff5d1')
  end()
}
function hud(s){
  const [name,goal]=stalls[s.level-1]
  box(0,0,1280,104,0,grad(0,104,'#140e2ce8','#1d153200'))
  box(22,18,246,58,19,'#261b3bf2','#120f2a',3)
  box(29,25,60,44,14,'#ffb637',ink,3)
  label('0'+s.level,59,49,26,ink)
  label(name,174,49,27)
  box(287,18,382,58,19,'#261b3bf2','#120f2a',3)
  dish(s.level,324,48,.63)
  label(s.food?'带回鼠洞':'拿走'+goal,360,49,21,s.food?'#80efbf':milk,null,0,'left')
  line(503,31,503,62,'#604567',2)
  c.globalAlpha=s.duck?1:.42
  duck(539,46,.77)
  c.globalAlpha=1
  start(613,47)
  p('M-21 0 Q0 -23 21 0 Q0 23 -21 0Z',s.clean?'#8cf8d9':'#ff8271',ink,3)
  oval(0,0,7,7,ink)
  if(s.clean)line(-15,14,15,-14,'#307978',5)
  end()
  if(s.key)key(708,48,.87)
}
function scene(s,t){
  motes(t,36)
  for(const o of s.spots)prop(o,s,t)
  if(s.goal){
    const y=floorY(s.goal.lane)
    oval(s.goal.x,y-2,22+sin(7*t)*4,6,'#57ffd337','#8bffdb',3)
  }
  for(const guard of s.cats)beam(guard,s)
  for(const q of s.cats){
    const y=floorY(q.lane)
    shadow(q.x,y,50)
    cat(q.x,y,.99,q.dir,t,q.busy?'busy':s.alert?'caught':'patrol')
    if(q.busy){
      for(let i=0;i<3;i++)star(q.x+cos(t*5+i*2.1)*28,y-146+sin(t*5+i*2.1)*6,8)
    }else if(s.alert && q.lane===s.lane)label('!',q.x,y-154,42,'#ff5446',ink,8)
  }
  const y=floorY(s.lane)+(s.lane?1:-1)*274*s.climb/66
  if(!s.hidden){
    if(!s.climb)shadow(s.x,y,46)
    mouse(s.x,y,.98,s.dir,t,s.alert?'caught':s.climb?'climb':s.walking?'walk':'idle',s.food?s.level:0)
  }
  for(let i=0;i<s.spots.length;i++)tag(s.spots[i],i,s,t,focusSpot===i)
  // The greeting disappears on the first move so it never obscures a route.
  if(s.tick<270 && ![2,6].includes(s.level) && !s.walking && !s.goal && !s.climb && !s.serial && s.x<=158 && !s.lane){
    const banter=['我就闻闻！','喝水不算胖','只啃一小口','奶油是素的','这把得苟住','芝士改变命运']
    const v=Math.min(1,(270-s.tick)/25)
    start(s.x+12,y-143+sin(t*3)*3)
    c.globalAlpha=v
    const msg=banter[s.level-1],w=msg.length*19+25
    box(-w/2,-18,w,36,14,'#fff4d3',ink,3)
    p('M-19 17 L-13 29 L-5 16','#fff4d3',ink,3)
    box(-19,14,14,5,0,'#fff4d3')
    label(msg,0,0,19,ink)
    end()
  }
  if(s.alert){
    box(s.x-41,y-142,82,16,8,ink)
    box(s.x-38,y-139,76*s.alert/44,10,5,'#ff4d48')
  }
  hud(s)
  for(const a of sparks){
    const age=t-a.start
    if(age<0 || age>1)continue
    c.globalAlpha=1-age
    sparkle(a.x+a.vx*age,a.y+a.vy*age+130*age*age,9,a.color,age*4)
  }
  c.globalAlpha=1
}
