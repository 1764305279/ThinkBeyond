// All art is drawn at logical resolution. Only the terrain is cached.
const ink = '#4a281f', milk = '#fff9e6', sun = '#ffd334'
let c
function at(x,y,scale,draw,angle=0,sy=scale) {
  c.save()
  c.translate(x,y)
  if(angle) c.rotate(angle)
  c.scale(scale,sy)
  draw()
  c.restore()
}
function grad(y1,y2,...stops) {
  const g=c.createLinearGradient(0,y1,0,y2)
  stops.forEach((col,i)=>g.addColorStop(i/(stops.length-1),col))
  return g
}
function paint(shape,fill,stroke=ink,w=3.6) {
  if(fill) { c.fillStyle=fill; c.fill(shape) }
  if(stroke && w) { c.strokeStyle=stroke; c.lineWidth=w; c.stroke(shape) }
}
const paths = new Map()
function path(d,fill,stroke,w) {
  if(!paths.has(d)) paths.set(d,new Path2D(d))
  paint(paths.get(d),fill,stroke,w)
}
function oval(x,y,rx,ry,fill,stroke=null,w,tilt=0) {
  const p=new Path2D()
  p.ellipse(x,y,rx,ry,tilt,0,Math.PI*2)
  paint(p,fill,stroke,w)
}
function box(x,y,w,h,r,fill,stroke=null,sw) {
  const p=new Path2D()
  p.roundRect(x,y,w,h,r)
  paint(p,fill,stroke,sw)
}
function line(x,y,xx,yy,color,w) {
  c.strokeStyle=color; c.lineWidth=w
  c.beginPath(); c.moveTo(x,y); c.lineTo(xx,yy); c.stroke()
}
function label(t,x,y,s,color=milk,outline=null,w=4,align='center') {
  c.font='1000 '+s+'px "Arial Rounded MT Bold","Arial Black","Microsoft YaHei UI","PingFang SC",sans-serif'
  c.textAlign=align; c.textBaseline='middle'
  if(outline) { c.lineWidth=w; c.strokeStyle=outline; c.strokeText(t,x,y) }
  c.fillStyle=color; c.fillText(t,x,y)
}
function star(x,y,r,color=sun,stroke=ink,w=2,turn=0,n=5) {
  const p=new Path2D()
  for(let i=0;i<2*n;i++){
    const a=i*Math.PI/n+turn, l=i%2?r*(n===4?.28:.54):r
    p.lineTo(x+Math.sin(a)*l,y-Math.cos(a)*l)
  }
  p.closePath(); paint(p,color,stroke,w)
}
function eye(x,y,r,look=0,blink=false) {
  if(blink) { line(x-r*.8,y,x+r*.8,y,ink,4); return }
  oval(x,y,r,r*1.07,'#fff',ink,2.7)
  oval(x+look,y+1,r*.47,r*.62,'#311c23')
  oval(x+look+1,y-r*.23,r*.17,r*.17,'#fff')
}
function blush(x,y) {
  for(const k of [-1,1]) oval(x*k,y,6,3.6,'#ff7f76',null,0,k*-.14)
}
function crown(x,y,size,angle=0) {
  at(x,y,size,()=>{
    path('M-25 -13L-10 -4L0 -21L11 -4L25 -13L20 11Q0 18 -20 11Z',grad(-18,10,'#fff38b','#ffcc1a','#ec8413'))
    for(const [a,b] of [[-25,-14],[0,-22],[25,-14]]) oval(a,b,3.3,3.3,'#ffdf47',ink,2)
    path('M-19 5Q0 11 19 5',null,'#fff382',3.5)
    path('M-6 1L0 -6L6 1L0 7Z','#ff425a',ink,2)
  },angle)
}
function chicken(t,shoot,blink) {
  path('M-13 -25C-26 -42 -12 -52 -5 -39C-5 -63 17 -53 9 -38C30 -49 26 -28 10 -25Z','#ff4645')
  path('M-31 16Q-40 -6 -49 6Q-48 26 -29 26M28 15Q39 -6 47 8Q44 27 25 26','#fcdda8')
  path('M-36 11C-33 -14 -28 -33 0 -33C26 -33 33 -12 36 10Q42 39 0 38Q-42 37 -36 11Z',grad(-30,34,'#fff','#fffdf4','#ffdf9c'))
  blush(24,10)
  for(const i of [-1,1]) {
    eye(i*15,-1,9,-i*2,blink)
    line(i*24,-18,i*6,-10,ink,6)
  }
  at(1,10,1,()=>{
    oval(0,0,13,9+shoot*7,'#fe9c0a',ink,3)
    oval(0,0,8,4+shoot*7,'#69251e')
    oval(0,2+shoot*5,5,2+shoot*2,'#ff7260')
  })
  path('M-30 19Q-18 16 -13 31M30 19Q18 16 13 31',null,'#cd9157',2.5)
}
function coffee(t,shoot,blink) {
  path('M-30 -15L-33 -39Q-31 -45 -12 -32L14 -32Q31 -48 31 -39L30 -12Z','#61c9fc')
  path('M-27 -32L-25 -22L-17 -28M25 -32L24 -22L17 -27','#ff898d',null)
  box(6,-55,10,39,4,'#ff5771',ink,3)
  for(let i=0;i<3;i++) line(8,-49+i*9,14,-52+i*9,'#fff4e1',4)
  oval(0,-17,29,18,'#baf5ff',ink,3)
  path('M-32 -13L-26 26Q-25 39 0 39Q26 39 26 26L32 -13Z',grad(-13,38,'#f1ffff','#8aefff','#449dff'))
  box(-37,-21,74,12,6,'#29cce9',ink,3.3)
  line(-31,-17,25,-17,'#cffffc',3)
  for(const i of [-1,1]) {
    eye(i*13,4,7,0,blink)
    line(i*21,-2,i*5,-2,ink,4)
    line(i*15,15,i*8,15,'#6492c7',2)
    line(i*23,7,i*31,5,ink,2)
    line(i*22,11,i*29,13,ink,2)
  }
  path('M-6 9Q-4 13 0 9Q4 13 6 9',null,ink,2.6)
  if(shoot) oval(0,12,4,shoot*5,ink)
  for(let i=-2;i<3;i++) oval(i*9,26+2*Math.cos(i*3),3.8,3.8,'#4a3e62')
  star(-29,-23,10,'white','#1481ad',2,.25,4)
}
function durian(t,shoot,blink) {
  path('M0 -26Q-18 -54 14 -47',null,ink,6)
  star(16,-48,9+Math.sin(t*9)*2,'#ffb200','#ad391b',2,t,6)
  star(16,-48,5,'#fffaa5',null)
  star(0,4,45,'#66ae37',ink,4,t*.05,14)
  star(0,3,39,'#d7ee40','#43792d',2,0,13)
  oval(0,4,30,29,grad(-25,28,'#fff375','#ffb214'),ink,3)
  for(const i of [-1,1]) {
    eye(i*13,-5,9,-i*2,blink)
    line(i*20,-20,i*7,-15,ink,4.5)
  }
  path('M-20 7Q0 18 20 7Q16 27 0 27Q-17 26 -20 7Z','#fff',ink,2.8)
  for(let i=-1;i<=1;i++) line(i*9,13,i*8,23,ink,2)
}
function frog(t,shoot,blink) {
  path('M-34 2Q-42 31 -15 34L15 34Q43 29 33 2Z','#45ae4c')
  path('M-35 8Q-44 -2 -32 -16Q0 -43 32 -16Q44 -2 35 8Q30 25 0 25Q-30 25 -35 8Z',grad(-27,22,'#d7fa59','#63dd55','#3bcf69'))
  for(const k of [-1,1]) {
    oval(21*k,-16,17,17,'#8bee46',ink,3.7)
    eye(k*21,-15,11,k*(-2+shoot),blink)
    oval(23*k,27,11,7,'#64d958',ink,3)
  }
  path('M-17 4Q8 12 19 1Q13 19 0 18Q-13 18 -17 4Z','#a63948',ink,3)
  blush(27,4)
  path('M-2 -53L14 -53L5 -37L15 -36L-6 -14L-2 -30L-14 -30Z',sun,ink,3.2)
}
const towers=[chicken,coffee,durian,frog]
function sausage(t,hurt,blink) {
  for(const k of [-1,1]) {
    line(k*14,22,k*18,39,ink,6)
    oval(20*k,39,9,5.5,ink)
  }
  const swing=Math.sin(t*7)*4
  path('M-29 -16L-42 28Q0 44 43 28L27 -16Z','#ed3954')
  box(-29,-41,58,78,29,grad(-41,37,'#ff9c52','#ff6049','#d1342a'),ink,4.5)
  path('M-21 -20Q-19 -28 -12 -30',null,'#ffd498',5)
  for(let i=0;i<3;i++) line(-12+i*10,30-i*2,-5+i*10,23-i*2,'#ae3628',3.5)
  for(const k of [-1,1]) {
    line(k*26,9,k*38,-5+k*swing,ink,5)
    oval(k*39,-5+k*swing,7,8,milk,ink,3)
    eye(k*12,-6,9,-k*3,blink||hurt)
    line(k*6,-24,k*16,-20,ink,4)
  }
  blush(20,5)
  oval(0,10,8,hurt?11:7,'#822532',ink,3)
  oval(0,13,4.5,3,'#ff8587')
  path('M31 -26Q47 -14 36 -11Q28 -10 31 -26Z','#9afaff',ink,2)
  crown(-5,-42,.98,-.18)
}
function diner(kind,t,blink=false) {
  const boss=kind===3, shrimp=kind===1, tank=kind===2
  const skin=['#ff79aa','#ff7638','#b788ef','#fff7e5'][kind]
  const shoe=Math.sin(t*15)*5
  for(const k of [-1,1]) oval(k*15,29+shoe*k,10,6,boss?ink:skin,ink,3)
  if(boss) {
    for(const k of [-1,1]) oval(k*29,-18,11,12,ink)
    path('M-33 9Q3 2 38 10L42 29Q0 39 -36 29Z','#f6423e')
    path('M-36 14L-51 1L-59 7L-39 23Z','#707481')
    oval(-52,-1,15,18,'#55516a',ink,4)
  } else if(shrimp) {
    path('M-22 21Q-56 18 -42 1L-30 7Q-39 -9 -26 -8L-14 6Z','#ff915f')
    path('M0 -20Q-7 -50 15 -45M3 -20Q24 -48 31 -36',null,ink,3)
  } else {
    at(-34,6,.94,()=>{
      line(1,17,1,-20,ink,7)
      line(1,17,1,-20,'#d5e6fa',3)
      if(tank) oval(1,-25,9,13,'#dedcff',ink,3)
      else {
        path('M-8 -34L-8 -22Q-8 -12 1 -12Q10 -12 10 -22L10 -34M1 -34L1 -18',null,ink,4)
        line(-6,-21,7,-21,'#ffe4d4',2)
      }
      oval(1,4,8,7,skin,ink,3)
    },-.3+.1*Math.sin(t*9))
  }
  oval(0,2,shrimp?27:34,29,grad(-26,32,boss?'#fff':'#ffe3c2',skin,skin),ink,4)
  if(boss) for(const k of [-1,1]) oval(k*15,-2,13,14,ink)
  for(const k of [-1,1]) {
    eye(5+k*12,-4,shrimp?8:9,3,blink)
    if(boss||shrimp) line(6+k*20,-16,5+k*5,-10,ink,4)
  }
  if(!boss) blush(23,9)
  path('M-9 9Q4 13 24 6Q22 26 10 24Q-6 25 -9 9Z','#8e2c39',ink,3)
  if(!shrimp) oval(14,21,7,6,'#ff5d73','#912e35',2,.4)
  path('M-6 11L-1 16L3 12M19 9L22 14L24 8','#fff',null)
  if(boss) {
    path('M-21 -19L-22 -30C-52 -42 -16 -66 -10 -50C-5 -73 23 -59 18 -46C38 -56 43 -31 23 -30L22 -19Z','#fff')
    line(-20,-25,21,-25,'#c1b8ce',3)
  } else if(tank) {
    path('M-30 -11Q-34 -41 1 -39Q33 -37 31 -12Z',grad(-39,-11,'#fef7ff','#9892bc'))
    box(-37,-18,75,9,4,'#b8c4df',ink,3)
    box(-9,-45,18,8,4,'#9383ad',ink,3)
    line(-19,-26,-13,-31,'white',4)
  } else if(shrimp) {
    path('M-25 -18Q-39 -32 -45 -23L-40 -14L-25 -11M-24 -17Q-35 -18 -41 -5L-27 -6Z','#fff')
    path('M-25 -15Q1 -25 23 -15L25 -21Q1 -33 -24 -23Z','#fff',ink,2.5)
  } else {
    path('M-9 -24Q-20 -39 -8 -37Q0 -36 -4 -30Q3 -41 12 -34Q16 -29 7 -24',skin,ink,3)
  }
}
