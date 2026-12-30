// Project markings onto the live cross sections. The eye, stripes and fins
// move around the long axis as the fish rolls over and exposes its belly.
function drawFish(ctx,fish,t,aim,impact=0){
 const {path,ink,paint,oval,group,grad,sparkle}=fishBrush(ctx)
 const {ribs:r,tail,roll,lift}=fish
 const sin=Math.sin(roll),cos=Math.cos(roll),side=Math.sign(cos)||1
 function at(i,f=0,along=0){
  const {x,y,angle,radius}=r[i],c=Math.cos(angle),s=Math.sin(angle)
  return {x:x+c*along-s*radius*f,y:y+s*along+c*radius*f}
 }
 function curve(points,join=false){
  const p=points[0]
  if(join)ctx.lineTo(p.x,p.y)
  else ctx.moveTo(p.x,p.y)
  for(let j=1;j<points.length-1;j++){
   const a=points[j],b=points[j+1]
   ctx.quadraticCurveTo(a.x,a.y,(a.x+b.x)/2,(a.y+b.y)/2)
  }
  const end=points.at(-1);ctx.lineTo(end.x,end.y)
 }
 function patch(points,fill,stroke,width){
  ctx.beginPath();curve(points);ctx.closePath();paint(fill,stroke,width)
 }
 const edge=f=>r.map((_,i)=>at(i,typeof f==='number'?f:f(i)))
 const mid=r[8],light=mid.y-80
 const shadow=Math.min(1,lift/151)
 // Contact shadow stays on the wood as the fish leaves the board.
 ctx.save()
 ctx.globalAlpha=1-shadow*.64
 oval(mid.x+43,mid.y+lift+61,194-38*shadow,26-10*shadow,'#7335192e')
 oval(mid.x+30,mid.y+lift+58,141-32*shadow,24-13*shadow,'#71311b47')
 if(lift<35){
  ctx.globalAlpha*=1-lift/35
  ctx.translate(5,12)
  patch([...edge(-1),...edge(1).reverse()],'#672a163d')
  patch(tail,'#672a163d')
 }
 ctx.restore()
 const gold=grad(0,r[16].y-59,0,r[16].y+69,'#fff778','#ffb520','#f07513','#ffbe26','#fa7c17')
 patch(tail,gold,ink,4.6)
 ctx.save();ctx.clip()
 const root=r.at(-1)
 for(const i of [2,3,4,6,7,8]){
  const a=tail[i],b=tail[i<5?3:7]
  ctx.beginPath();ctx.moveTo(root.x-5,root.y)
  ctx.quadraticCurveTo((a.x+root.x)/2,(a.y+root.y)/2,(a.x*.83+b.x*.17),(a.y*.83+b.y*.17))
  paint(null,i%2?'#fff28d':'#bd511c',2.7)
 }
 ctx.restore()
 // Dorsal and ventral fans swivel out of sight edge-on.
 const back=-cos,fan=Math.abs(cos)
 const finColor=grad(0,light-27,0,light+40,'#ffe848','#ff9f18','#e95413')
 if(fan>.15){
  const fin=[at(5,.8*back),at(6,1.21*back),at(7,1.47*back,15),at(8,1.45*back,10),
   at(8,1.26*back,-3),at(9,1.52*back,14),at(9,1.28*back,3),at(10,1.6*back,19),
   at(10,1.27*back,6),at(11,1.48*back,21),at(11,1.16*back,11),at(12,1.28*back,22),at(13,.73*back)]
  patch(fin,finColor,ink,4.2)
  ctx.save();ctx.clip()
  for(let i=6;i<=11;i++){
   const a=at(i,.8*back),b=at(i,1.39*back,27)
   ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);paint(null,'#be5119',2.2)
  }
  ctx.restore()
  for(const i of [7,11]){
   const a=at(i,.84*cos)
   group(a.x,a.y,r[i].angle,.86,()=>{
    ctx.scale(1,cos)
    path('M-10 0 Q8 38 51 34 Q47 11 27 -9Z','#ff9820',ink,4.6)
    path('M3 4 L35 24 M25 6 L43 24',null,'#c65718',2.8)
   })
  }
 }
 const outline=[...edge(-1),...edge(1).reverse()]
 const deep=grad(0,light,0,light+170,'#0363a4','#049ac6','#39ced9','#abf0cd')
 const silver=grad(0,light,0,light+155,'#e1ffef','#fffde0','#ffe9a0')
 patch(outline,deep)
 ctx.save();ctx.clip()
 // A wide pale underside, moving across the silhouette during a roll.
 const band=(a,b,color)=>{
  ctx.beginPath();curve(edge(a));curve(edge(b).reverse(),true);ctx.closePath();paint(color)
 }
 // Intersect an angular band around the fish with the visible half of
 // each cross section. Both boundaries are visible midway through a roll.
 const arc=(start,end,color,offset=0)=>{
  const pi=Math.PI
  for(const turn of [0,2*pi]){
   const a=start-roll+turn,b=end-roll+turn
   if(a>pi/2+.1||b< -pi/2-.1)continue
   const project=value=>i=>Math.sin(Math.max(-pi/2,Math.min(pi/2,value+offset*Math.sin(i))))
   band(project(a),project(b),color)
  }
 }
 arc(.11,Math.PI-.11,'#52e2da',.045)
 arc(.2,Math.PI-.2,'#9cebc7',.045)
 arc(.31,Math.PI-.31,silver,.045)
 arc(-Math.PI+.61,-.61,'#075aa1',.08)
 // Alternating mackerel bars. Their tips taper as they roll away.
 if(fan>.2){
  for(let i=7;i<16;i++){
   const a=at(i,back*1.2-sin,-9),b=at(i,back*.07-sin,4),c=at(i,back*1.22-sin,14)
   ctx.beginPath();ctx.moveTo(a.x,a.y)
   ctx.bezierCurveTo(a.x-9,a.y*.4+b.y*.6,b.x-2,b.y,b.x,b.y)
   ctx.quadraticCurveTo(c.x-5,b.y-3,c.x,c.y)
   paint('#084a84ae')
  }
  for(let i=7;i<15;i++){
   const a=at(i,-.35*cos-sin,-9)
   group(a.x,a.y,r[i].angle,Math.min(1,r[i].radius/40),()=>{
    oval(1,0,4,3.5,'#71e5e1')
    oval(8,-6,2.2,2.1,'#7cf8e0')
   })
  }
 }
 for(let i=7;i<14;i++){
  for(let j=0;j<3;j++){
   const f=cos*(.39-j*.22)-sin
   if(Math.abs(f)>.95)continue
   const a=at(i,f,(j%2)*12-7)
   group(a.x,a.y,r[i].angle,Math.min(1,r[i].radius/55)*fan,()=>{
    path('M0 -7 Q12 0 0 7',null,j?'#096da968':'#ec9b474f',2.1)
    path('M1 -6 Q9 -1 4 3',null,'#ffffff94',2)
   })
  }
 }
 // Highlight and underside rim follow the physical top and bottom.
 band(-1,-.91,'#b6fff4b5');band(.83,1.06,'#943b192c')
 if(fan>.18){
  const g=at(6,-sin)
  group(g.x,g.y,r[6].angle,1,()=>{
   ctx.scale(1,cos)
   path('M-3 -43 Q35 -2 -4 45 Q22 -4 -3 -43','#137399')
   path('M-1 -44 Q28 -5 -8 39',null,ink,3.9)
   path('M-3 -31 Q13 -11 0 14',null,'#b5fff1',2.6)
  })
 }
 ctx.restore()
 patch(outline,null,ink,5.1)
 // Pectoral fin and joint.
 const base=at(7,.15*cos-sin)
 if(fan>.28)group(base.x,base.y,r[7].angle+.13*Math.sin(t*8),1,()=>{
  ctx.scale(1,cos)
  path('M-9 3 C-1 -14 35 -16 53 -3 Q50 6 40 8 L50 14 Q39 20 28 18 L37 25 Q11 30 -8 13',
   grad(4,-10,-1,25,'#fff582','#ffc724','#ff831c'),ink,3.8)
  path('M1 3 Q16 -2 39 0 M2 9 L29 14',null,'#cc641d',2.3)
  path('M-5 1 Q8 -9 24 -7',null,'#fffcd0',2.7)
 })
 // The nearer eye follows the cleaver and squints briefly on impact.
 const face=at(5,-.18*cos-.88*sin,-12)
 if(fan>.24)group(face.x,face.y,r[5].angle,1,()=>{
  ctx.scale(1,cos)
  const blink=impact>.49||t%3.9>3.8
  oval(11,42,17,7,'#f58063')
  path('M3 45 l4 -6 M12 45 l4 -6 M21 44 l3 -5',null,'#b93632',1.8)
  oval(-3,2,33,34,'#13486855')
  if(blink){
   path('M-24 -14 L15 0 L-23 11',null,ink,7)
  }else{
   oval(-3,-3,32,32,'#fffef6',ink,4.7)
   const gaze=Math.atan2(aim.y-face.y,aim.x-face.x)-r[5].angle
   const u=-3+Math.cos(gaze)*10,v=-3+Math.sin(gaze)*9*side
   oval(u,v,19,20,'#101f32')
   oval(u+1,v+8,13,8,'#244963')
   oval(u-6,v-8,7,7,'#fff')
   oval(u+8,v+3,3.3,3.3,'#fff')
  }
  path('M-29 -35 Q-14 -53 10 -44',null,ink,5.4)
  path('M-32 -37 Q-16 -54 -8 -51',null,'#92ffff',2.3)
  path('M-8 -55 Q14 -61 28 -55 M35 -53 L42 -50',null,'#e9fff8',4)
 })
 const mouth=at(1,.58*cos-.3*sin)
 group(mouth.x,mouth.y,r[1].angle,1,()=>{
  ctx.scale(1,side*(.35+.65*fan))
  if(fish.action==='jump'||impact>.2){
   oval(4,4,13,17,'#f17946',ink,3.5)
   oval(4,4,7,11,'#5a2425')
   oval(5,10,5,3,'#ff9774')
  }else{
   path('M14 -2 Q-12 -18 -16 -5 Q-20 4 -8 5 Q-15 18 0 17 Q7 17 14 9 L21 8',
    '#ff8952',ink,3.8)
   path('M-9 5 Q1 2 11 5 M12 -4 L17 -7',null,ink,2.6)
   path('M-11 -5 L-6 -6',null,'#ffefa5',2.5)
  }
 })
 const dot=at(8,-.77)
 sparkle(dot.x,dot.y,3+3*(1+Math.sin(t*4)))
 if(impact>0)patch(outline,'rgba(255,252,191,'+(.56*impact)+')')
}

