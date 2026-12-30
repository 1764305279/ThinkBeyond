// Shapes use a 960 × 540 stage. The menu and the actors share a single rig.
const canvas = document.querySelector('canvas')
const screen = canvas.getContext('2d', {alpha:false})
let ctx = screen
const ink = '#251736', paper = '#fff6d6', yellow = '#ffce38'
const tones = ['#ff503a', '#3be5f3'], darks = ['#bc1933', '#1260b7']
const names = ['椒急哥', '冻无语']
const {PI, sin, cos} = Math
const tau = 2 * PI
function group(x=0,y=0,angle=0,scale=1,sy=scale) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  ctx.scale(scale,sy)
}
function end() { ctx.restore() }
function paint(fill,line,width=2) {
  if (fill) { ctx.fillStyle=fill; ctx.fill() }
  if (line) { ctx.strokeStyle=line; ctx.lineWidth=width; ctx.stroke() }
}
function oval(x,y,w,h,fill,line,width,angle=0) {
  ctx.beginPath()
  ctx.ellipse(x,y,w,h,angle,0,tau)
  paint(fill,line,width)
}
function dot(x,y,r,fill,line,width) { oval(x,y,r,r,fill,line,width) }
function rect(x,y,w,h,r,fill,line,width) {
  ctx.beginPath()
  ctx.roundRect(x,y,w,h,r)
  paint(fill,line,width)
}
function path(d,fill,line,width=2) {
  const p = new Path2D(d)
  if (fill) { ctx.fillStyle=fill; ctx.fill(p) }
  if (line) { ctx.strokeStyle=line; ctx.lineWidth=width; ctx.stroke(p) }
  return p
}
function stroke(d,color=ink,size=2) { path(d,null,color,size) }
function line(x,y,u,v,color,size) {
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(u,v); paint(null,color,size)
}
function grad(y,h,...colors) {
  const g = ctx.createLinearGradient(0,y,0,y+h)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function glow(x,y,w,color) {
  const g = ctx.createRadialGradient(x,y,0,x,y,w)
  g.addColorStop(0,color); g.addColorStop(1,color.slice(0,7)+'00')
  dot(x,y,w,g)
}
function label(text,x,y,size=15,fill=paper,outline,weight=900,align='center',width=4) {
  ctx.font=weight+' '+size+'px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif'
  ctx.textAlign=align; ctx.textBaseline='middle'
  if(outline) {ctx.lineWidth=width;ctx.strokeStyle=outline;ctx.strokeText(text,x,y)}
  ctx.fillStyle=fill;ctx.fillText(text,x,y)
}
function sparkle(x,y,w,h,color=paper,edge) {
  group(x,y,0,w/10,h/10)
  path('M0 -10 Q1 -1 10 0 Q1 1 0 10 Q-1 1 -10 0 Q-1 -1 0 -10Z',color,edge,1.5)
  end()
}
function glove(x,y,angle,scale) {
  group(x,y,angle,scale,Math.abs(scale))
  path('M-7 7 Q-17 5 -16 -3 Q-15 -8 -9 -4 Q-17 -18 -9 -19 Q-5 -20 -2 -12 Q-3 -24 3 -23 Q9 -22 7 -11 Q13 -20 17 -15 Q21 -9 11 3 Q4 11 -7 7Z','#fffcf2',ink,3)
  stroke('M-9 -4 Q-2 -6 0 0',ink,2)
  rect(-9,4,19,7,3,'#d2d9ff',ink,2.5)
  end()
}
function sneaker(x,y,angle,i,s) {
  group(x,y,angle,s,Math.abs(s))
  path('M-12 -6 Q-7 -12 1 -10 L5 -6 Q19 -10 21 3 L20 8 Q4 13 -14 7Z',tones[i],ink,3)
  path('M-14 3 Q1 7 21 2 Q25 10 16 11 L-13 10Z',paper,ink,2.6)
  line(4,-6,7,-2,paper,2.8); line(9,-7,12,-4,paper,2.8)
  end()
}
function eyes(i,blink,squint) {
  if (blink || squint) {
    stroke('M-26 -17 L-7 -10 L-25 -6 M27 -17 L10 -10 L27 -6',ink,5)
    return
  }
  for (const side of [-1,1]) {
    const x=side*16+2, y=i?-11:side==1?-13:-9
    group(x,y,i?side*0.03:side*0.17)
    oval(0,0,16.8,i?16.5:19.3,'#fffdf4',ink,3.2)
    dot(i?3:side===1?-4:6,i?4:1,i?4.4:5,ink)
    if(!i) dot(side===1?-5:5,-.5,1.55,'white')
    if(i){
      path('M-16 -2 C-15 -22 13 -22 16 -2 Z','#5cd9ef',ink,2.8)
      line(-17,-2,17,-2,ink,3.2)
      stroke('M-9 17 Q-3 21 5 19','#215ba3',2)
    } else {
      stroke('M-10 -24 Q-2 -32 9 -25',ink,5)
    }
    end()
  }
}
function chili(blink,ouch,joy) {
  const pod='M-27 -39 C-3 -58 40 -46 43 -11 C49 32 12 57 -45 39 Q-58 35 -44 29 C-28 21 -48 -20 -27 -39Z'
  path(pod,'#ff4930',ink,4.6)
  path('M-47 35 C-22 31 24 49 40 -13 C48 24 18 54 -47 35Z','#cf1637')
  path('M-36 -19 Q-29 -50 8 -42 Q-22 -39 -36 -19Z','#ff9160')
  oval(-31,-22,3.5,8,'#fff5be',null,0,.4)
  dot(-35,-10,2,'#ffc87b')
  path('M-31 -33 Q-28 -47 -14 -49 Q-14 -59 -24 -63 Q-24 -72 -11 -69 Q1 -61 -3 -51 Q14 -56 25 -43 Q12 -42 9 -36 L-4 -41 Q-9 -34 -19 -33 L-17 -42Z','#50d651',ink,3.5)
  stroke('M-17 -65 Q-10 -64 -9 -56','#d3ff60',3)
  group(1,0)
  eyes(0,blink,ouch)
  oval(-27,10,6,3.5,'#ffaca1')
  oval(34,6,4,3,'#ffafa2')
  group(5,1,-.08)
  const mouth=joy?'M-22 10 Q-3 14 21 6 Q14 40 -15 28Z':'M-21 25 Q-22 8 1 6 Q21 4 21 22 Q24 37 0 36 Q-23 36 -21 25Z'
  path(mouth,'#551333',ink,3.4)
  group();ctx.clip(new Path2D(mouth))
  oval(5,36,19,12,'#ff6a83',ink,2)
  rect(-13,4,12,13,2,'#fffdef',ink,1.7)
  rect(-1,3,12,13,2,'#fffdef',ink,1.7)
  end();end();end()
}
function tofu(blink,ouch,joy) {
  // A block of frozen bean curd, complete with frost pockets and a crooked quiff.
  path('M-45 -31 Q-44 -41 -32 -42 L22 -46 Q30 -46 35 -40 L43 -32 Q47 -28 46 -18 L45 28 Q44 39 31 40 L-29 43 Q-43 43 -44 30Z','#46baf1',ink,4.5)
  path('M-43 -29 Q-41 -38 -31 -39 L22 -44 Q29 -44 39 -32 L29 -25Z','#e8fffe')
  path('M-30 -32 L27 -34 Q36 -34 36 -24 L35 27 Q35 36 26 38 L-30 40 Q-42 40 -42 28 L-43 -22 Q-42 -31 -30 -32Z',grad(-32,73,'#b8fffb','#62eafa','#34c9ef'))
  stroke('M-38 -15 L-38 -21 Q-38 -27 -30 -27 L-19 -28','#fff',3.6)
  for (const [x,y,r] of [[-32,29,4],[-22,34,2],[26,22,3],[30,29,2],[-20,-37,3],[15,-39,2],[40,-14,2],[40,13,2]]) {
    oval(x,y+1.5,r,r*.8,'#beffff')
    oval(x,y,r,r*.8,'#239edf')
  }
  path('M-12 -42 L-21 -56 Q-22 -61 -15 -59 L-6 -54 L-2 -66 Q2 -70 7 -64 L10 -54 L19 -57 Q26 -57 22 -50 L16 -44Z','#70efff',ink,3.4)
  stroke('M-1 -59 L1 -62 L4 -57','#fff',2.5)
  group(-5,3)
  eyes(1,blink,ouch)
  oval(-29,11,6,3.3,'#ff93a0');oval(30,10,6,3.3,'#ff93a0')
  if(joy) {
    path('M-13 13 Q0 21 17 11 Q8 36 -8 27Z','#ec5377',ink,3)
  } else {
    path('M-15 20 Q-19 11 -2 12 L14 12 Q26 13 18 21 Q20 28 10 28 L-6 28 Q-18 28 -15 20Z','#ff8092',ink,3.1)
    stroke('M-13 20 Q0 18 18 20',ink,2.6)
    line(-8,15,-3,15,'#ffd6c2',2.4)
  }
  end()
}
function mascot(i,x,y,s,t,pose='idle',face=1,angle=0) {
  const air=pose==='air', running=pose==='run', joy=pose==='win', ouch=pose==='ouch'
  const kick=air||joy ? 1 : running ? sin(t*22) : .1
  const bounce=running ? Math.abs(sin(t*22))*6 : air ? 0 : sin(t*4+i)*2
  group(x,y,angle,face*s,s)
  for(const a of [-1,1]) {
    const shoeX=a*(16+22*Math.abs(kick)), shoeY=55-(a>0?22:7)*Math.abs(kick)
    const bend=a*18+kick*11
    stroke('M'+(a*13)+' 25 Q'+bend+' 49 '+shoeX+' '+shoeY,ink,7)
    sneaker(shoeX,shoeY,-a*.45*kick,i,a*(air?1:.89))
  }
  group(0,-bounce,air?.04:running?.13:0,1,1+bounce*.004)
  for(const a of [-1,1]) {
    const reach=air||joy||ouch
    const handY=reach?(a<0?-35:-26)+sin(t*5)*6:running?15+a*kick*27:26
    const handX=a*(reach?65:running?57:50)
    stroke('M'+(a*34)+' 9 Q'+a*(reach?64:52)+' '+(reach?20:5)+' '+handX+' '+handY,ink,6.5)
    glove(handX,handY,reach?a*.42:a*2.5,a*(air?.97:.77))
  }
  const blink=((t+i*1.4)%3.85)>3.73
  if(i) tofu(blink,ouch,joy)
  else chili(blink,ouch,joy)
  end();end()
}
