const canvas = document.querySelector('canvas')
let c = canvas.getContext('2d'), W, H, tall, unit, clock = 0
const ink = '#352039', cream = '#fff8de', white = '#fffef7', gold = '#ffcb32'
const {PI, sin, cos, abs, min, max, hypot} = Math
const turn = PI * 2, clamp = (x,a,b) => min(b,max(a,x))
const paths = new Map()
function color(top, bottom, y, h) {
  const g = c.createLinearGradient(0, y, 0, y+h)
  g.addColorStop(0,top); g.addColorStop(1,bottom)
  return g
}
function at(x,y,s,angle,draw,sy=s) {
  c.save(); c.translate(x,y); c.rotate(angle); c.scale(s,sy)
  draw()
  c.restore()
}
function paint(p,fill,line,width) {
  if (fill) {c.fillStyle=fill; c.fill(p)}
  if (line && width) {c.strokeStyle=line;c.lineWidth=width;c.stroke(p)}
}
function path(d,f,s=ink,w=3) {
  if (!paths.has(d)) paths.set(d,new Path2D(d))
  paint(paths.get(d),f,s,w)
}
function line(x,y,X,Y,s=ink,w=3) {
  c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y)
  c.strokeStyle=s; c.lineWidth=w; c.stroke()
}
function oval(x,y,rx,ry,f,s=ink,w=3,angle=0) {
  const p=new Path2D(); p.ellipse(x,y,rx,ry,angle,0,turn); paint(p,f,s,w)
}
function dot(x,y,r,f,s=null,w=3) {oval(x,y,r,r,f,s,w)}
function box(x,y,w,h,r,f,s=ink,lw=3) {
  const p=new Path2D(); p.roundRect(x,y,w,h,r); paint(p,f,s,lw)
}
function poly(a,f,s=ink,w=3) {
  const p=new Path2D(); p.moveTo(a[0],a[1])
  for(let i=2;i<a.length;i+=2) p.lineTo(a[i],a[i+1])
  p.closePath(); paint(p,f,s,w)
}
function star(x,y,r,f=gold,s=ink,w=2,n=5,ratio=.52,angle=0) {
  const points=[]
  for(let i=0;i<n*2;i++){
    const a=i*PI/n+angle, size=i%2?r*ratio:r
    points.push(x+sin(a)*size,y-cos(a)*size)
  }
  poly(points,f,s,w)
}
function shine(x,y,r=6,f=white) {star(x,y,r,f,null,0,4,.28)}
function label(str,x,y,size,fill=ink,stroke=null,width=3,align='center',limit=1000) {
  c.font='900 '+size+'px "Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif'
  c.textAlign=align; c.textBaseline='middle'
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.strokeText(str,x,y,limit)}
  c.fillStyle=fill; c.fillText(str,x,y,limit)
}
function bold(str,x,y,size,fill=white,width=4,limit=1000){
  label(str,x,y+1.6,size,fill,ink,width+1,'center',limit)
  label(str,x,y,size,fill,ink,width,'center',limit)
}
function rays(x,y,n,r,fill) {
  for(let i=0;i<n;i++){
    const a=turn*i/n, b=a+PI*.73/n
    poly([x,y,x+r*cos(a),y+r*sin(a),x+r*cos(b),y+r*sin(b)],fill,null)
  }
}
function heart(x,y,s,full) {
  at(x,y,s,0,()=>{
    path('M0 11 C-31 -7 -8 -19 0 -8 C8 -19 31 -7 0 11Z',full?'#fe4560':'#937287',ink,2.5)
    if(full) path('M-9 -3 Q-9 -8 -5 -7',null,'#fffad2',2.5)
  })
}