// After the winning contact the steaks travel from the actual spine to the
// serving plate. No additional timer, input or state lives in the simulation.
function serveFish(ctx,fish,elapsed){
 const {path,ink,oval,group,grad,sparkle}=fishBrush(ctx)
 const clamp=v=>Math.min(1,Math.max(0,v))
 const pop=clamp(elapsed/.19)
 group(480,249,0,.78+.22*pop,()=>{
  ctx.globalAlpha=pop
  oval(5,13,225,88,'#78381257')
  oval(0,7,224,87,'#6ba9c1',ink,4.5)
  oval(0,0,224,87,grad(0,-87,0,75,'#fffdf3','#c6e7e9','#fff'),ink,4.5)
  oval(0,0,216,79,null,'#2075a0',3)
  oval(0,0,193,63,'#bbdeda','#397999',2.3)
  oval(0,4,187,58,'#f9ffff')
  for(let j=0;j<46;j++){
   const a=j*Math.PI/23
   oval(205*Math.cos(a),71*Math.sin(a),3.6,2.2,'#3786ac',null,0,a)
  }
  for(const x of [-139,123])for(let j=0;j<4;j++)group(x,9,-1.25+j*.73,.9,()=>{
   path('M0 0 Q-37 -38 0 -83 Q29 -50 0 0','#78c538','#174c3e',3)
   path('M0 -4 V-69 M0 -39 L-12 -55 M0 -29 L12 -44',null,'#dafa7c',2.2)
  })
  for(const x of [-1,1])group(150*x,18,x*.5,1,()=>{
   path('M-29 0 A29 29 0 0 0 29 0Z','#ffbe0d','#935128',3)
   path('M-25 2 A25 23 0 0 0 25 2Z M0 1V24 M0 1L-18 17 M0 1L18 17','#ffe456','#ffface',3)
  })
 })
 for(let i=0;i<5;i++){
  const p=clamp((elapsed-i*.033)/.37)
  const a=fish.ribs[3+i*3],x=480+(i-2)*54
  const bounce=4*p*(1-p)
  const y=a.y+(251-a.y)*p-Math.min(85,a.y*.45)*bounce
  group(a.x+(x-a.x)*p,y,(i-2)*.096+.42*bounce,.67+.33*p,()=>{
   oval(1,26,38,22,'#5e2f2047')
   const cut='M-33 2 C-44 -54 35 -65 35 -1 Q36 21 11 36 L0 19 L-10 36 Q-32 24 -33 2Z'
   group(1,9,0,1,()=>path(cut,'#1379a1',ink,4))
   path(cut,grad(-22,-29,6,31,'#ffb655','#fc7940','#f06531'),ink,4)
   ctx.save();ctx.clip(new Path2D(cut))
   path('M-34 -30 Q-5 -3 -15 35 M-20 -44 Q-2 -26 -2 -10 M36 -28 Q5 -6 17 36 M22 -45 Q9 -25 7 -13',null,'#ffe7a4',4)
   oval(1,-1,8,9,'#fff7cd','#cf6028',2)
   path('M-24 -20 Q-20 -28 -14 -28',null,'white',3)
   ctx.restore()
  })
 }
 for(const [x,y,s] of [[308,192,14],[621,183,10],[675,269,15],[348,316,7],[522,307,9]]){
  sparkle(x,y,s*(1+.32*Math.sin(elapsed*11+x)),'#fffce5')
 }
}

