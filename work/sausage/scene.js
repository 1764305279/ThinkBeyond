// Terrain is painted once per map and resolution. Coordinates for visible
// objects are transformed separately so even in portrait faces stay upright.
function project([x,y]) {
  return portrait?[340+(350-y)*.85,738+(x-640)*.85]:[x,y]
}
function sea() {
  c.fillStyle=grad(0,H,'#43d7d8','#21c4cf','#25b3cc')
  c.fillRect(0,0,W,H)
  for(let i=0;i<140;i++){
    const x=i*691%W, y=i*131%H
    if(i%9===0) star(x,y,4+Math.sin(clock*3+i)*3,'#ffffffa6',null,0,0,4)
    else box(x+Math.sin(i+clock)*4,y,i*13%52+9,i%5+2,3,'#c6ffff47')
  }
}
function terrain() {
  const scale=Math.min(2,Math.max(1,canvas.width/W))
  const layer=document.createElement('canvas')
  layer.width=1280*scale; layer.height=720*scale
  const main=c
  c=layer.getContext('2d')
  c.scale(scale,scale); c.lineCap='round'; c.lineJoin='round'
  renderLand(state)
  c=main
  return layer
}
function nest(i,n) {
  const [x,y]=project(n.pos), t=n.tower, active=site===i, over=hover==='slot'+i
  const place=pick!==null && !t
  const s=portrait?.91:1
  if(active || (place&&over)){
    const radius=(t?t.range:state.ranges[pick??0])*(portrait?.85:1)
    c.setLineDash([9,6])
    oval(x,y,radius,radius,'#50dcff48','#fffef6',3)
    c.setLineDash([])
  }
  at(x,y,s,()=>{
    const selected=active||place||over
    if(selected) oval(0,3,48+Math.sin(clock*6)*3,39,'#fff9a372','#ffffe5',3)
    oval(0,10,43,31,'#526d303f')
    if(!t) {
      oval(0,5,35,28,'#bf9347','#91662e',3.5)
      oval(0,0,35,28,grad(-30,30,'#fff4b6','#efc86d'),'#94632c',3.5)
      oval(0,0,28,21,selected?'#74ce57':'#dca659','#fff7bd',3.5)
      at(0,selected?Math.sin(clock*5)*2:0,1,()=>{
        path('M0 -12L0 12M-12 0L12 0',null,selected?'#439137':'#aa6f38',11)
        path('M0 -12L0 12M-12 0L12 0',null,'#fffef0',8)
      })
    } else {
      oval(0,17,45,24,colors[t.kind][2],ink,3.7)
      oval(0,10,45,24,colors[t.kind][1],ink,3.7)
      oval(0,11,38,18,null,milk,3)
      const shot=Math.max(0,(recoil[i]||0)-clock)*6
      at(0,-15-shot*4+Math.sin(clock*3+i)*1.8,1,()=>towers[t.kind](clock,shot,(clock+i*.53)%4.3<.12),shot*.12)
      for(let k=0;k<t.level;k++) {
        star(18*(k-(t.level-1)/2),31,11,'#ffde25',ink,2.7)
      }
    }
  })
  hit('slot'+i,t?names[t.kind]+' '+t.level+' 星':'空位 '+(i+1),x,y,t?104:92,t?108:84)
}
function speech(x,y,text,scale=1) {
  at(x,y+3*Math.sin(clock*3.4),scale,()=>{
    box(-55,-22,110,45,19,'#54211d3b')
    box(-55,-26,110,45,19,'#fffcef',ink,3.2)
    path('M-10 17L4 30L8 17','#fffcef',ink,3)
    label(text,1,-3,21,ink,ink,.85)
  },-.065)
}
function endPoints() {
  const [x,y]=project(state.path[0])
  at(x,y,portrait?.72:.93,()=>{
    oval(-6,17,61,34,'#61461650')
    path('M-61 18Q-66 -19 -45 -39Q-41 -67 -5 -65Q26 -69 38 -40Q64 -34 57 16Q34 28 -61 18Z','#9f6852',ink,4)
    for(let i=0;i<5;i++) {
      const a=(i-2)*.68
      at(-3+Math.sin(a)*47,-Math.cos(a)*48,1,()=>{
        box(-18,-16,36,37,11,grad(-14,18,'#ffcd8c','#d58558'),'#78402b',3)
        line(-7,-9,4,-9,'#ffe1a6',3)
      },a)
    }
    path('M-40 13Q-40 -40 -3 -40Q43 -39 40 13Q2 24 -40 13Z',grad(-35,15,'#311c23','#673335'),ink,3)
    for(const k of [-1,1]) oval(k*14,-17,4,5,'#ffe66b')
    at(0,-55,1,()=>{
      box(-33,-11,66,24,5,'#b5492a',ink,3)
      label('出怪口',0,1,16,'#fff6cd')
    },-.08)
  })
  const [u,v]=project(state.path.at(-1))
  at(u,v,portrait?.82:1,()=>{
    oval(0,22,61,28,'#633c2336')
    oval(0,13,53,24,'#d48732',ink,4)
    oval(0,7,54,24,'#ffce49',ink,3.4)
    oval(0,4,45,18,'#ed5443','#fff681',4)
    const hit=clock<wince
    at(0,-29+2*Math.sin(clock*3),1.14,()=>sausage(clock,hit,clock%3.5<.12),hit?.13*Math.sin(clock*45):-.07)
    if(!portrait && state.map===0) {
      if(state.phase==='ready'&&site===null&&pick===null&&!toast) speech(-7,-142,['护驾！','朕好烫','谢绝试吃','不加孜然','朕能苟住','别开火锅'][state.wave-1])
      else if(hit) speech(-7,-142,'咬疼了！')
      else if(state.enemies.some(e=>e.kind===3)) speech(-7,-142,'朕先溜？')
    }
  })
  if(state.phase==='ready') {
    const next=state.queue.at(-1)
    const [a,b]=project(state.path[1])
    const angle=Math.atan2(b-y,a-x)
    for(const i of [0,1]){
      const d=18+61*i
      const px=x+Math.cos(angle)*d, py=y+Math.sin(angle)*d
      oval(px,py+13,25,10,'#8e4b2f50')
      at(px,py-8+3*Math.sin(i+clock*4),.78,()=>diner(i?next:state.queue.at(-2),clock*.4))
    }
  }
}
function enemies() {
  state.enemies.forEach(e=>{
    const [x,y]=project(e.pos)
    const boss=e.kind===3, size=boss?1.32:.82
    oval(x,y+15,size*32,size*12,'#8e4b2f50')
    if(e.slow>0) oval(x,y+12,32,17,'#4fd8f982','#d5fffe',3)
    if(boss) {
      const tx=Math.max(98,Math.min(W-98,x)), ty=Math.max(portrait?225:109,y-119)
      box(tx-74,ty-16,148,30,14,'#7d2a26',ink,2)
      label('熊猫炫饭王',tx,ty,20,'#ffea7e')
    }
    if(e.id===state.focus) {
      oval(x,y,41,41,null,'#f33133',3)
      star(x,y-52,11,'#ff5237',ink,2)
    }
    const t=clock*(e.slow>0?.5:1)+e.id
    at(x,y-11+Math.sin(t*15)*3,size,()=>diner(e.kind,t,(t%4)<.12),Math.sin(t*8)*.08)
    const w=boss?96:48, h=boss?10:7, top=y-(boss?95:e.kind===0?47:55)
    box(x-w/2,top,w,h,4,'#663130',ink,2.6)
    box(x-w/2,top,w*e.hp/e.max,h,4,e.slow>0?'#63f5ff':boss?'#ff6e70':'#82fa53')
    hit('enemy'+e.id,'集火'+mobs[e.kind],x,y-9,size*80,size*84)
  })
}
function effects() {
  for(const f of fx) {
    const age=clock-f.start, a=age/f.ttl
    if(a>=1) continue
    c.save()
    c.globalAlpha=1-a*a
    const [x,y]=project(f.pos)
    if(f.text) {
      label(f.text,x,y-30-a*54,22,f.color,ink,5)
    } else if(f.hits){
      let px=x,py=y
      for(const end of f.hits) {
        const [ex,ey]=project(end)
        if(f.kind===3) {
          for(let i=0;i<6;i++){
            const dx=(ex-px)/6, dy=(ey-py)/6,j=7*Math.cos(age*80)
            const x1=px+i*dx,y1=py+i*dy+(i?i%2?j:-j:0)
            const x2=x1+dx,y2=py+(i+1)*dy+(i===5?0:i%2?-j:j)
            line(x1,y1,x2,y2,'#1aa0ba',8)
            line(x1,y1,x2,y2,'#e0ffff',4)
          }
        } else {
          const k=Math.min(1,a*1.75)
          const u=px+(ex-px)*k,v=py+(ey-py)*k-(f.kind===2?Math.sin(k*Math.PI)*68:0)
          line(u,v,u-(ex-px)*.12,v-(ey-py)*.12,'#fff8ba',8)
          if(f.kind===0) oval(u,v,8,10,'#fffce0',ink,2.3,clock*15)
          if(f.kind===1) at(u,v,1,()=>box(-8,-8,16,16,4,'#7cf5ff','#fff',2),clock*12)
          if(f.kind===2) star(u,v,16,'#fbdf34',ink,2,clock*8,9)
        }
        if(a>.45||f.kind===3) {
          star(ex,ey,19*a+8,'#fff7c6','#f79434',2,a*2,7)
          if(f.kind===2) oval(ex,ey,109*a,109*a,'#ffa42755','#fff181',6)
        }
        px=ex;py=ey
      }
    } else {
      for(let i=0;i<9;i++){
        const b=i*2.4,d=(32+i*4)*a
        star(x+Math.cos(b)*d,y+Math.sin(b)*d+28*a*a,4+(i%4),i%2?'#ffdc41':'white',null,0,i+a*4,4)
      }
    }
    c.restore()
  }
  fx=fx.filter(f=>clock<f.start+f.ttl)
}
function drawBattle() {
  sea()
  at(W/2,portrait?738:360,portrait?.85:1,()=>c.drawImage(land,-640,portrait?-350:-360,1280,720),portrait?Math.PI/2:0)
  endPoints()
  state.nests.forEach((n,i)=>nest(i,n))
  enemies()
  effects()
  topBar()
  storeBar()
}
