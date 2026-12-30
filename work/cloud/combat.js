let sparks=[],messages=[],echoes=[],shake=0,flare=0,flashColor='',travelFrom=0
function resetEffects(){
  sparks=[];messages=[];echoes=[]
  shake=flare=0
}
function scatter(x,y,color,n=10,size=1){
  for(let i=0;i<n;i++){
    const angle=TAU*Math.random(),v=70+Math.random()*420
    sparks.push({x,y,vx:cos(angle)*v,vy:sin(angle)*v-70,color,life:.14+Math.random()*.26,size})
  }
}
function message(x,y,label,color,size=23){
  messages.push({x,y,label,color,size,life:.7})
}
function effects(list){
  const h=state.hero
  for(const {kind,x,y,value} of list){
    switch(kind){
      case 'swing':
        sound(value>=4?'skill':'swish')
        if(value===6){
          shake=6;flare=.26;flashColor='#ffdf81'
          message(h.x,Math.max(150,h.y-152),'破  云  天  罡',gold,32)
        }
        break
      case 'jump':case 'dash':
        sound('swish')
        scatter(x,y,cream,8,.65)
        break
      case 'hit':
        scatter(x,y,gold)
        message(x+Math.random()*32-16,y-48,value,value>=30?'#ffcd51':'#fff9d9',value>=30?29:22)
        shake=Math.max(shake,value>=30?5:2)
        sound('hit')
        break
      case 'vanish':
        scatter(x,y,'#ffe697',29,1.5)
        sound('vanish')
        break
      case 'hurt':
        message(x,y-70,'−'+value,'#ff6348',27)
        scatter(x,y,'#f75d36',17)
        shake=7;flare=.18;flashColor='#fe341e'
        sound('hurt')
        break
      case 'rage':
        message(x,y-67,'狂 暴','#ff7146',28)
        sound('hurt')
        break
      case 'lightning':
        echoes.push({kind,x,y,life:.29})
        scatter(x,y,'#f7c8ff',17);shake=5
        sound('crash')
        break
      case 'cut':case 'claw':
        echoes.push({kind,x,y,value,life:.21})
        sound('swish')
        break
      case 'orb':case 'fan':case 'rush':sound('skill');break
      case 'gate':sound('open');break
    }
  }
}
function updateEffects(dt){
  for(const s of sparks){s.x+=s.vx*dt;s.y+=s.vy*dt;s.vy+=dt*635;s.life-=dt}
  for(const s of messages){s.y-=dt*83;s.life-=dt}
  for(const s of echoes)s.life-=dt
  sparks=sparks.filter(s=>s.life>0)
  messages=messages.filter(s=>s.life>0)
  echoes=echoes.filter(s=>s.life>0)
  shake=Math.max(0,shake-dt*25)
  flare=Math.max(0,flare-dt)
}
function arcSlash(x,y,scale,angle,color,flip=1){
  at(x,y,scale,angle,flip)
  path('M-32 -106 Q79 -135 105 -42 Q125 49 25 99 Q104 35 82 -35 Q66 -96 -32 -106Z',color)
  path('M23 -108 Q128 -78 101 22 Q114 -57 23 -108 M-12 110 Q88 58 82 -13 Q91 81 -12 110Z',cream)
  path('M67 -95 Q111 -58 112 -8 M102 28 Q92 74 33 97',null,'#fffca6',2.4)
  end()
}
function drawTechniques(h,t){
  at(h.x,h.y-48,1,0,h.dir)
  if(h.action>=1 && h.action<=3 && h.age>=3 && h.age<(h.action===3?18:13)){
    const part=(h.age-3)/(h.action===3?15:10)
    c.globalAlpha=sin(part*Math.PI)*.92
    c.scale(1,h.action===2?-1:1)
    arcSlash(8,0,h.action===3?1.33:1.04,-.88+part*1.88,h.action===3?'#ff692d':'#ffbe24')
  }
  if(h.action===4){
    at(0,8,1.33)
    c.scale(1,.54)
    for(let i=0;i<3;i++)arcSlash(0,0,1,t*16+i*TAU/3,i===1?'#fff7ad':'#fe7520')
    end()
  }
  if(h.action===6){
    for(let i=0;i<2;i++)arcSlash(0,0,1.28+i*.15,t*8+i*Math.PI,'#ff9426')
  }
  end()
}
function telegraph(f,t){
  if(f.mode==='idle' || f.mode==='charge' || f.hp===0)return
  const progress=1-f.timer/f.wind
  c.save()
  c.globalAlpha=.64+.18*sin(t*29)
  const warn=(a,b,tall)=>{
    const y=tall?65:342
    rect(a,y,b-a,413-y,ramp(0,y,0,413,'#ff3a2200','#ff3925a3'))
    rect(a,405,b-a,8,'#9f1923')
    rect(a,406,(b-a)*progress,5,'#ffac56')
    poly([a,403,a,413,b,413,b,403],null,'#fff2ae',1.5)
  }
  if(f.mode==='pillar'){
    const count=f.mad?1:0
    for(let i=-count;i<=count;i++){
      const x=f.aim+i*178
      warn(x-56,x+56,true)
      poly([x-10,324,x,338,x+10,324],null,'#ff3a20',5)
    }
  }else if(f.mode==='fan'||f.mode==='orb'){
    const y=f.y-(f.kind===1?30:88)
    oval(f.x+f.dir*27,y,10+18*progress,10+18*progress,'#fc5f44','#fffac9',2)
  }else{
    const reach=f.mode==='rush'?585:f.mode==='claw'?96:f.kind===2?142:176
    const x=clamp(f.x+reach*f.dir,state.left,state.right)
    warn(Math.min(f.x,x),Math.max(f.x,x),false)
  }
  c.restore()
  const y=f.y-(f.kind>=3?194:127)
  poly([f.x-12,y,f.x,y-16,f.x+12,y,f.x,y+16],'#c22a21',cream,1.7)
  textAt('!',f.x,y+1,21,'#fff','center','','Georgia')
}
function drawShots(t){
  for(const s of state.shots){
    if(s.friendly){
      at(s.x,s.y,1,0,Math.sign(s.vx))
      path('M-15 -57 Q85 0 -15 55 Q12 0 -76 -6Z','#27d4cddd')
      arcSlash(-41,0,.6,0,'#68fff1')
      end()
    }else{
      oval(s.x,s.y,34,34,halo(s.x,s.y,34,'#fff2c5','#ff5d32','#ff464d00'))
      at(s.x,s.y,.77,Math.atan2(s.vy,s.vx)-Math.PI/2)
      spiritFire(0,0,t,'#dc283f')
      end()
    }
  }
}
function drawEffects(t){
  for(const e of echoes){
    c.globalAlpha=Math.min(1,e.life*7)
    if(e.kind==='lightning'){
      at(e.x,e.y)
      rect(-60,-406,120,414,ramp(-60,0,60,0,'#e17bfd00','#fdabff','#fffbdc','#fdabff','#e17bfd00'))
      poly([-10,-410,11,-298,-15,-286,8,-172,-20,-162,0,0],null,cream,9)
      end()
    }else arcSlash(e.x+22*e.value,e.y-54,e.kind==='claw'?.75:1.16,.2,'#ff4e36',e.value)
  }
  c.globalAlpha=1
  for(const s of sparks){
    at(s.x,s.y,s.size,Math.atan2(s.vy,s.vx))
    c.globalAlpha=Math.min(1,s.life*6)
    poly([-16,0,0,-2,8,0,0,2],s.color)
    end()
  }
  for(const s of messages){
    c.globalAlpha=Math.min(1,s.life*3)
    textAt(s.label,s.x,s.y,s.size,s.color,'center',ink)
  }
  c.globalAlpha=1
}
function gate(x,t,level,open){
  const p=palettes[level-1]
  at(x,408)
  rect(-8,-239,16,239,p[6])
  rect(-6,-230,12,222,p[8])
  rect(-6,-230,3,222,'#ffb656')
  for(let y of [-212,-181,-36,-23]){
    rect(-10,y,20,7,p[6])
    rect(-10,y+2,20,3,gold)
  }
  path('M-18 0 L-13 -19 L13 -19 L18 0Z M-21 -217 L-18 -224 L0 -242 L18 -224 L21 -217Z',p[6],gold,1.3)
  if(open){
    rect(-24,-214,48,214,ramp(-24,0,24,0,'#80ffdc00','#fff8cc','#70e8dd00'))
    for(let i=0;i<9;i++)oval(17*sin(i*7+t),-(t*66+i*23)%205,2,3,cream)
  }else lantern(x>state.left?-22:22,-176,1.3,.11*sin(t*3))
  end()
}
function meter(x,y,w,h,percent,bright,dark){
  at(x,y)
  const d=h*.52
  poly([0,0,w,0,w-d,h,-d,h],'#10182a','#ce9957',1.4)
  if(percent>.003){
    const b=(w-3)*Math.min(1,percent)
    poly([1,1.5,b,1.5,b-d,h-1,-d+2,h-1],ramp(0,0,0,h,bright,dark))
    rect(2,2,Math.max(1,b-4),1,'#fffeca77')
  }
  end()
}
function hud(t){
  const h=state.hero,boss=state.room===3 && state.foes[0]
  const sans='system-ui,"Microsoft YaHei",sans-serif'
  path('M-6 12 L287 12 L312 31 L277 84 L75 84 L46 99 L-6 83Z','#0e2939eb','#f3bd62',2)
  oval(51,53,38,38,'#913528',gold,2)
  at(49,62,.8)
  monkeyHead(false,false)
  end()
  textAt('赤 尾',101,25,17,cream,'left')
  textAt('气势  '+h.fury+'%',273,25,12,gold,'right','',sans)
  meter(99,37,190,16,h.hp/h.max,'#ff8950','#c52225')
  meter(96,57,181,12,h.mp/100,'#5ee7fe','#1a7bb4')
  meter(94,74,173,6,h.fury/100,'#fff9a5','#f68b15')
  textAt(h.hp+' / '+h.max,191,45,12,'white','center','#531729',sans)
  textAt(h.mp+' / 100',184,63,10.5,'white','center','#0c3765',sans)
  path('M348 0 H612 L591 39 L538 39 L524 47 H436 L422 39 H369Z','#132738e8',gold,1.4)
  textAt((state.ordeal?'劫境 · ':'')+chapters[state.level-1].name+'  ·  '+['前路','伏阵','镇关'][state.room-1],480,22,19,cream)
  if(boss){
    meter(338,65,298,13,boss.hp/boss.max,boss.mad?'#ff4323':'#e677c5','#8a182d')
    textAt((boss.mad?'狂暴 · ':'')+chapters[state.level-1].boss,484,56,18,cream,'center',ink)
    textAt(boss.hp+' / '+boss.max,481,72,11,'white','center',ink,sans)
  }
  if(state.combo>1){
    textAt(state.combo,823,101,41,'#ffce56','right','#76202a','Georgia')
    textAt('连击',835,105,21,cream,'left',ink)
  }
  if(state.phase==='travel'){
    const dx=sin(t*6)*6
    textAt('向右前进',769+dx,208,22,cream,'center',teal)
    at(832+dx,208)
    path('M0 -12 L14 0 L0 12 M11 -12 L25 0 L11 12',null,teal,8)
    path('M0 -12 L14 0 L0 12 M11 -12 L25 0 L11 12',null,gold,4)
    end()
  }else if(state.level===1 && state.room===1 && state.ticks<360){
    const touch=matchMedia('(pointer:coarse)').matches
    const label=touch?'按住方向键靠近，长按「普攻」连击':'A D 移动   ·   按住 J 连击   ·   K 二段跳'
    rect(290,116,380,34,'#0c2538ce')
    textAt(label,480,134,17,cream)
  }
}
function battle(t){
  const {level,hero:h,left,right,foes}=state
  const travel=state.phase==='travel'
  const fraction=travel?clamp((h.x-travelFrom)/(left+905-travelFrom),0,1):0
  const cam=left-60+840*fraction
  const motion=reduced?0:shake
  c.save()
  c.translate(sin(t*107)*motion,cos(t*163)*motion*.65)
  renderSky(level,t,cam)
  ground(level,cam)
  c.translate(-cam,0)
  gate(left,t,level,false)
  gate(right,t,level,false)
  if(travel)gate(left+840,t,level,true)
  if(h.action===6){
    rect(cam,0,960,540,'#420b35a3')
    for(const f of foes)if(f.hp>0){
      rect(f.x-48,0,96,412,ramp(f.x-48,0,f.x+48,0,'#ff982500','#ffb621a8',cream,'#ffbd2590','#ffbc2900'))
    }
  }
  for(const f of foes){
    if(f.hp>0)oval(f.x,410,f.kind>=3?66:34,7,'#0e132887')
    telegraph(f,t)
  }
  oval(h.x,410,33,6,'#101b308a')
  foes.forEach((f,i)=>drawFoe(f,t,i))
  if(h.dash){
    for(let j=1;j<=3;j++){
      c.globalAlpha=.28/j
      at(h.x-j*24*h.dir,h.y)
      drawHero(h,t-j*.06)
      end()
    }
  }
  c.globalAlpha=h.inv>0 && h.action!==6 && !reduced && h.inv%7>4?.57:1
  at(h.x,h.y)
  drawHero(h,t)
  end()
  c.globalAlpha=1
  drawTechniques(h,t)
  drawShots(t)
  drawEffects(t)
  c.restore()
  leaves(t,level,15)
  if(flare && !reduced){
    c.globalAlpha=flare
    rect(0,0,960,540,flashColor)
    c.globalAlpha=1
  }
  hud(t)
}