// A Chinese cleaver anchored by the middle of its cutting edge.
function fishCleaver(ctx,x,y,tilt,size,t){
 const {path,box,oval,ink,group,grad,sparkle}=fishBrush(ctx)
 group(x,y,tilt,size,()=>{
  path('M41 -67 L84 -65 L83 -40 L40 -41Z','#8798a2',ink,4)
  path('M57 -68 L140 -70 Q154 -71 154 -56 L154 -48 Q154 -37 143 -38 L58 -40Z',
   grad(0,-69,0,-38,'#eb8650','#a63823','#5b1d1b'),ink,4)
  path('M78 -62 L139 -64',null,'#ffb477',3.5)
  path('M85 -46 Q103 -50 131 -49',null,'#622323',2)
  for(const a of [87,133]){
   oval(a,-54,5.3,5.3,'#ffc55b','#45251b',2)
   oval(a-1,-56,2.2,1.6,'#fff8b9')
  }
  box(53,-71,17,34,3,grad(0,-68,0,-39,'#fffa9a','#e9a423','#b64f0f'),ink,3.6)
  box(58,-68,4,24,2,'#fff9ae')
  const body='M-53 -77 L51 -70 L50 -3 Q21 5 -49 0 Q-59 -2 -59 -10 L-59 -70 Q-59 -77 -53 -77Z'
  path(body,grad(-25,-75,-14,-1,'#fcffff','#d1edf3','#719ab6','#d7fafb'),ink,4.5)
  ctx.save();ctx.clip(new Path2D(body))
  path('M-52 -10 L2 -77 L21 -77 L-31 -11Z M-20 -10 L31 -75 L38 -75 L-13 -10Z','#ffffffe0')
  path('M-60 -13 Q0 -7 55 -16 L55 7 H-65Z','#fbffff','#5d8099',1.7)
  path('M-56 -69 L47 -63',null,'#fff',4)
  ctx.restore()
  path(body,null,ink,4.5)
  oval(-43,-60,6,6,'#704731',ink,2.8)
  path('M-49 -59 Q-45 -69 -37 -61',null,'#527c94',2.2)
  path('M29 -24 V-43 M23 -39 H35 M23 -33 L29 -29 L35 -33 M24 -23 H35',null,'#51758b',1.7)
  sparkle(-53,-13,7+Math.sin(t*5)*4)
  sparkle(23,-67,5+Math.cos(t*5)*3.5)
 })
}
