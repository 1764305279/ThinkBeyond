// All artwork uses a 1280 × 720 stage. Keep strokes in the local coordinate
// space so the stage, portraits and tiny menu icons share the same drawings.
const $ = id => document.getElementById(id)
const canvas = $('scene')
let c = canvas.getContext('2d')
const ink = '#21192f', milk = '#ffefc7', pink = '#ff9a96', gold = '#ffcc48'
const tau = Math.PI * 2, {sin,cos} = Math
const font = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif'
const paths = new Map()
function start(x=0,y=0,sx=1,sy=sx,angle=0) {
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.scale(sx,sy)
  c.lineCap='round'
  c.lineJoin='round'
}
function end(){ c.restore() }
function paint(path,fill,stroke,width){
  if(fill){ c.fillStyle=fill; c.fill(path) }
  if(stroke && width>0){ c.strokeStyle=stroke; c.lineWidth=width; c.stroke(path) }
}
function p(d,fill,stroke=ink,w=3) {
  let v=paths.get(d)
  if(!v){ v=new Path2D(d); paths.set(d,v) }
  paint(v,fill,stroke,w)
}
function oval(x,y,rx,ry,fill,stroke=null,w=3,angle=0){
  const v=new Path2D()
  v.ellipse(x,y,rx,ry,angle,0,tau)
  paint(v,fill,stroke,w)
}
function box(x,y,w,h,r,fill,stroke=null,line=3){
  const v=new Path2D()
  v.roundRect(x,y,w,h,r)
  paint(v,fill,stroke,line)
}
function line(x,y,u,v,color,width=2){
  c.beginPath(); c.moveTo(x,y); c.lineTo(u,v)
  c.strokeStyle=color; c.lineWidth=width; c.stroke()
}
function label(text,x,y,size,fill=milk,outline=ink,w=0,align='center'){
  c.font='900 '+size+'px '+font
  c.textBaseline='middle'; c.textAlign=align
  if(w){c.lineWidth=w;c.strokeStyle=outline;c.strokeText(text,x,y)}
  c.fillStyle=fill;c.fillText(text,x,y)
}
function grad(y,h,...colors){
  const g=c.createLinearGradient(0,y,0,y+h)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  return g
}
function glow(x,y,r,rgb,alpha=.5){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,'rgba('+rgb+','+alpha+')')
  g.addColorStop(1,'rgba('+rgb+',0)')
  box(x-r,y-r,r*2,r*2,0,g)
}
function sparkle(x,y,size,col='#fff4a9',angle=0){
  start(x,y,size/10,size/10,angle)
  p('M0 -12 Q2 -1 8 0 Q2 1 0 12 Q-2 1 -8 0 Q-2 -1 0 -12',col,null)
  end()
}
function star(x,y,r,on=true){
  start(x,y,r/24)
  p('M0 -22 L7 -8 L23 -6 L12 5 L15 21 L0 13 L-15 21 L-12 5 L-23 -6 L-7 -8 Z',on?'#ffbf29':'#554461',ink,5)
  if(on){
    p('M0 -22 L7 -8 L23 -6 L0 2 L-15 21 L-12 5 L-23 -6 L-7 -8Z','#ffe675',null)
    line(-4,-6,-1,-13,'#fff8cf',3)
  }
  end()
}
function randomStream(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
function shadow(x,y,r){oval(x,y,r,r*.18,'#170f2c75')}
function steam(x,y,t,scale=1) {
  for(let i=0;i<3;i++){
    const a=(t*.47+i/3)%1
    start(x+sin(i*7+t*1.4)*11*scale,y-a*53*scale,scale*(.6+a*.8))
    c.globalAlpha*=.72*sin(a*Math.PI)
    p('M0 8 C12 -5 -16 -7 -4 -21 C-12 -5 13 -7 0 8','#fff1ca',null)
    end()
  }
}
function bun(x,y,s=1){
  start(x,y,s)
  p('M-34 6 Q-34 -11 -12 -20 L-9 -26 L-3 -24 L4 -29 L9 -24 L14 -24 L15 -19 Q36 -8 35 8 Q35 23 0 23 Q-32 23 -34 6Z',grad(-25,48,'#fff9d7','#fff0ba','#e9a05b'))
  p('M-11 -20 Q-21 -14 -21 -6 M-4 -20 Q-10 -13 -9 -9 M4 -20 L6 -14 M12 -20 Q21 -14 22 -8',null,'#c97a45',2)
  oval(-22,1,5,3,'#fffcec')
  end()
}
function dish(level,x,y,s=1){
  start(x,y,s)
  if(level===1)bun(0,0)
  if(level===2){
    line(9,-16,19,-46,ink,12);line(9,-16,19,-46,'#ff8174',7)
    p('M-24 -23 L-19 28 Q0 35 19 28 L24 -23Z',grad(-24,50,'#fff1ca','#efad68','#ad6866'))
    box(-28,-25,56,10,4,'#97e9db',ink)
    for(const [a,b] of [[-11,13],[0,11],[10,18],[-7,24],[2,25],[12,5]])oval(a,b,4,4,'#4c2748')
    line(-16,-9,-14,4,'#fffcdd',4)
  }
  if(level===3){
    p('M-21 6 L-37 15 C-50 9 -49 29 -41 27 C-39 39 -25 31 -29 24 L-12 17Z',milk)
    p('M-24 7 C-22 -13 5 -41 29 -25 Q48 -3 22 14 Q-12 36 -24 7Z',grad(-30,57,'#ffdb57','#ff9430','#b24328'))
    oval(10,-15,12,5,'#fff49a',null,1,-.42)
    for(let i=0;i<4;i++)oval(i*8-10,7-i%2*7,1.6,1.6,'#943539')
  }
  if(level===4){
    box(-31,-11,62,38,5,'#ff8f9c',ink)
    box(-29,8,58,8,1,'#ffe5a1')
    p('M-32 -13 L8 -28 L32 -14 L32 0 Q27 9 20 0 Q11 11 4 2 Q-5 -2 -11 5 Q-21 10 -23 1 L-32 -1Z','#fff6d5')
    oval(6,-25,12,14,'#fb4450',ink)
    p('M-3 -39 L2 -44 L7 -40 L14 -43 L16 -36 L6 -33Z','#67ce73',ink,2)
    oval(2,-27,3,4,'#ffc6ab')
  }
  if(level===5){
    box(-42,-8,84,12,5,'#e5a54f',ink)
    p('M-35 -7 Q-30 22 -16 23 L-18 29 H18 L16 23 Q31 21 35 -7Z','#cb5941')
    oval(0,-9,35,13,'#962c36','#ffb955',4)
    for(let i=-1;i<=1;i++)oval(i*17,-14+i*4,9,7,i===1?'#9fcf4c':'#ffc052',ink,2)
    line(15,-4,32,-39,ink,5)
    line(23,-5,42,-32,ink,5)
    p('M-22 -5 Q-34 -12 -18 -29 Q-26 -13 -7 -8Z','#ff4846',ink,2)
    line(-27,8,27,8,gold,4)
  }
  if(level===6){
    p('M-36 22 L-35 -4 L15 -29 Q40 -22 36 -1 L36 22Z','#f59722')
    p('M-35 -4 L15 -29 Q40 -22 36 -2 Z','#ffe75b')
    for(const [a,b,r] of [[9,-15,5],[21,6,6],[-17,9,6],[-2,13,3],[24,-9,3]])oval(a,b,r,r*.82,'#bf542d')
  }
  end()
}
function duck(x,y,s=1) {
  start(x,y,s)
  p('M-5 -3 Q-15 4 -24 -3 Q-22 20 -2 19 Q22 19 15 -3Z','#ffb91f')
  oval(7,-8,13,13,'#ffe150',ink)
  p('M14 -6 L27 -5 Q25 2 14 0Z','#ff7833',ink,2)
  oval(10,-10,2.4,3,ink)
  p('M-15 7 Q-6 12 0 6',null,'#e77c21',2)
  end()
}
