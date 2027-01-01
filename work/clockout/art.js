// Static illustrated scenery, baked once per map. All walkable routes and
// tower markers come from the same Rust coordinates as the simulation.
function landscape(c,level,path,plots,menu){
  let seed=17531+level
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const at=(x,y,scale,angle,fn)=>{c.save();c.translate(x,y);c.scale(scale,scale);c.rotate(angle);fn();c.restore()}
  const fill=color=>{c.fillStyle=color;c.fill()}
  function oval(x,y,a,b,color,r=0){c.beginPath();c.ellipse(x,y,a,b,r,0,Math.PI*2);fill(color)}
  function grad(y,h,...colors){
    const g=c.createLinearGradient(0,y,0,y+h)
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col))
    return g
  }
  function poly(points,color){
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y)
    c.closePath();fill(color)
  }
  function line(points,color,w){
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y)
    c.strokeStyle=color;c.lineWidth=w;c.stroke()
  }
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  const themes=[
    ['#a6de51','#86d24b','#b3df5c','#307c45','#129360','#48be46','#a2df3a','#e6fc6d'],
    ['#ffe191','#ffcd78','#ffdf85','#bd703f','#118b72','#22b274','#87db53','#dbf668'],
    ['#88bdb6','#76b0a2','#94c7ac','#484580','#5e479d','#9852ac','#ff816f','#ffc648']
  ]
  const col=themes[menu?0:level]
  const tree=(x,y,s)=>at(x,y,s,0,()=>{
    oval(5,1,44,14,'#17363933')
    boxTrunk()
    function boxTrunk(){rect(-8,-53,16,50,'#804132');rect(-6,-53,5,48,'#c67b49')}
    for(const [dx,dy,r] of [[0,-49,40],[22,-48,24],[-26,-50,24],[4,-70,31]]){
      oval(dx,dy+5,r,r*.88,col[3])
      oval(dx,dy,r,r*.85,grad(dy-r,r*1.65,col[6],col[5],col[4]))
      oval(dx-5,dy-r*.38,r*.73,r*.46,col[6])
      oval(dx-r*.38,dy-r*.58,r*.28,r*.15,col[7],-.47)
    }
    if(rand()<.42)for(let i=0;i<3;i++){
      const a=rand()*49-25,b=-35-rand()*36
      oval(a,b,5,5,'#f24937');oval(a-1,b-2,2,2,'#ffcd61')
    }
  })
  function bush(x,y,s){
    at(x,y,s,0,()=>{
      oval(1,0,35,10,'#22463433')
      for(let i=-2;i<=2;i++){
        const h=14+rand()*14
        oval(i*10,-8,10,h,col[3],i*.53)
        oval(i*10,-13,10,h,grad(-34,34,col[6],col[5],col[4]),i*.53)
        oval(i*12,-18,3,8,col[7],i*.53)
      }
    })
  }
  function flower(x,y,s){
    at(x,y,s,rand(),()=>{
      const petal=['#fff9e2','#ff8181','#fff9e2','#ffdb35'][Math.floor(rand()*4)]
      for(let i=0;i<5;i++)oval(Math.cos(i*1.257)*4,Math.sin(i*1.257)*4,3.5,3.5,petal)
      oval(0,0,3,3,'#ff9e13')
    })
  }
  function rock(x,y,s){
    at(x,y,s,0,()=>{
      oval(2,0,25,8,'#4153414d')
      poly([[-22,-3],[-16,-19],[-5,-27],[10,-25],[21,-13],[22,-3],[11,3],[-9,4]],'#637674')
      poly([[-22,-5],[-16,-19],[-5,-27],[10,-25],[19,-13],[8,-6],[-3,-3]],'#9eaba0')
      poly([[-16,-19],[-5,-27],[10,-25],[13,-19],[3,-15],[-10,-14]],'#d3dfc8')
    })
  }
  function cloud(x,y,s){
    at(x,y,s,0,()=>{
      for(const [a,b,r] of [[-85,0,40],[-44,-24,52],[12,-37,66],[76,-12,46],[106,5,29],[0,5,85]]){
        oval(a,b+8,r,r*.67,'#b5ecfa')
        oval(a,b,r,r*.6,'#fffef1')
      }
    })
  }
  c.lineCap='round';c.lineJoin='round'
  if(menu){
    rect(0,0,1280,720,grad(0,640,'#1398ee','#43c9fc','#8ee9fd','#fff4b8'))
    const sun=c.createRadialGradient(690,331,20,690,331,581)
    sun.addColorStop(0,'#ffffd7');sun.addColorStop(1,'#fffed000')
    rect(0,0,1280,720,sun)
    for(let i=0;i<25;i++)at(670,328,1,i*Math.PI*2/25,()=>poly([[44,-1],[920,-68],[920,68]],'#ffffff24'))
    for(const cl of [[9,102,.88],[229,60,.32],[580,131,.55],[1177,165,1.14],[1243,316,.94],[471,362,1.68],[55,314,.91]])cloud(...cl)
    for(let i=0;i<20;i++){
      const x=i*76-70,h=85+rand()*121
      oval(x,537,84,h,'#49b7c1')
      oval(x-10,520,78,h-7,'#81d5c2')
      oval(x+15,556,71,h,'#4cbcad')
    }
    oval(488,728,1000,303,'#61c566')
    oval(884,747,775,318,'#97d741')
    oval(453,800,1038,307,grad(490,240,'#d4ed58','#94d234','#58b238'))
    for(let i=0;i<25;i++)tree(20+rand()*1260,465+rand()*60,.31+rand()*.51)
    for(let i=0;i<100;i++)oval(1280*rand(),520+200*rand(),rand()*21+3,3,'#fff78361')
    for(let i=0;i<16;i++)tree(rand()*190-85,485+rand()*220,.89+rand())
    for(let i=0;i<21;i++)bush(i*70,753-rand()*36,1+rand()*1.8)
    for(let i=0;i<30;i++)flower(rand()*1280,686+rand()*48,.54+rand())
    for(const [x,y,s,a] of [[603,214,.86,-.47],[1239,399,1.06,.49],[1000,48,.77,.33],[79,390,.64,.49],[561,571,.74,-.34]])at(x,y,s,a,()=>{
      rect(-26,-35,58,76,'#abdbed');rect(-26,-35,55,71,'#fffdf1')
      rect(-17,-24,26,8,'#ff613d')
      for(let k=0;k<4;k++)rect(-17,-7+k*9,36,3,'#94bac9')
    })
    return
  }
  rect(0,0,1280,720,grad(0,720,...col.slice(0,3)))
  for(let i=0;i<120;i++)oval(rand()*1280,rand()*720,25+rand()*72,14+rand()*29,i%3?'#fff57419':'#467f6b12')
  for(let i=0;i<690;i++){
    const x=rand()*1280,y=rand()*720
    if(i%5===0)flower(x,y,.34+rand()*.32)
    else{
      oval(x,y,2,4,'#50874746',-.62)
      oval(x+4,y,2,5,'#ffffad90',.69)
    }
  }
  // Small pools, rolling banks and wild flowers stay away from active corners.
  function pond(x,y,rx,ry){
    oval(x,y,rx+12,ry+11,'#fff0a3');oval(x,y,rx+6,ry+5,'#4ab99a')
    oval(x,y+3,rx,ry,grad(y-ry,ry*2,'#188fc1','#2ad6dd','#97f7dd'))
    for(let i=0;i<32;i++){
      const a=rand()*pi2,d=Math.sqrt(rand())*.88
      oval(x+Math.sin(a)*rx*d,y+Math.cos(a)*ry*d,rand()*12+4,1.6,'#bcfffbb8')
    }
    for(let i=0;i<7;i++){
      const a=rand()*pi2
      oval(x+Math.sin(a)*rx*.71,y+Math.cos(a)*ry*.74,14,9,'#63bf48')
      flower(x+Math.sin(a)*rx*.71,y+Math.cos(a)*ry*.74,.78)
    }
  }
  const pi2=2*Math.PI
  for(const p of [
    [[37,520,123,127],[1170,139,104,71],[709,652,107,59]],
    [[380,405,62,44],[1045,589,163,83],[80,66,186,93]],
    [[411,65,135,39],[1025,595,147,95],[1224,262,88,60]]
  ][level])pond(...p)
  for(let i=0;i<39;i++)tree(i*36-35,35+rand()*59,.7+rand()*.83)
  for(let i=0;i<27;i++)tree(i*54,751+rand()*82,.76+rand()*.73)
  for(const [x,y,k] of [
    [[37,394,1],[136,165,1],[370,113,.72],[860,576,1],[811,574,.72],[1095,358,.96],[1137,341,1.26],[1059,363,.76],[580,640,.9],[1254,565,1.3],[1227,622,.88],[288,582,.75],[737,263,.69]],
    [[37,613,1.23],[64,177,.78],[432,448,1],[710,236,.89],[388,613,.93],[1127,543,1.27],[1076,561,1],[1204,374,.84],[1235,461,1.32],[1000,141,.83],[600,312,.64]],
    [[57,338,.92],[111,313,.73],[836,583,.86],[641,115,.87],[754,454,.87],[1260,564,1],[1132,586,1.1],[1155,176,.88],[859,117,.71],[287,332,.62]]
  ][level]){
    tree(x,y,k);bush(x-26*k,y+11,k*.79);rock(x+28*k,y+11,k*.55);flower(x-34*k,y-2,k)
  }
  const points=[[-80,path[0][1]],...path]
  const stroke=(color,width,offset=0)=>line(points.map(([a,b])=>[a,b+offset]),color,width)
  stroke('#58702d35',102,5);stroke('#699443',95,3);stroke('#e8f37c',94,-2)
  stroke('#bb7d3d',86,1);stroke('#ffdd93',83,-1);stroke('#e9ad61',76,-2)
  stroke('#f6c777',69);stroke('#ffd989',55)
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[x,y]=points[i],l=Math.hypot(x-a,y-b)
    for(let j=0;j<l;j+=4+rand()*7){
      const d=(rand()-.5)*71
      const u=a+(x-a)*j/l-(y-b)*d/l,v=b+(y-b)*j/l+(x-a)*d/l
      oval(u,v,rand()*5+2,rand()*2+1,rand()>.4?'#e291464a':'#fff0b4bb')
      if(rand()<.11)rock(a+(x-a)*j/l-(y-b)*48/l,b+(y-b)*j/l+(x-a)*48/l,.2+rand()*.23)
    }
  }
  // Painted march arrows, red inbound flag and a six o'clock gate.
  for(let i=0;i<2;i++){
    const x=104+i*23,y=path[0][1]
    line([[x-8,y-12],[x+3,y],[x-8,y+12]],'#d38838',9)
    line([[x-8,y-14],[x+3,y-2],[x-8,y+10]],'#fff3bb',7)
  }
  at(57,path[0][1]-39,1,0,()=>{
    oval(-4,0,29,9,'#26385741');rect(-8,-81,9,81,'#783f31')
    poly([[0,-77],[60,-77],[48,-57],[60,-39],[0,-39]],'#ff443c')
    oval(-4,-82,8,8,'#ffd44a')
    line([[22,-68],[22,-56]],'white',6)
    oval(22,-48,3,3,'white')
  })
  const [gx,gy]=path.at(-1)
  oval(gx+42,gy+17,83,33,'#48402c49')
  for(const [x,y] of plots){
    oval(x,y+7,51,33,'#3859325c')
    oval(x,y+3,49,32,'#90502a')
    oval(x,y-2,49,32,'#eaad56')
    oval(x,y-6,46,30,'#ffedb2')
    oval(x,y-5,39,24,'#c88e4c')
    oval(x,y-2,36,22,'#dfa662')
    for(const dx of [-1,1]){rock(x+40*dx,y+19,.38);flower(x+45*dx,y+14,.76)}
  }
}
function shadows(c,s,world,aim){
  c.clearRect(0,0,1280,720)
  const shade=(x,y,a,b)=>{
    const g=c.createRadialGradient(x,y,0,x,y,a)
    g.addColorStop(0,'#27213c85');g.addColorStop(1,'#1d245000')
    c.save();c.translate(x,y);c.scale(1,b/a);c.translate(-x,-y)
    c.fillStyle=g;c.fillRect(x-a,y-a,2*a,2*a);c.restore()
  }
  if(s.menu){
    shade(795,659,217,53);shade(1082,685,169,39);shade(633,695,119,24)
    return
  }
  c.lineWidth=3;c.setLineDash([11,7])
  function range(x,y,r,color,border){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();c.strokeStyle=border;c.stroke()
  }
  if(s.aim)range(...aim,137,'#ff5c413a','#fff8d6')
  for(const [i,p] of world.plots.entries()){
    if(s.selected===i||s.buy!==null&&!s.towers[i])range(...p,s.radius||51,'#ffe74720','#ffffc6')
    const a=s.towers[i]
    if(a?.kind===3&&a.rest===0)shade(...a.rally,34,13)
  }
  c.setLineDash([])
  for(const [x,y,,kind] of s.foes)shade(x,y+6,kind===5?63:37,16)
}
function overlay(c,s,reduced){
  c.clearRect(0,0,1280,720)
  const time=reduced?0:s.tick/30
  const dot=(x,y,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
  const bar=(x,y,w,f,color)=>{
    c.fillStyle='#35273d';c.beginPath();c.roundRect(x-w/2-2,y-2,w+4,10,4);c.fill()
    c.fillStyle=color;c.fillRect(x-w/2,y,w*f,6)
  }
  if(s.menu){
    for(let i=0;i<30;i++){
      const x=(147*i+Math.cos(time+i)*22)%1280,y=(99*i+time*23)%768-22
      c.save();c.translate(x,y);c.rotate(i+time*.98)
      c.fillStyle=['#ff5032','#ffe532','#ffffff','#88ec41'][i%4]
      if(i%3)c.fillRect(-4,-7,8,14)
      else{c.beginPath();c.ellipse(0,0,12,5,0,0,Math.PI*2);c.fill()}
      c.restore()
    }
    return
  }
  if(s.freeze){c.fillStyle='#93ebff38';c.fillRect(0,0,1280,720)}
  for(const [x,y,f,k,blocked] of s.foes){
    const h=k===5?130:k===3?74:61
    bar(x,y-h,k===5?93:45,f,blocked?'#f9b643':'#62f65a')
    if(k===5){
      c.fillStyle='#49294a';c.font='900 19px Microsoft YaHei';c.textAlign='center'
      c.fillText('画饼大帝',x,y-h-7)
    }
  }
  c.lineCap='round'
  for(const {kind:k,a,b,age,life,value} of s.fx){
    const t=age/life,[x,y]=b
    c.save();c.globalAlpha=Math.min(1,(1-t)*2)
    const paint=['#ffbc23','#29ddff','#b551ff','#ff5141','#ff642a','#fff239','#80f579','#ff3456'][k]
    if(k<4){
      const u=Math.min(1,t*1.55)
      const arc=k===2?67:8
      for(let j=4;j>=0;j--){
        const v=Math.max(0,u-j*.045)
        const px=a[0]+(x-a[0])*v,py=a[1]-(k===3?32:76)+(y-a[1]+(k===3?6:50))*v-Math.sin(v*Math.PI)*arc
        dot(px,py,10-j*2,paint);dot(px-1,py-1,6-j, '#fffbd3')
      }
    }
    if(k===4||k===6||k===7||k===2){
      c.beginPath();c.arc(x,y,t*[0,0,82,0,137,0,64,83][k],0,Math.PI*2)
      c.strokeStyle=paint;c.lineWidth=10*(1-t)+1;c.stroke()
      c.fillStyle=paint+'44';c.fill()
    }
    if(k===5){
      c.textAlign='center';c.font='1000 23px Arial';c.lineWidth=5;c.strokeStyle='#723220'
      c.strokeText('+'+value,x,y-40-t*55);c.fillStyle='#fff86d';c.fillText('+'+value,x,y-40-t*55)
    }
    if(!reduced)for(let j=0;j<7;j++){
      let a=j*.898+age*.03,r=(k===4?135:40)*t
      dot(x+Math.cos(a)*r,y-24+Math.sin(a)*r,8*(1-t),j%2?paint:'#fffed1')
    }
    c.restore()
  }
}
