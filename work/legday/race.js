const metres=s=>floor(s.distance/14)
const district=s=>floor(metres(s)/500)%districts.length
let particles=[],message='',life=0,hurt=0,turn=0,land=0
function resetArt() {
  particles=[]
  life=hurt=turn=land=0
}
function pop(text) {message=text; life=1.15}
function splash(x,y,color,n,speed=190) {
  for(let i=0;i<n;i++){
    const a=TAU*i/n+.1
    const v=speed*(.66+.32*sin(19*i))
    particles.push({x,y,vx:cos(a)*v,vy:sin(a)*v-80,color,ttl:.48+i%5*.025})
  }
}
function effects(a,s,dt) {
  life-=dt
  hurt-=dt
  turn-=dt
  land-=dt
  for(const p of particles){
    p.ttl-=dt
    p.vy+=640*dt
    p.x+=(p.vx-s.speed*.38)*dt
    p.y+=p.vy*dt
  }
  particles=particles.filter(p=>p.ttl>0)
  if(district(s)!==district(a))pop(districts[district(s)].name+'！')
  if(s.jumps>a.jumps&&s.velocity>0) {
    sound(s.jumps===2?455:264,s.jumps===2?1090:737,.14,'triangle',.16)
    if(s.jumps===2)turn=.44
    splash(0,-s.height,'white',7,117)
  }
  if(s.height===0&&a.height>0){
    land=.10
    splash(0,-4,'#fff8cd',6,146)
  }
  if(!a.sliding&&s.sliding) {
    turn=0
    sound(220,60,.12,'triangle')
  }
  if(s.eggs>a.eggs||s.shield&&!a.shield||s.magnet>a.magnet) {
    const ids=new Set(s.objects.map(o=>o.id))
    for(const o of a.objects) if(!o.half&&!ids.has(o.id)&&o.x> -170)
      splash(o.x,-o.y,'#fff540',5,114)
    sound(830+35*(s.streak%7),1680,.093,'sine',.04)
  }
  if(s.magnet>a.magnet)pop('吸蛋大法！')
  if(s.shield&&!a.shield)pop('金钟罩！')
  if(s.boost>0&&!a.boost) {
    pop('鸡血拉满！')
    sound(125,960,.39,'sawtooth',.041)
  }
  if(s.boost>0&&s.cleared>a.cleared) {
    splash(74,-64,'#ff7230',16,310)
    sound(380,75,.13,'square',.039)
  }
  if(s.health<a.health||a.shield&&!s.shield) {
    hurt=.36
    splash(5,-41,'#ff7043',14,264)
    pop(s.health<a.health?'差点烤熟！':'盾碎啦！')
    sound(154,41,.19,'square',.048)
  }
}
function runner(s,t) {
  const {hero,ground}=layout
  const y=ground-s.height
  const flying=s.boost>0
  if(!s.objects.some(o=>o.kind==='gap'&&abs(o.x)<o.half)) {
    ellipse(hero,ground+3,42-min(24,s.height*.1),6,'#551d3680')
  }
  if(s.height===0) {
    for(let i=0;i<5;i++) {
      const a=(i/5+t*2.8)%1
      ellipse(hero-12-a*78,ground-4-13*sin(a*3),13*(1-a),9*(1-a),'#fff4c9e3')
    }
  }
  if(flying) {
    at(hero,y-39)
    path('M21 -26 L-190 -35 L-100 -19 L-240 1 L-101 10 L-182 35 L18 31Z','#ff4e20',3,'#9e1d2e')
    path('M-8 -17 L-164 -9 L-105 1 L-180 12 L0 21Z','#fff456')
    for(let i=0;i<9;i++)star(-52-((t*351+i*19)%150),36*sin(i*17+t*4),7,'#ffe81b',t*6,2)
    end()
  }
  if(s.shield||s.magnet>0) {
    const shield=s.shield
    ellipse(hero,y-44,59,59,shield?'#37eaff4a':'#e37fff3d',4,shield?'#00bced':'#a42dff')
    ellipse(hero,y-44,55,55,null,2,milk)
    sparkle(hero+44,y-80,11)
  }
  const pose=flying?'boost':s.sliding?'slide':s.height>0?'jump':'run'
  const flip=turn>0&&pose==='jump'?TAU*(1-turn/.44):0
  const k=land>0?land*.99:0
  at(hero,y-45*(1-k),.247*(1+k),0,.247*(1-k))
  if(s.grace>0&&sin(t*33)>0)c.globalAlpha=.59
  rooster(s.bird,t,pose,hurt>0,flip)
  end()
  for(const p of particles){
    const x=hero+p.x,py=ground+p.y
    if(p.color==='white'||p.color==='#fff8cd')ellipse(x,py,13*p.ttl,9*p.ttl,p.color)
    else star(x,py,p.ttl*13,p.color,t*5,1.2)
  }
}
function hud(s,t) {
  const {w,h,hero,ground,tall}=layout
  const middle=w/2
  box(17,16,175,57,27,ink,2,milk)
  for(let i=0;i<(s.bird===0?3:2);i++)heart(52+i*44,42,.99,i<s.health)
  label('得分  '+s.score,28,96,21,milk,6,ink,'left')
  label(metres(s)+' m',middle,43,39,'#fff',8)
  label(districts[district(s)].name,middle,83,18,'#ffe74a',5)
  const fill=s.boost>0?s.boost/(s.bird===2?4:2.8):s.charge/s.full
  const right=w-280
  box(right,25,173,37,18,ink,2,milk)
  if(fill>0)box(right+9,32,155*fill,23,11,s.boost?'#ff5d26':'#ffcf18')
  egg(right+6,44,1.12,-.33)
  label(s.boost>0?'暴走中！':s.charge+' / '+s.full,right+93,45,20,'#fff',4)
  if(s.streak>=4) {
    at(hero,ground-108-s.height,1,-.08)
    label(s.streak+' 连吃',0,-24,20,'#ffef44',5)
    if(s.streak>=12)label('×'+min(4,1+floor(s.streak/12)),54,-26,25,'#fff',5)
    end()
  }
  const next=s.objects.find(o=>o.half>0&&!o.passed&&o.x>0)
  if(life>0) {
    at(middle,ground-219,1+.15*max(0,(life-.9)*4),-.09)
    label(message,0,0,36,'#fff438',9)
    end()
  } else if(next&&!s.boost&&next.x/s.speed<2.2) {
    const prompt={sign:'滑铲 ↓',grill:'跳！',gap:'跳过去',stack:'二段跳！'}[next.kind]
    const pos=clamp(hero+next.x,100,w-92)
    const y=ground-(next.kind==='stack'?283:next.kind==='sign'?222:193)
    at(pos,y+sin(t*7)*3)
    box(-63,-19,126,38,17,ink,2,milk)
    path('M-9 17 L0 28 L9 17Z',ink)
    label(prompt,0,0,21,'#fff543')
    end()
  }
  const base=tall?ground+78:h-60
  egg(middle-114,base,.83,-.1)
  label(s.eggs,middle-91,base,22,milk,4,ink,'left')
  label('最远 '+max(best,metres(s))+' m',middle+63,base,20,milk,4)
  if(tall&&h*.885-ground>261)label('点画面也能跳 · 空中再点翻跟头',middle,ground+126,21,'#ffdc8a',5)
}
function race(s,t) {
  const {w,h,ground}=layout
  at(0,0)
  if(hurt>.17) c.translate(sin(140*t)*4,cos(121*t)*2)
  skyline(w,h,ground,s.distance,t,district(s))
  road(s,t)
  if(s.boost>0) {
    for(let i=0;i<24;i++){
      const x=w-(i*293+t*1179)%(w+220)
      rect(x,92+((i*107)%(ground-95)),80+sin(i)*60,2.3,'#fff5babb')
    }
  }
  runner(s,t)
  end()
  if(hurt>.28)rect(0,0,w,h,'#ff5a351f')
  hud(s,t)
}
