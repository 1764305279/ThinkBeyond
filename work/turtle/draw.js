let width, height, fit, heroX, floor, portrait
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function resize() {
  const w=innerWidth,h=innerHeight
  portrait = w/h<1.04
  const density=Math.min(2,devicePixelRatio,Math.sqrt(3400000/(w*h)))
  canvas.width=Math.max(1,Math.round(w*density))
  canvas.height=Math.max(1,Math.round(h*density))
  fit=portrait?Math.min(w/655,h/1160):Math.min(w/1250,h/720)
  document.body.classList.toggle('portrait',portrait)
  document.body.style.setProperty('--fit',fit)
}
function label(msg,x,y,size,color=milk) {
  c.textAlign='center'
  c.textBaseline='middle'
  c.font='1000 '+size+'px "Microsoft YaHei", "PingFang SC", sans-serif'
  c.strokeStyle=ink
  c.lineWidth=size*0.24
  c.strokeText(msg,x,y)
  c.fillStyle=color
  c.fillText(msg,x,y)
}
function dust(size) {
  group(0,0,size,0,()=>{
    shape('M-100 -5Q-144 -25 -114 -42Q-78 -57 -70 -24Q-36 -43 -27 -14Q-10 -19 13 -2Z','#fff9dc',4,'#cb793d')
    oval(-130,-64,10,7,'#fff9dc',3,'#cb793d')
    oval(-68,-45,6,5,'#fff9dc',2,'#cb793d')
  })
}
function posterArt(s,skin) {
  const spare = Math.min(1,Math.max(0,(height-1160)/205))
  const x=width/2+(portrait?0:283), y=height/2+(portrait?73-spare*18:-15)
  floor=y+(portrait?170:208)
  beach(width,height,floor,s,true)
  group(width/2+(portrait?0:-284),height/2+(portrait?-319-80*spare:-78),1,-0.054,()=>{
    if(portrait)c.scale(0.98,0.78+0.19*spare)
    logo()
  })
  const t=s.tick/60
  const k=portrait?0.83+0.055*spare:1.04
  group(x,y,k,0,()=>{
    oval(-1,188,197+sin(t)*8,20,'#a458313b')
    oval(-10,185,140,12,'#a4583124')
    group(-110,177,1,0,()=>dust(1+0.06*sin(8*t)))
    for(let i=0;i<4;i++){
      const d=sin(t*4+i)*9
      oval(-217-9*i+d,105-55*i,42-5*i,4,i%2?milk:ink)
    }
    group(0,-7-5*sin(t*5),1,-0.035,()=>turtle(s,skin,true))
    glitter(237,-148,1.1+0.3*sin(t*4))
    glitter(-196,-125,0.71+0.26*sin(t*5))
    group(243,-6,1,0.24,()=>{
      shape('M0 0Q44 -32 42 -9Q42 2 0 0ZM3 12Q39 6 34 24Q32 33 3 12Z','#baf9ff',4)
    })
  })
}
function burst(e) {
  const x=heroX+e.x, y=floor-e.y, t=e.age/(e.label?45:23)
  c.save()
  c.globalAlpha=Math.min(1,(1-t)*3)
  for(let i=0;i<7;i++) {
    const a=i*tau/7, r=(e.kind?75:33)*t
    const xx=x+r*cos(a), yy=y+r*sin(a)-sin(t*3.14)*41
    if(e.kind) glitter(xx,yy,(1-t)*0.55,i%2?'#ffec56':milk)
    else oval(xx,yy,9*(1-t),5*(1-t),milk,1,'#e3a74e')
  }
  if(e.kind && e.kind!=='star') {
    group(x+208*t,y-170*sin(t*2.55),1-0.36*t,t*9,()=>object(e.kind,t))
  }
  if(e.label) label(e.label,Math.max(110,x+18),Math.max(98,Math.min(floor-130,y-89)-t*64),24+sin(t*5)*3,yellow)
  c.restore()
}
function dive(s,skin) {
  const t=s.splash/60, a=Math.min(1,t/0.95), x=heroX+Math.min(width*0.43,340)*a
  if(a<1) {
    c.save()
    c.beginPath()
    c.rect(0,0,width,floor+24)
    c.clip()
    group(x,floor-41-(1-a)*s.y-183*sin(a*Math.PI)+120*a*a*a,0.26,a*tau+0.6,()=>turtle(s,skin,true))
    c.restore()
  }
  if(a>0.85) {
    const v=(t-0.8)*1.4
    for(let i=0;i<21;i++){
      const k=(i-10)/10
      oval(x+k*(15+v*122),floor-(1-0.5*Math.abs(k))*(122+48*sin(i*5))*sin(v*3.14),6+5*(i%3),10+8*(i%3),i%2?'white':'#99f4ff',0,ink,k)
    }
    label('扑通！',x,floor-179,43)
  }
}
function raceArt(s,skin) {
  floor=height*(portrait?0.67:0.754)
  heroX=Math.min(208,width*(portrait?0.194:0.208))
  const shake = reduced.matches?0:s.stun*0.25
  c.save()
  c.translate(shake*sin(s.tick*3),shake*cos(s.tick*2))
  beach(width,height,floor,s,false)
  if(s.phase==='splash'||s.phase==='won') {
    dive(s,skin)
    c.restore()
    return
  }
  for(const i of s.items){
    const x=heroX+i.x, y=floor-i.y
    if(x < -85||x > width+90)continue
    if(i.kind!=='star') oval(x,floor+1,29,6,'#874a3833')
    if(i.kind==='star') {
      oval(x,y-11,23,23,'#fffba454')
      glitter(x+14,y-25,0.28)
    }
    group(x,y,1,0,()=>object(i.kind,i.angle))
  }
  if(s.roll){
    for(let i=0;i<10;i++) {
      const d=(s.tick*14+29*i)%156
      oval(heroX-d,floor-s.y-6-i*7,30+i%3*19,3,i%2?'#fff':'#ffba26')
    }
    if(s.turbo) {
      for(let i=0;i<17;i++){
        const x=width-(s.tick*18+149*i)%width
        oval(x,70+i*39,25+i%3*16,1.6,'#ffffff8c')
      }
    }
  }
  oval(heroX-4,floor+1,Math.max(19,49-s.y*0.1),7,'#7e491f53')
  if(!s.jumps)group(heroX-35,floor,0.32+0.06*s.swing,0,()=>dust(1))
  if(s.shield && !s.stun && !reduced.matches && s.tick%8<4)c.globalAlpha=0.45
  group(heroX,floor-42-s.y,0.234,0,()=>turtle(s,skin))
  c.globalAlpha=1
  for(const e of s.effects)burst(e)
  if(s.banner) {
    c.globalAlpha=Math.min(1,s.banner/20)
    label(sectors[s.section]+'  ·  存档成功',width/2,height*0.38,29)
  } else if(s.tick<128) {
    c.globalAlpha=Math.min(1,(128-s.tick)/35)
    label(portrait?'连点两下，二段跳！':'连按两次空格，二段跳！',width/2,height*0.36,portrait?28:22)
  }
  c.restore()
}
function draw(s,skin) {
  const poster=s.phase==='menu'
  const zoom = poster ? fit : portrait ? innerWidth/672 : Math.min(innerHeight/515,innerWidth/902)
  width=innerWidth/zoom
  height=innerHeight/zoom
  c.setTransform(canvas.width/width,0,0,canvas.height/height,0,0)
  c.lineJoin='round'
  c.lineCap='round'
  if(poster)posterArt(s,skin)
  else raceArt(s,skin)
}
