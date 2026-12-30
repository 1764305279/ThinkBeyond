// Illustration primitives in logical coordinates. The kitchen is painted once per
// resize, on a separate canvas, so grain and other fine details never shimmer.
function fishBrush(ctx){
 const ink='#162d3a'
 function paint(fill,stroke,width=2){
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
 }
 function path(d,fill,stroke,width=2){
  const p=new Path2D(d)
  if(fill){ctx.fillStyle=fill;ctx.fill(p)}
  if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke(p)}
 }
 function oval(x,y,w,h,fill,stroke,width,angle=0){
  ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,2*Math.PI)
  paint(fill,stroke,width)
 }
 function box(x,y,w,h,r,fill,stroke,width){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);paint(fill,stroke,width)
 }
 function group(x,y,angle,scale,draw){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);draw();ctx.restore()
 }
 function tint(g,colors){
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
 }
 const grad=(x,y,u,v,...colors)=>tint(ctx.createLinearGradient(x,y,u,v),colors)
 const glow=(x,y,r,...colors)=>tint(ctx.createRadialGradient(x,y,0,x,y,r),colors)
 function sparkle(x,y,size,color='#fff'){
  group(x,y,.12,size,()=>path('M0 -1.25 Q.12 -.12 .87 0 Q.12 .1 0 1.25 Q-.12 .12 -.87 0 Q-.12 -.12 0 -1.25',color))
 }
 function drop(x,y,r,angle=0){
  group(x,y,angle,r,()=>{
   oval(.15,.33,1.04,.77,'#50241a40')
   oval(0,0,1,.78,grad(-.3,-.8,.25,.9,'#14738183','#8cf3ff59','#fffff7ec'),'#69493161',.075)
   oval(-.34,-.35,.37,.17,'#fff',null,0,-.35)
   oval(.21,-.42,.11,.1,'#fff')
  })
 }
 ctx.lineJoin='round';ctx.lineCap='round'
 return {ink,paint,path,oval,box,group,grad,glow,sparkle,drop}
}

