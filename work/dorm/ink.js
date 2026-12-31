// A single coordinate system for drawing, touch targets and keyboard focus.
const stage = document.querySelector('main'), paper = document.querySelector('canvas')
const live = document.querySelector('#live')
let g = paper.getContext('2d'), W, H, tall, ratio
const ink='#201638', cream='#fff6d9', yellow='#ffe054', pink='#ff6481', mint='#63f5ca'
const pi=Math.PI, sin=Math.sin, cos=Math.cos, clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
const paths=new Map()
function shape(d) {
  if (!paths.has(d)) paths.set(d, new Path2D(d))
  return paths.get(d)
}
function paint(p,f,c=ink,w=5){
  if(f){g.fillStyle=f;g.fill(p)}
  if(c && w){g.strokeStyle=c;g.lineWidth=w;g.stroke(p)}
}
function path(d,...style){paint(shape(d),...style)}
function box(x,y,w,h,r,...style) {
  const p=new Path2D()
  p.roundRect(x,y,w,h,r)
  paint(p,...style)
}
function oval(x,y,rx,ry,...style){
  const p=new Path2D()
  p.ellipse(x,y,rx,ry,0,0,2*pi)
  paint(p,...style)
}
function line(x,y,a,b,c,w=3){
  g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.lineWidth=w;g.strokeStyle=c;g.stroke()
}
function fill(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
function layer(x,y,s,angle,fn,sy=s) {
  g.save();g.translate(x,y);g.rotate(angle);g.scale(s,sy);fn();g.restore()
}
function clip(d,fn){g.save();g.clip(typeof d==='string'?shape(d):d);fn();g.restore()}
function grad(y,h,...cols){
  const l=g.createLinearGradient(0,y,0,y+h)
  cols.forEach((c,i)=>l.addColorStop(i/(cols.length-1),c))
  return l
}
function glow(x,y,r,c){
  const l=g.createRadialGradient(x,y,0,x,y,r)
  l.addColorStop(0,c);l.addColorStop(1,c.slice(0,7)+'00');fill(x-r,y-r,r*2,r*2,l)
}
function label(str,x,y,size,c=cream,edge=null,stroke=5,align='center',max=1500) {
  g.font='1000 '+size+'px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'
  g.textAlign=align;g.textBaseline='middle'
  if(edge){g.lineWidth=stroke;g.strokeStyle=edge;g.strokeText(str,x,y,max)}
  g.fillStyle=c;g.fillText(str,x,y,max)
}
function star(x,y,s,c=yellow,a=0) {
  layer(x,y,s/20,a,()=>path('M0 -26 Q3 -3 19 0 Q3 3 0 26 Q-3 3 -19 0 Q-3 -3 0 -26Z',c,null))
}
function medal(x,y,s,on=true){
  layer(x,y,s/25,0,()=>{
    path('M-2 -23 Q0 -27 3 -22 L9 -10 L23 -8 Q29 -7 24 -2 L14 8 L17 21 Q17 27 11 23 L0 17 L-13 24 Q-17 26 -16 20 L-14 8 L-24 -3 Q-28 -8 -22 -8 L-9 -10Z',on?grad(-20,40,'#fff9ad','#ffcc23','#ff8e2c'):'#726699',ink,4)
    if(on)line(-7,-5,0,-14,'white',4)
  })
}
function coin(x,y,s){
  layer(x,y,s/22,0,()=>{
    oval(0,2,21,21,'#e97b19',ink,4)
    oval(0,-1,20,19,'#ffcf2d','#fff0a0',2)
    oval(0,-1,14,14,'#ffad20','#e57a1a',2)
    path('M-1 -13 L8 -2 L1 11 L-8 0Z','#ffef6a','#e98113',2)
    star(-14,-14,7,'#fffbd2')
  })
}
function bolt(x,y,s) {
  layer(x,y,s/20,0,()=>path('M-1 -22 L14 -22 L5 -5 L16 -5 L-9 23 L-4 5 L-16 5Z','#7effff','#224078',3))
}
function crescent(x,y,s){
  layer(x,y,s/32,-.12,()=>path('M12 -30 C-36 -44 -48 28 -2 32 Q22 35 32 8 C7 22 -18 -10 12 -30Z','#ffed8d','#ffbc55',2))
}
function dots(x,y,w,h,step,color){
  for(let j=0;j<h/step;j++)for(let i=0;i<w/step;i++)
    oval(x+(i+j%2*.5)*step,y+j*step,step*.13,step*.13,color,null)
}
// Cache only scenery. Character joints and effects use the current frame.
let scenery
function backdrop(key,paintScene) {
  if(scenery?.key!==key) {
    const canvas=document.createElement('canvas'), prev=g
    canvas.width=paper.width; canvas.height=paper.height
    g=canvas.getContext('2d'); setupPen(); paintScene(); g=prev
    scenery={canvas,key}
  }
  g.drawImage(scenery.canvas,0,0,W,H)
}
function setupPen(){
  g.setTransform(paper.width/W,0,0,paper.height/H,0,0)
  g.lineCap='round';g.lineJoin='round'
}
function resize(){
  const style=getComputedStyle(document.body)
  const w=document.documentElement.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)
  const h=document.body.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)
  tall=w/h<1.13
  W=tall?720:1280;H=tall?clamp(720*h/w,1100,1550):720
  const fit=Math.min(w/W,h/H)
  ratio=clamp(fit*devicePixelRatio,1,2)
  paper.width=Math.round(W*ratio);paper.height=Math.round(H*ratio)
  stage.style.width=W*fit+'px';stage.style.height=H*fit+'px'
  scenery=null;setupPen()
}
