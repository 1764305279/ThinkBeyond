// The night market is drawn once per level. Moving lantern light, steam,
// actions and the cast are composited on top every frame.
const stalls=[
  ['包治百饿','大肉包','包子铺','#bc3a3e','#207c82','#27235a','#3d9cb2'],
  ['全糖去命','珍珠奶茶','吨吨茶','#ac4866','#477eb0','#31224d','#af78ab'],
  ['腿下留情','烤鸡腿','咕咕烧','#c55732','#684559','#371d46','#f18364'],
  ['糕手过招','草莓蛋糕','甜品社','#a83954','#9d637e','#39225c','#ba82b7'],
  ['火锅底捞','麻辣锅','烫嘴锅','#b12836','#31605f','#2e1c3a','#b04340'],
  ['芝士自由','大芝士','金酪阁','#ac5522','#535399','#151b55','#696bbc']
]
const floorY=lane=>lane?343:617
let backdrop
function lantern(x,y,s=1,round=false) {
  start(x,y,s,round?s*.77:s)
  glow(0,0,84,'255,114,37',.33)
  line(0,24,0,53,'#451c32',6)
  line(0,24,0,53,'#ffbb36',2)
  box(-4,39,8,20,3,'#db3537',ink,1.8)
  oval(0,34,5,5,gold,ink,2)
  box(-14,-38,28,75,4,'#ab5731',ink,3)
  box(-23,-32,46,63,19,grad(-31,63,'#ff5735','#ff9c31','#f73b29'),ink,3)
  for(let a=-21;a<30;a+=10){
    start(0,a)
    p('M-21 0 Q-5 6 21 0',null,'#b1273277',1.4)
    end()
  }
  p('M-6 -29 Q-19 0 -6 29 M6 -29 Q19 0 6 29',null,'#ffc748',1.6)
  box(-13,-35,26,5,2,gold)
  box(-13,29,26,5,2,gold)
  glow(0,0,44,'255,211,71',.44)
  end()
}
function sky(seed,top,bottom,base) {
  const rnd=randomStream(seed)
  box(0,0,1280,720,0,grad(0,base,top,bottom))
  const mx=seed===0?938:835-(seed%3)*117
  const my=seed===0?186:151
  glow(mx,my,188,'144,255,241',.35)
  oval(mx,my,seed?57:107,seed?57:107,grad(my-67,150,'#fffbd4','#f9d692'))
  for(let i=0;i<6;i++)oval(mx+(rnd()-.5)*68,my+(rnd()-.5)*64,3+rnd()*9,2+rnd()*6,'#ecaa6650')
  for(let i=0;i<118;i++){
    const x=rnd()*1280,y=rnd()*base
    if(Math.hypot(x-mx,y-my)>108){
      if(i%9===0)sparkle(x,y,2+rnd()*4,'#d3ffff')
      else oval(x,y,1.3,1.3,'#c2ffffae')
    }
  }
  for(let i=0;i<10;i++){
    const x=rnd()*1280,y=80+rnd()*(base-80)
    start(x,y,.6+rnd())
    p('M-100 0 Q-98 -4 -68 -4 Q-39 -12 -8 -9 Q8 -25 35 -8 Q62 -8 88 -2Z','#96f4fd20',null)
    end()
  }
  for(let layer=0;layer<3;layer++){
    const col=['#37527c80','#223662d9','#191f44'][layer]
    for(let x=-38;x<1350;){
      const w=76+rnd()*93
      const y=base-32-layer*-24-rnd()*(seed?83:140)
      const tiers=rnd()>.82?3:1
      for(let j=0;j<tiers;j++){
        start(x+w/2,y-36*j,w/145*(1-.14*j),1)
        box(-55,0,109,400,0,col)
        p('M-84 -24 Q-70 -11 -35 -24 Q-2 -34 0 -46 Q5 -35 35 -24 Q69 -12 84 -24 L70 -4 Q0 6 -70 -4Z',col,null)
        p('M-79 -20 Q-52 -9 0 -38 Q52 -9 79 -20',null,'#79cdd74a',3)
        for(let a=-43;a<47;a+=18){
          if(rnd()>.3)box(a,7,10,14,1,rnd()>.38?'#ffb24c97':'#63e8e95e')
        }
        end()
      }
      x+=w*.83
    }
  }
  if(seed===0)box(0,0,670,600,0,grad(0,600,'#1b164528','#1a14376c','#17153199'))
}
function festoon(x,y,w,dip,n,scale){
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+w/2,y+2*dip,x+w,y)
  c.lineWidth=4;c.strokeStyle='#211834';c.stroke()
  for(let i=1;i<n;i++){
    const a=i/n,u=x+a*w,v=y+4*dip*a*(1-a)
    if(i%3===1){
      line(u,v,u,v+14,ink,2)
      lantern(u,v+14+30*scale,scale,true)
    }else{
      glow(u,v+8,26,'255,188,82',.61)
      oval(u,v+6,4,6,'#ffeaaa','#74514c',1.5)
    }
  }
}
function bamboo(x,y,sz,flip,color) {
  start(x,y,sz*flip,sz)
  p('M0 0 Q18 -75 100 -128 M22 -48 Q53 -79 132 -77 M48 -90 Q52 -118 40 -143',null,color,4)
  for(const [a,b,r] of [[6,-14,-1.3],[40,-58,-.56],[38,-57,.3],[24,-48,-2],[100,-127,-.78],[63,-98,-.2],[66,-99,-1.14],[73,-74,.52],[108,-76,-.26],[113,-77,.13],[44,-132,-1.9],[42,-110,-2.4]]){
    start(a,b,1,1,r)
    p('M0 0 Q28 -17 74 0 Q30 6 0 0',color,null)
    end()
  }
  end()
}
function planks(x,y,w,h,shade=false) {
  const rnd=randomStream(401)
  c.save()
  const part=new Path2D()
  part.rect(x,y,w,h);c.clip(part)
  box(x,y,w,h,0,'#392032')
  for(let j=0;j<h;j+=27){
    for(let i=-j%3*90;i<w;){
      const len=120+Math.floor(rnd()*200)
      box(x+i+1,y+j+1,len-3,25,3,shade?'#6c3840':grad(y+j,27,'#c47446','#884042'))
      line(x+i+4,y+j+3,x+i+len-8,y+j+3,shade?'#a45343':'#ffa955',2)
      for(let k=0;k<6;k++){
        const a=x+i+8+rnd()*(len-80),b=y+j+5+rnd()*18
        line(a,b,a+rnd()*64,b,'#341e333b',1+rnd()*2)
      }
      oval(x+i+10,y+j+12,3,3,'#432336')
      i+=len
    }
  }
  c.restore()
}
function counter(x,y,w,h){
  planks(x,y,w,h,true)
  box(x-4,y-7,w+8,19,6,grad(y-6,20,'#ffca75','#b65b36','#793444'),ink,3)
  line(x+3,y-3,x+w-8,y-3,'#ffe195',3)
}
function steamer(x,y,s=1,count=2,full=false){
  start(x,y,s)
  for(let i=0;i<count;i++){
    const v=-31*i
    box(-56,v-32,112,34,6,grad(v-32,34,'#ffc765','#cc7332','#a34c37'),ink,3)
    for(let j=-43;j<54;j+=17)line(j,v-25,j,v-6,'#9e4a3470',2)
    box(-55,v-11,110,6,2,'#ffaf46','#843f35',1.5)
    line(-51,v-28,51,v-28,'#ffe591',2)
  }
  oval(0,-count*31,55,11,'#904236',ink,3)
  if(full){
    for(const [u,v] of [[-23,-8],[23,-8],[0,-5]])bun(u,-count*31+v,.67)
  }
  start(0,-count*31)
  p('M-56 0 Q-47 15 56 0 Q54 18 -55 14Z','#ffae4f',ink,2)
  end();end()
}
function shop(x,w,theme,number){
  start(x,365)
  const cloth=theme[3],frame=theme[4]
  const rnd=randomStream(number*83+1)
  box(0,0,w,260,1,grad(0,250,'#241831','#5a3038','#301f3b'))
  // Lit paper windows behind the serving counter.
  for(let a=23;a<w-44;a+=63){
    box(a,34,54,120,3,grad(47,99,'#9b443d','#f7ab59','#f7ca72'),'#311f32',4)
    for(let j=0;j<3;j++)line(a+4,63+j*27,a+50,63+j*27,'#79353b',3)
    line(a+27,33,a+27,151,'#713338',4)
  }
  for(let a=45;a<w-25;a+=52){
    start(a,167,.7+rnd()*.54)
    if(rnd()>.6)steamer(0,0,.5,2)
    else{
      p('M-10 -42 H10 L8 -34 Q24 -25 17 -4 Q13 3 -14 0 Q-25 -20 -8 -34Z',rnd()>.5?'#395b6c':'#774037',ink,2)
      box(-11,-43,22,7,3,'#e5673b',ink,2)
      box(-9,-25,18,16,2,'#e4ae65')
      label('酱',0,-15,11,'#943235')
    }
    end()
  }
  counter(0,164,w,100)
  for(const a of [4,w-15]){
    box(a,0,12,253,1,'#9c493a',ink)
    box(a-4,111,20,9,1,'#dd8641',ink,2)
  }
  for(let i=0;i<7;i++){
    const v=w/7
    box(v*i,16,v,56,10,i%2?cloth:frame,ink,2.3)
    line(v*i+5,63,v*(i+1)-6,63,'#ffc87194',2)
    oval(v*(i+.5),51,4,4,'#ffd979a8')
  }
  for(let i=-5;i<w-5;i+=27){
    box(i,0,28,28,9,grad(0,30,'#31717f','#28476a','#172542'),ink,2)
    line(i+5,9,i+5,18,'#5a9bac',2)
    oval(i+13,22,11,6,'#284569',ink,2)
  }
  start(w/2,55,1,1,number===1?-.014:.018)
  box(-85,-24,170,49,7,'#351e33',ink,4)
  box(-80,-19,160,39,4,'#4e2733','#ebad52',2)
  label(number===1?theme[2]:number===0?'夜 来 香':'喵 宵 禁',0,1,26,'#ffdc80')
  for(const a of [-70,70])oval(a,0,3,3,gold)
  end()
  lantern(39,95,.69)
  lantern(w-37,95,.69)
  box(0,12,w,237,0,grad(12,237,'#130e2c00','#210f3440','#170d36a0'))
  end()
}
function makeBackdrop(level,spots=[]){
  const main=c
  backdrop=document.createElement('canvas')
  backdrop.width=canvas.width; backdrop.height=canvas.height
  c=backdrop.getContext('2d')
  c.scale(backdrop.width/1280,backdrop.height/720)
  c.lineJoin=c.lineCap='round'
  if(!level){
    sky(0,'#111438','#2993ab',410)
    festoon(415,-66,950,168,21,.73)
    box(0,400,1280,330,0,grad(400,330,'#181737','#321f35'))
    for(let i=0;i<3;i++)shop(i*427,427,stalls[0],i)
    const wash=c.createLinearGradient(0,0,940,0)
    wash.addColorStop(0,'#171739f8');wash.addColorStop(.52,'#1f1943bc');wash.addColorStop(1,'#23193400')
    box(0,0,1280,720,0,wash)
    counter(610,488,680,151)
    steamer(685,484,1,2,true)
    steamer(1232,489,1.18,3,false)
    counter(-6,611,1292,131)
    box(0,640,1280,82,0,grad(640,80,'#16142d00','#15122bed'))
    bamboo(-10,390,1.1,1,'#101638')
    bamboo(1300,379,1.21,-1,'#181737')
    for(const [x,h,s] of [[59,179,1.1],[144,92,.72],[1154,52,.9],[1240,139,1.32]]){
      line(x,0,x,h,ink,4);lantern(x,h,s)
    }
  }else{
    const theme=stalls[level-1]
    sky(level,theme[5],theme[6],294)
    festoon(-35,45,497,70,10,.7)
    festoon(460,45,854,81,17,.68)
    for(let i=0;i<3;i++)shop(i*427,427,theme,i)
    bamboo(0,345,1,1,'#102e44')
    bamboo(1296,345,1.16,-1,'#142d4c')
    const gap=spots.find(o=>o.kind==='bridge')
    for(const [x,w] of gap?[[0,gap.x-75],[gap.x+75,1280-gap.x-75]]:[[0,1280]]){
      box(x,299,w,46,2,'#30213c')
      for(let j=x+12;j<x+w;j+=44)box(j,274,8,64,3,'#663749',ink,2)
      box(x,279,w,9,4,'#bb6053',ink,3)
      box(x,311,w,5,2,'#995144',ink,2)
      counter(x+4,349,w-8,23)
    }
    box(0,616,1280,106,0,'#19142e')
    planks(0,617,1280,83)
    line(0,618,1280,618,'#ffc462',5)
    box(0,628,1280,92,0,grad(628,92,'#1c10352e','#140f29'))
    bamboo(0,696,.76,1,'#121831')
    bamboo(1290,690,.89,-1,'#121831')
  }
  c=main
}
function motes(t,n){
  for(let i=0;i<n;i++){
    const x=(i*157+26*sin(t*.41+i)+1300)%1280
    const y=580-(i*113+t*9)%540
    c.globalAlpha=.5+.36*sin(t*2+i*5)
    oval(x,y,1.9,1.9,'#ffe69b')
    if(i%5===1)sparkle(x,y,4+sin(t*4+i))
  }
  c.globalAlpha=1
}
