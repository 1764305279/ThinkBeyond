// Ink, cut paper and screen-tone marks shared by the title and the street.
const canvas = document.querySelector('canvas')
let c = canvas.getContext('2d', {alpha:false})
const ink = '#321c32', milk = '#fff9dd', orange = '#ff8d22', red = '#ff3c32'
const fonts = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif'
const TAU = Math.PI*2
const {sin,cos,abs,min,max,floor} = Math
const clamp = (x,lo=0,hi=1) => max(lo,min(hi,x))
// Rasterize the expensive decorations once. Reuse them across frames,
// including resized viewports, without changing world-space coordinates.
function tile(width,height,draw,ratio=1.5) {
  const image=document.createElement('canvas')
  image.width=Math.ceil(width*ratio)
  image.height=Math.ceil(height*ratio)
  const main=c
  try {
    c=image.getContext('2d')
    c.scale(ratio,ratio)
    c.lineCap=c.lineJoin='round'
    draw()
  } finally {c=main}
  return image
}
function at(x,y,scale=1,angle=0,sy=scale) {
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.scale(scale,sy)
}
function end() { c.restore() }
function paint(p,color,width=0,edge=ink) {
  if(color) {c.fillStyle=color; c.fill(p)}
  if(width) {c.lineWidth=width; c.strokeStyle=edge; c.stroke(p)}
}
const shapes = new Map()
function path(d,color,width,edge) {
  // Cache only constant paths. Animated coordinates must not accumulate.
  let p=shapes.get(d)
  if(!p) {
    p = new Path2D(d)
    if (shapes.size<320) shapes.set(d,p)
  }
  paint(p,color,width,edge)
}
function line(d,color,width) { path(d,null,width,color) }
function ellipse(x,y,rx,ry,color,width,edge,angle=0) {
  const p=new Path2D()
  p.ellipse(x,y,rx,ry,angle,0,TAU)
  paint(p,color,width,edge)
}
function box(x,y,w,h,r,color,width,edge) {
  const p=new Path2D()
  p.roundRect(x,y,w,h,r)
  paint(p,color,width,edge)
}
function rect(x,y,w,h,color) {c.fillStyle=color; c.fillRect(x,y,w,h)}
function gradient(y,h,...colors) {
  const g=c.createLinearGradient(0,y,0,y+h)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function label(str,x,y,size,color=milk,outline=0,border=ink,align='center') {
  c.font='1000 '+size+'px "Arial Black",Arial,'+fonts
  c.textAlign=align
  c.textBaseline='middle'
  if(outline) {
    c.strokeStyle=border
    c.lineWidth=outline
    c.strokeText(str,x,y)
  }
  c.fillStyle=color
  c.fillText(str,x,y)
}
function sparkle(x,y,r,color='#fff',angle=0) {
  at(x,y,r,angle)
  path('M0 -1 Q.1 -.1 .83 0 Q.1 .1 0 1 Q-.1 .1 -.83 0 Q-.1 -.1 0 -1',color)
  end()
}
function star(x,y,r,color,angle=0,width=0) {
  at(x,y,r,angle)
  path('M0 -1 L.3 -.36 .95 -.31 .47 .19 .59 .81 0 .53 -.59 .81 -.47 .19 -.95 -.31 -.3 -.36Z',color,width/r)
  end()
}
function egg(x,y,scale=1,turn=0) {
  at(x,y,scale,turn)
  path('M-15 1 Q-11 -7 -8 -10 Q3 -18 10 -9 Q16 -7 17 1 Q21 13 6 14 L-7 14 Q-21 12 -15 1Z','#f5ae4a',2.8)
  path('M-15 -1 Q-10 -8 -8 -11 Q2 -19 10 -10 Q16 -9 17 -1 Q19 10 6 11 L-7 11 Q-20 10 -15 -1Z','#fffbe5',2)
  ellipse(1,-1,8.4,8.2,'#ff930d',1.5,'#cc560e')
  ellipse(1,-3,7,5.6,'#ffd31c')
  ellipse(-2,-5,2.5,1.5,'#fff')
  end()
}
function heart(x,y,s,filled=true) {
  at(x,y,s)
  path('M0 16 C-34 -5 -10 -23 0 -10 C10 -23 34 -5 0 16Z',filled?'#e42146':'#6a4652',3)
  if(filled) {
    path('M0 9 C-26 -6 -10 -18 0 -8 C10 -18 26 -6 0 9','#ff5a63')
    ellipse(-7,-6,3.6,2.1,'white',0,ink,-.6)
  }
  end()
}
function chili(x,y,s,angle) {
  at(x,y,s,angle)
  path('M-49 7 Q-19 14 -3 -8 C11 -30 41 -15 28 3 Q7 32 -49 7Z','#e42431',4)
  path('M-40 10 Q-16 12 1 -8 Q18 -21 26 -8 Q9 12 -16 13Z','#ff6341')
  line('M-3 1 Q8 -11 16 -10',milk,3)
  path('M12 -15 Q18 -21 28 -18 Q38 -32 45 -19 L44 -14 Q36 -21 32 -13 Q40 -4 28 4 L26 -6 L17 -4 L20 -11Z','#80c51d',3)
  end()
}