function fishKitchen(ctx,view,theme){
 const {ink,paint,path,oval,box,group,grad,glow,sparkle,drop}=fishBrush(ctx)
 const {w,h}=view, left=480-w/2,top=270-h/2
 const tall=h>760, narrow=w<800
 let seed=378
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const range=(a,b)=>a+rand()*(b-a)
 const tiles={
  sky:['#62e3d6','#30c7bf','#10aaa9','#136776'],
  sea:['#56d6eb','#2ab7d5','#0f8eb8','#14566b'],
  wood:['#b5df82','#85c771','#5da167','#246156'],
  neon:['#aa9cf4','#837ad8','#6564b8','#373579']
 }[theme]
 const size=tall?123:94
 ctx.fillStyle=tiles[3];ctx.fillRect(left-1,top-1,w+2,h+2)
 for(let y=55+size*Math.floor((top-55)/size);y<=top+h;y+=size){
  for(let x=15+size*Math.floor((left-15)/size);x<=left+w;x+=size){
   box(x+1,y+1,size-2,size-2,7,grad(x,y,x+size*.6,y+size,tiles[0],tiles[1],tiles[2]),'#edffdd93',1.6)
   box(x+3,y+3,size-6,size-6,6,rand()>.45?'#e3fffd14':'#112c5910')
   group(x,y,0,size/94,()=>{
    path('M5 35 L5 12 Q5 5 13 5 H62 L12 8 Q9 8 8 12Z','#ffffff66')
    path('M91 28 V82 Q91 91 82 91 H24 L83 87 Q87 87 87 80Z','#114c7130')
    for(let i=0;i<14;i++)oval(range(7,87),range(6,87),rand()*1.2+.2,.7,i%2?'#16556016':'#ffffff2a')
   })
  }
 }
 ctx.fillStyle=glow(429,262,Math.max(w,h)*.72,'#fffad94d','#09677800','#07395278')
 ctx.fillRect(left,top,w,h)
 group(380,130,-.68,1,()=>{
  for(const [x,r] of [[-540,108],[-420,28],[130,128],[280,53]]){
   ctx.fillStyle=grad(x,0,x+r,0,'#ffffff00','#fffaba24','#ffffed22','#ffffff00')
   ctx.fillRect(x,-h-w,r,2*(h+w))
  }
 })
 function shade(x,y,sw,sh){
  oval(x+4,y+8,sw,sh,'#072f41a3')
  oval(x+2,y+4,sw+4,sh+4,'#0634433b')
 }
 function cloth(x,y,angle,s){
  group(x,y,angle,s,()=>{
   box(5,7,258,284,8,'#112c3850')
   box(0,0,258,284,9,'#fff6d8','#572a2c',3)
   ctx.save();ctx.clip()
   ctx.fillStyle='#ec403794'
   for(let i=0;i<300;i+=32){ctx.fillRect(i,0,16,284);ctx.fillRect(0,i,258,16)}
   ctx.setLineDash([4,4]);box(7,7,244,270,3,null,'#9c3127aa',1.5);ctx.setLineDash([])
   path('M0 217 Q50 250 174 240 L260 206 L260 284 H0Z','#a3182a23')
   path('M4 257 Q66 270 190 254',null,'#fff9',2)
   ctx.restore()
  })
 }
 function lemon(x,y,r,angle){
  group(x,y,angle,r/42,()=>{
   oval(2,4,42,42,'#ae5d13','#673a22',2.4)
   oval(0,0,42,42,'#ffca0b','#723a1e',2.5)
   oval(0,0,37,37,'#fff8c9','#ffe551',2)
   for(let i=0;i<9;i++)group(0,0,i*Math.PI*2/9,1,()=>{
    path('M-2 -6 L-10 -28 Q-12 -33 -7 -34 Q0 -36 7 -34 Q12 -33 10 -28 L2 -6 Q0 -2 -2 -6',
      i%3?'#ffd71d':'#ffb816')
    path('M-7 -30 Q-3 -33 4 -32 M-6 -25 L-3 -16 M4 -28 L3 -25',null,'#fff589',2.2)
    if(i%3===2)oval(1,-18,1.7,4,'#fff9db','#e99424',.7)
   })
   path('M-39 -5 Q-35 -27 -16 -36',null,'white',2)
  })
 }
 function leaf(x,y,a,s){
  group(x,y,a,s,()=>{
   path('M0 0 Q-30 -37 -2 -76 Q35 -37 0 0',grad(-14,0,15,-20,'#319144','#8bd430','#358539'),'#124b31',2.6)
   path('M0 8 Q0 -28 -2 -65 M0 -15 L-11 -36 M0 -23 L11 -42 M0 -36 L-10 -51 M0 -44 L7 -56',null,'#d8f56f',1.7)
   path('M-12 -29 Q-16 -43 -6 -59',null,'#eaff94',1.6)
  })
 }
 function chilli(x,y,a,s){
  group(x,y,a,s,()=>{
   path('M0 0 Q-12 -19 -52 -13 Q-85 -5 -115 -20 Q-93 9 -54 13 Q-5 21 0 0',
    grad(-20,-14,-24,16,'#ff953a','#ff3726','#d7191b','#8d1220'),'#452428',2.6)
   path('M-23 -9 Q-40 -12 -65 -5 M-72 -5 L-78 -5',null,'#ffceb2',3)
   path('M-18 -15 L-11 -6 L-21 -3 L-11 3 L-14 12 Q-2 14 3 4 Q15 2 22 -9 L18 -13 Q15 -6 3 -3 Q-6 -16 -18 -15',
    '#65af22','#293b20',2.5)
   path('M-8 -9 L-3 -5',null,'#d3ec5a',2.5)
  })
 }
 function garlic(x,y,a,s){
  group(x,y,a,s,()=>{
   path('M12 -27 Q12 -17 22 -9 C43 19 10 34 -10 24 C-42 18 -30 -9 -11 -15 Q1 -19 4 -30Z',
     grad(-19,-19,4,30,'#fffdf0','#fff4cb','#e5b298'),'#632e26',2.8)
   path('M4 -21 C-21 -6 -20 19 -5 24 M9 -18 C21 -5 13 21 3 25',null,'#c5916d',1.9)
   path('M-1 -12 Q-12 4 -5 13 M-17 -6 L-21 0',null,'#fff',3.3)
  })
 }
 function saucer(x,y,r,soy){
  group(x,y,0,r/70,()=>{
   shade(0,0,71,71)
   oval(0,3,71,71,'#74a1c0',ink,3)
   oval(0,0,71,71,grad(-34,-57,54,65,'#fffde5','#daeced','#fff'),ink,3)
   oval(0,0,65,65,null,'#19548a',2.6)
   oval(0,0,55,55,'#accecc','#18497e',2)
   for(let i=0;i<26;i++)group(0,0,i*Math.PI/13,1,()=>oval(0,60,4,1.8,'#2777a9'))
   if(!soy)return
   oval(0,0,52,52,grad(-25,-41,38,29,'#f69320','#973918','#582220','#230e1b','#5d201a'),'#7f3316',2)
   path('M-43 7 Q-47 -22 -19 -38 M-13 -41 L-6 -43',null,'#ffd392c7',4)
   for(let i=0;i<12;i++){
    const a=rand()*6.28,r=rand()*38
    oval(Math.cos(a)*r,Math.sin(a)*r,3,1.4,'#ffe7a3',null,0,a+.7)
   }
   for(const [x,y] of [[20,2],[14,15],[-13,25],[1,-22]])oval(x,y,5.6,4.7,null,'#93c642',3,.6)
  })
 }
 const width=Math.min(w-44,Math.max(742,w*.76),874), x=480-width/2, right=960-x
 const height=Math.min(h*.67,tall?635:454),y=267-height/2,bottom=y+height
 const pad=tall?Math.min(120,(h-height)*.17):0
 cloth(right-96,bottom-73+pad,-.31,1.12)
 // Board thickness, curved bevels and routed juice groove.
 const rim='#572817',side='#8c411f'
 box(x+5,y+24,width+5,height+4,40,'#113b3999')
 box(x-6,y+17,width+16,height+19,47,'#06354138')
 box(x,y+15,width,height,38,grad(x,0,right,0,'#873514','#cd6f30','#ae501c','#d57831','#853719'),rim,4.5)
 ctx.save();ctx.clip()
 for(let i=0;i<220;i++){
  const a=range(x,right)
  path('M'+a+' '+(bottom-11)+'l'+range(-2,2)+' 30',null,i%6?'#75361e41':'#ffc15b83',range(.6,2.3))
 }
 ctx.restore()
 box(x,y+5,width,height,37,'#e99a44',side,3)
 box(x,y,width,height,37,grad(x,y,right,bottom,'#ffdc89','#ffc765','#ef9541'),rim,4.4)
 box(x+5,y+5,width-10,height-11,32,null,'#fff4ac',4)
 box(x+9,y+10,width-18,height-21,29,null,'#c6662b',1.7)
 ctx.save();ctx.clip()
 const plank=height/(tall?10:6)
 for(let j=0;j<(tall?10:6);j++){
  const b=y+j*plank
  ctx.fillStyle=grad(x,b,right,b+15,...[
   ['#f9b557','#ffd27e','#ffbe65'],['#f9be67','#ffda8d','#ffc168'],
   ['#ffcb74','#ffda8d','#ffbf61'],['#fac264','#ffcb76','#ffb459']
  ][j%4]);ctx.fillRect(x,b,width,plank+.5)
  if(j)path('M'+x+' '+b+'h'+width,null,'#b7632637',2)
  for(let i=0;i<24;i++){
   const s=range(x-90,right),v=range(b+4,b+plank-4),len=range(15,223),d=range(-5,5)
   ctx.beginPath();ctx.moveTo(s,v);ctx.bezierCurveTo(s+len*.3,v+d,s+len*.8,v-d*.7,s+len,v)
   ctx.quadraticCurveTo(s+len*.47,v+d*.15+range(1,3.6),s,v)
   paint(i%3?'#bb601a1c':'#fff4ad63')
  }
 }
 for(const [u,v,r] of [[.15,.71,1],[.33,.13,.71],[.93,.26,.86],[.67,.87,.73],[.14,.34,.66],[.8,.6,.45]]){
  group(x+width*u,y+height*v,0,r,()=>{
   for(let i=0;i<3;i++)oval(0,0,11+i*12,2.6+i*2.8,null,'#b5662535',1.4+i*.3)
   oval(0,0,8,1.8,'#bf621b35')
  })
 }
 for(let i=0;i<70;i++){
  const u=range(x+75,right-75),v=range(y+50,bottom-42)
  group(u,v,range(-1.5,1.5),range(.4,1.3),()=>{
   path('M-32 0 L0 -1 L32 0 L0 1Z','#96411b27')
   path('M-18 1 H13',null,'#fff3ab61',.9)
  })
 }
 ctx.restore()
 box(x+23,y+25,width-46,height-45,19,null,'#ffeca1',6)
 box(x+23,y+22,width-46,height-45,19,null,'#bd5d25',6)
 box(x+23,y+23,width-46,height-45,19,null,'#ea923d',3.8)
 oval(x+58,y+58,17,17,'#86411e','#fff1a2',4)
 oval(x+58,y+58,17,17,'#813c20',rim,2.8)
 oval(x+58,y+62,14,12,tiles[2],rim,1.6)
 // A small fishbone maker's mark burned into the wood.
 group(right-75,bottom-51,-.08,.82,()=>{
  const stamp='#aa502977'
  path('M-31 0 H24 M-6 -12 L3 0 L-6 12 M5 -11 L14 0 L5 11 M17 0 L31 -10 V10Z',null,stamp,4)
  path('M-16 -12 Q-33 -12 -37 0 Q-32 12 -16 12Z',stamp)
  oval(-27,-2,2,2,'#ffc068')
 })
 for(const [a,b,r] of [[-224,62,7],[-237,70,3],[-171,94,4],[180,81,9],[197,76,3],[239,-29,5],[-243,-64,10],[-260,-67,4],[-123,-100,5],[106,104,4],[250,44,3]]){
  drop(480+a,273+b,r,rand()-.5)
 }
 // Culinary props around the playable area.
 const lx=narrow?x+16:x-87,rx=narrow?right-10:right+81
 const ly=narrow?y-pad*.5:y+98-pad,ry=narrow?y-pad*.18:y+76-pad
 saucer(lx,ly,81,false)
 leaf(lx-31,ly-12,1.05,.88)
 lemon(lx-25,ly+16,.96*44,-.32)
 lemon(lx+15,ly-10,45,.28)
 saucer(rx,ry,66,true)
 const by=bottom+pad*.68
 group(narrow?x+17:x-85,by-28,0,1,()=>{
  leaf(-16,3,-.36,1.27);leaf(-12,11,.16,1.68);leaf(5,-9,.63,1.13)
  chilli(57,-36,-.92,1.07);chilli(79,-2,-.51,.93)
  garlic(90,59,.26,.95);garlic(41,56,-.84,.78)
 })
 group(narrow?right-36:right+38,by-2,0,1,()=>{
  leaf(-4,5,1.54,1.39);leaf(9,-14,.56,1.56);leaf(-2,0,-.12,1.28)
  leaf(0,5,1,1.2);leaf(0,6,1.96,.92)
  garlic(2,16,-.53,1.27);garlic(-39,40,.72,.78)
 })
 for(let j=0;j<25;j++){
  const a=j%2?range(x-126,x+75):range(right-16,right+102)
  const b=j%3?range(by+45,by+100):range(ly+102,ly+146)
  if(a>x-13&&a<right+13&&b<bottom+44)continue
  if(j%2)drop(a,b,range(3,8),rand())
  else{
   oval(a+1,b+2,4,4,'#09343d68')
   oval(a,b,4,4,'#523127','#2d1d26',1)
   oval(a-1,b-1.5,1.4,1,'#dea273')
  }
 }
 for(const [a,b] of [[x-43,ly+104],[right+55,ry+118],[right-148,bottom+53]])sparkle(a,b,6,'#ffffebd6')
}
