// Shared brush primitives. Backgrounds are painted once into two scrolling
// planes. Only the moving silhouettes, leaves and actors need per-frame work.
const surface = document.getElementById('scene')
const ctx = surface.getContext('2d', {alpha:false})
let c=ctx
const TAU=Math.PI*2, sin=Math.sin, cos=Math.cos
const ink='#21192a', cream='#fff6d3', gold='#f6c367', teal='#123342'
function clamp(n,min,max){return Math.max(min,Math.min(max,n))}
function seeded(seed){
  return () => ((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
}
function at(x,y,scale=1,angle=0,flip=1){
  c.save()
  c.translate(x,y)
  if(angle)c.rotate(angle)
  c.scale(scale*flip,scale)
}
function end(){c.restore()}
function stops(g,colors){
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function ramp(x,y,x2,y2,...colors){return stops(c.createLinearGradient(x,y,x2,y2),colors)}
function halo(x,y,r,...colors){return stops(c.createRadialGradient(x,y,0,x,y,r),colors)}
function rect(x,y,w,h,color){
  c.fillStyle=color
  c.fillRect(x,y,w,h)
}
function paint(p,fill,stroke,w=1){
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}
}
const paths=new Map()
function path(d,fill,stroke,w){
  let p=paths.get(d)
  if(!p){
    p=new Path2D(d)
    if(paths.size<800)paths.set(d,p)
  }
  paint(p,fill,stroke,w)
}
function poly(a,fill,stroke,w){
  const p=new Path2D()
  p.moveTo(a[0],a[1])
  for(let i=2;i<a.length;i+=2)p.lineTo(a[i],a[i+1])
  if(fill)p.closePath()
  paint(p,fill,stroke,w)
}
function oval(x,y,rx,ry,fill,stroke,w=1,angle=0){
  const p=new Path2D()
  p.ellipse(x,y,rx,ry,angle,0,TAU)
  paint(p,fill,stroke,w)
}
function textAt(str,x,y,size,color=cream,align='center',border='',font='"KaiTi","STKaiti","Kaiti SC",serif'){
  c.font='bold '+size+'px '+font
  c.textAlign=align
  c.textBaseline='middle'
  if(border){c.lineWidth=Math.max(2,size*.16);c.strokeStyle=border;c.strokeText(str,x,y)}
  c.fillStyle=color
  c.fillText(str,x,y)
}
function brushCanvas(w,h,scale,draw){
  const layer=document.createElement('canvas')
  layer.width=w*scale
  layer.height=h*scale
  const back=c
  c=layer.getContext('2d')
  c.scale(scale,scale)
  c.lineCap=c.lineJoin='round'
  draw()
  c=back
  return layer
}

const palettes=[
  ['#4ca7a9','#fdf1c5','#badfce','#719fa0','#408287','#215861','#0c3745','#ffc061','#cb3922'],
  ['#101e50','#648fbd','#76cbd2','#536895','#344777','#1b3459','#111d3d','#e3fcff','#ed6731'],
  ['#882543','#ffab5d','#ffe2a2','#b45150','#80334c','#562540','#281531','#fee298','#fd6020']
]
// A curling cloud, with an open tail.
function cloud(x,y,s,base,edge,flip=1){
  at(x,y,s,0,flip)
  path('M-172 8 Q-125 6 -87 0 Q-45 -10 -35 -23 C-19 -45 12 -42 18 -24 C40 -30 46 -13 58 -10 Q75 -6 111 -6 C81 5 43 -1 22 14 Q-2 30 -45 20 Q-87 12 -137 28 Q-125 18 -86 10Z',base)
  path('M-169 8 Q-125 6 -87 0 Q-45 -10 -35 -23 C-19 -45 15 -42 18 -21 C22 -1 0 5 -8 -6 C-17 -19 0 -26 3 -15 M17 -24 C40 -30 46 -13 58 -10 Q75 -6 111 -6 M-108 15 Q-73 11 -49 -2 Q-30 -14 -23 -24',null,edge,1.3)
  end()
}
function lantern(x,y,scale,angle=0){
  at(x,y,scale,angle)
  rect(-.65,-37,1.3,39,'#382427')
  oval(0,10,35,35,halo(0,10,35,'#ff9028ab','#ff601000'))
  rect(-1,23,2,14,'#b33125')
  path('M0 31 L-2 43 L2 43Z','#f85823')
  oval(0,34,1.8,1.8,gold)
  oval(0,11,12,13,ramp(-11,0,11,0,'#94122a','#ff4a21','#ff8c36','#e83022','#991828'),'#973125')
  oval(0,11,7,13,null,'#ffb744')
  rect(-6,-3,12,3,'#432434')
  rect(-5,23,10,3,'#542024')
  rect(-6,21,12,2,gold)
  rect(-.55,0,1.1,21,'#ffe483')
  end()
}
function pagoda(x,y,s,p,floors=4){
  at(x,y,s)
  const dark=p[6]
  rect(-42,-8,84,9,p[5])
  for(let j=0;j<floors;j++){
    const w=37-3.8*j,top=-28*j
    at(0,top)
    rect(-w,-29,w*2,24,p[8])
    rect(-w,-28,w*2,7,dark)
    rect(-w,-23,w,17,'#51243693')
    for(let k=-2;k<=2;k++){
      rect(k*w*.39-4,-20,8,11,p[7])
      rect(k*w*.39,-20,1,11,p[5])
    }
    for(let k=-1;k<=1;k+=2){
      rect(k*w-1,-30,3,25,gold)
      if(j%2===0)lantern(k*(w+11),-23,.37)
    }
    rect(-w-5,-8,(w+5)*2,4,dark)
    rect(-w-5,-5,2*w+10,1,gold)
    const tip=j===floors-1?-59:-43
    const roof=new Path2D()
    roof.moveTo(-w-24,-43)
    roof.quadraticCurveTo(-w-9,-28,0,tip)
    roof.quadraticCurveTo(w+9,-28,w+24,-43)
    roof.quadraticCurveTo(w+13,-21,0,-27)
    roof.quadraticCurveTo(-w-13,-21,-w-24,-43)
    paint(roof,ramp(0,-43,0,-24,p[4],dark),dark,1.5)
    for(let k=-6;k<=6;k++){
      const a=k/6
      poly([a*w*.77,tip+(Math.abs(tip)-35)*Math.abs(a),a*(w+16),-28-4*a*a],null,'#ffec9c6b',.9)
    }
    poly([-w-24,-45,-w-19,-37,-w,-33,0,-33,w,-33,w+19,-37,w+24,-45],null,p[7],1.1)
    end()
  }
  const peak=-28*(floors-1)-59
  poly([-4,peak+1,0,peak-22,4,peak+1],dark)
  oval(0,peak-9,3.5,3.5,p[7],dark)
  end()
}
function pine(x,y,s,color,accent,flip=1){
  at(x,y,s,0,flip)
  path('M-9 3 C3 -18 -10 -34 10 -47 Q35 -56 39 -72 L43 -72 C41 -55 23 -50 14 -42 Q-1 -33 12 1Z',color)
  path('M3 -24 L-27 -36 L-42 -51 M6 -33 L38 -33 L62 -49 M24 -47 L11 -62 M31 -55 L56 -61',null,color,3)
  for(const [a,b,w] of [[-40,-50,24],[10,-62,22],[56,-60,17],[37,-73,31],[62,-48,22],[-15,-38,17]]){
    at(a,b,w/26)
    path('M-32 3 L-23 -1 L-26 -2 L-12 -6 L-16 -8 L0 -13 L8 -11 L18 -10 L14 -7 L28 -4 L23 -2 L35 2 L23 5 L21 3 L15 7 L7 4 L-8 7 L-6 5 L-22 6 L-19 3Z',color)
    path('M-23 -3 L-10 -6 L-13 -8 L1 -12 L11 -10 L6 -8 L20 -6 L-2 -6 L-4 -4Z',accent)
    end()
  }
  end()
}
function mountain(x,y,w,h,color,lit,rng){
  at(x,y)
  const rock=new Path2D()
  rock.moveTo(-1.6*w,h)
  const ridge=[]
  for(let k=-14;k<=14;k++){
    const u=k/14
    const px=w*u*(1+.24*rng()),py=h*clamp(Math.pow(Math.abs(u),2.8)+rng()*.095,0,1)
    ridge.push([px,py])
    rock.lineTo(px,py)
  }
  rock.lineTo(1.5*w,h)
  rock.closePath()
  paint(rock,ramp(0,0,0,h,color,color,color+'15'))
  c.clip(rock)
  for(let i=0;i<65;i++){
    const [a,b]=ridge[Math.floor(rng()*29)]
    const t=w*(.03+rng()*.26),d=h*(.2+.85*rng())
    c.globalAlpha=.06+.21*rng()
    poly([a,b-3,a+t,b-10,a+t*1.2,b+d*.2,a+t*.75,b+d*.22,a-4,b+d*.78,a+t*.35,b+d*.6,a-t*.6,b+d],i%4===0?ink:lit)
  }
  end()
}
function precipice(x,y,w,p,rng,flip=1){
  at(x,y,w/150,0,flip)
  path('M-165 291 L-121 106 L-129 74 L-104 74 L-92 29 L-65 11 L-39 12 L-32 -1 L42 -3 L62 8 L96 4 L84 42 L61 64 L46 155 L28 171 L34 185 L-4 196 L-15 291Z',ramp(0,0,0,246,p[5],p[4],p[3]+'00'))
  for(let i=0;i<22;i++){
    const u=rng()*140-76,b=rng()*42+8
    poly([u,b,u+18,b-5,u+8,b+54,u+6,b+38,u-18,b+145],i%3===0?'#fff9cf1a':'#06183220')
  }
  for(let i=0;i<4;i++){
    const a=i*4+19
    poly([a,0,a+3,0,a-4,172,a-20,240],ramp(0,0,0,194,'#e8ffffb3','#cbfff800'))
  }
  pine(-55,13,.74,p[5],p[4],-1)
  pine(58,12,.49,p[5],p[4])
  path('M-90 22 L-60 2 L-22 3 L-2 -8 L97 0 L71 9 L4 6 L-3 14 L-51 12Z',p[5])
  end()
}
function landscape(level,cover=false){
  const p=palettes[level-1],rng=seeded(68+level)
  const sky=brushCanvas(1296,540,1.5,()=>{
    rect(0,0,1296,540,ramp(0,0,0,465,p[0],p[1],p[2],p[1]))
    const sx=cover?706:level===2?340:595
    oval(sx,137,285,285,halo(sx,137,285,p[1],p[1]+'00'))
    oval(sx,137,cover?122:72,cover?122:72,level===1?'#ffedbe':p[7])
    for(let i=0;i<19;i++){
      c.globalAlpha=.19+rng()*.29
      cloud(rng()*1296,rng()*200+.5,rng()*1.3+.4,cream,'#ffffffcc',i%2?1:-1)
    }
    c.globalAlpha=1
    for(let i=0;i<2;i++){
      for(let x=-20;x<1450;x+=69+rng()*68) {
        const y=80+92*i+rng()*143
        mountain(x,y,42+rng()*86,470-y,p[i+3],p[2],rng)
        if(rng()>.65)pine(x,y+8,.14,p[i+3],p[i+2])
      }
      rect(0,105,1296,343,ramp(0,105,0,390,p[2]+'00',p[2]+'be'))
    }
    for(let i=0;i<16;i++)cloud(rng()*1300,240+rng()*113,.5+rng(),p[1]+'68',p[1]+'b5')
    for(const [a,b,w] of (cover?[[18,274,110],[1070,212,135]]:[[96,189,136],[812,211,112],[1229,172,156]])){
      precipice(a,b,w,p,rng,a===812?-1:1)
      pagoda(a,b-2,w/153,p,level===3?2:4)
      pagoda(a+43,b+6,.46,p,2)
    }
    rect(0,222,1296,228,ramp(0,222,0,425,p[2]+'00',p[2]))
    if(level===2){
      rect(0,307,1296,174,ramp(0,307,0,449,'#68acc0','#194e73'))
      for(let i=0;i<490;i++)rect(rng()*1296,310+rng()*106,5+rng()*58,rng()*2,'#afdddd5e')
    }
    if(cover){
      rect(0,0,674,540,ramp(0,0,660,0,'#ffefc7ef','#fff4d3ed','#fff1bfce','#fff4cc00'))
      rect(0,0,550,540,halo(230,260,312,'#fff6de','#fff2d300'))
    }
    for(let i=0;i<18000;i++){
      rect(rng()*1296,rng()*540,rng()*3,rng()*2,i%2?'#1c1c3410':'#ffffef18')
    }
  })
  const near=brushCanvas(1420,540,1.5,()=>{
    for(const [x,y,s] of [[-8,364,1.6],[710,393,1.1],[1066,371,1.28],[1408,385,1.3]]){
      if(cover && x===710)continue
      pine(x,y,s,p[5],p[4],x===-8?1:-1)
      for(let k=0;k<7;k++)oval(x-86+rng()*171,y+rng()*21,rng()*46+21,rng()*34+11,p[5])
    }
    if(!cover){
      for(let x=0;x<=1430;x+=87){
        rect(x,353,87,7,p[5])
        rect(x,353,87,1.6,p[7])
        rect(x,370,87,5,p[5])
        rect(x,342,12,53,p[6])
        rect(x,345,4,46,p[4])
        rect(x-3,341,18,6,p[5])
        poly([x-3,341,x+6,330,x+15,341],p[5],p[7],.7)
        if(x%261===0)lantern(x+5,354,.64)
      }
    }
  })
  return {sky,near}
}
const lands=new Map()
function renderSky(level,t,cam,cover=false){
  const id=cover?0:level
  if(!lands.has(id)){
    if(lands.size>=2)lands.delete([...lands.keys()].find(i=>i!==0))
    lands.set(id,landscape(level,cover))
  }
  const {sky,near}=lands.get(id),p=palettes[level-1]
  c.drawImage(sky,-cam*.17,0,1296,540)
  // Migrating birds and luminous mist stand at different depths.
  for(let j=0;j<6;j++){
    const a=(t*12+1800-j*21)%1190-110,b=112+Math.abs(j-2)*7+sin(t+j)*3
    at(a,b,.45+.12*(j%3))
    poly([-17,-4+5*sin(t*3-j),-7,-5,0,0,8,-5,17,-3+6*sin(t*3-j),7,-3,0,3,-8,-3],p[5])
    end()
  }
  if(!cover)for(let i=0;i<4;i++)cloud((t*7+i*370)%1480-200,295+i*12,1.1,p[2]+'72',p[1]+'99')
  c.drawImage(near,-cam*.245,cover?122:0,1420,540)
}
function ground(level,cam){
  const p=palettes[level-1]
  rect(0,387,960,153,p[6])
  rect(0,388,960,45,ramp(0,388,0,433,p[3],p[4],p[5]))
  for(let i=-1;i<12;i++){
    const x=109*i-cam%109
    poly([x+19,389,x,433,x+108,433],null,p[6],2)
    poly([x+21,389,x+2,431,x+109,431],null,p[2]+'77',1)
    poly([x+26,389,x+21,404,x+34,401,x+37,392,x+85,392,x+102,406,x+100,390],p[2]+'33')
    poly([x+4,428,x+26,419,x+50,422,x+58,416,x+76,428],p[6]+'55')
    rect(x+6,437,96,10,p[5])
    rect(x+8,437,94,2,p[4])
    poly([x+24,452,x+31,458,x+78,458,x+85,452],null,p[4],1.4)
    poly([x+54,447,x+63,454,x+54,463,x+45,454],p[5],p[4])
  }
  rect(0,387,960,2.2,p[1])
  rect(0,432,960,2,p[7])
  rect(0,437,960,103,ramp(0,437,0,540,'#0b122500','#091927ed'))
}
function leaves(t,level,amount=22){
  for(let i=0;i<amount;i++){
    const x=1070-((t*(16+i%7*4)+i*67)%1160),y=(41*i+t*(8+i%9))%500+16*sin(t+i)
    at(x,y,.36+i%6*.13,t*.8+i)
    c.scale(1,.66+.32*sin(t*3+i))
    path('M-10 0 Q-2 -6 7 -1 L11 -2 Q4 6 -10 0Z',i%3===0?gold:level===2?'#8fefff':'#eb562b')
    path('M-10 0 Q-3 1 6 -1',null,'#ffdf85',.8)
    end()
  }
}
