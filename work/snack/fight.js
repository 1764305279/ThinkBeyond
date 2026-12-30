let particles=[],effects=[],trauma=0,red=0,hint=true
const jokes=['鸽了！','鸭不住了','锅没了！','刹不住！','朕饱了！']
function burst(x,y,n,f) {
  for(let i=0;i<n;i++){
    const a=turn*i/n, speed=75+Math.random()*195
    particles.push({x,y,vx:cos(a)*speed,vy:sin(a)*speed-50,age:0,r:2+Math.random()*5,
      f:[white,gold,f][i%3]})
  }
}
function displayEvents() {
  for(const e of state.effects){
    const {kind,x,y,value:v}=e
    if(kind==='fire'){
      hint=false
      sound('fire',v)
      if(v!==0) ammo=0
    }else{
      effects.push({...e,age:0})
      if(kind==='hit'){
        burst(x,y,6,'#ff9d44')
        sound('hit',v)
      }
      if(kind==='pop'){
        burst(x,y,13,colors[v+3]);sound('pop',state.combo)
      }
      if(kind==='leak'){red=.52;sound('leak')}
      if(kind==='pan'||kind==='blast'){
        trauma=kind==='pan'?.32:.16
        sound('boom');burst(x,y,26,'#ff4746')
      }
    }
  }
}
function animate(dt) {
  for(const p of particles){
    p.age+=dt; p.x+=p.vx*dt; p.y+=p.vy*dt;p.vy+=dt*640
  }
  particles=particles.filter(p=>p.age<.46)
  for(const f of effects)f.age+=dt
  effects=effects.filter(f=>f.age<.7)
  trauma=max(0,trauma-dt);red=max(0,red-dt)
}
function foe(e) {
  const t=e.age, x=X(e.x),y=Y(e.y), kind=e.kind
  const hit=effects.some(f=>f.kind==='hit'&&f.age<.13&&hypot(f.x-e.x,f.y-e.y)<22)
  const sprint=kind===3&&t%3.4>2.1
  const size=e.r/40*spriteSize()*(hit?1.14:1)
  const bounce=sin(t*(sprint?24:12))
  oval(x,y+size*36,33*size,9*size,'#7535274d',null)
  if(e.cold>0)oval(x,y+size*28,47*size,14*size,'#99eeffcc',white,2)
  const lift=abs(bounce)*size*7
  if(kind===4 && e.hp<=e.max/2)star(x,y,size*(66+4*bounce),'#ff384851',null,0,12,.7,t)
  actor(kind+3,x,y-lift,size,hit?.2:bounce*.065,t,hit)
  // Keep the first batch's sight gag short and clear of the wave counter.
  if(e.id===1 && t<2.15 && !hit){
    const quip=['V 我一口！','鸭力给到你','我来背锅！','饿到失智','朕要加餐！'][kind]
    const side=x<W/2?1:-1, ax=x+side*size*38, ay=y+8
    at(ax,ay,1,0,()=>{
      box(side===1?10:-119,-14,109,31,12,white,ink,2.5)
      poly([0,0,side*12,-6,side*12,6],white,ink,2)
      line(side*12,-5,side*12,5,white,3)
      label(quip,side*64,0,16,ink,ink,.5)
    })
  }
  if(e.max>1){
    const len=kind===4?104:39*size+16
    const high=y-53*size-5
    const under=high<(tall?128:61)+(kind===4?22:0)
    const top=under?y+44*size+4:high
    box(x-len/2,top,len,8,5,'#6a3446',ink,1.9)
    box(x-len/2+1,top+1,(len-2)*e.hp/e.max,6,4,e.cold?'#52edff':'#fa4755',null)
    if(kind===4)bold('饭桶陛下',x,top+(under?22:-13),16,'#ffdd68',3)
    if(sprint)bold('!',x,top-14,24,'#ff4342',4)
  }
  if(e.stun>0)for(let j=0;j<3;j++){
    const a=j*turn/3+clock*7
    star(x+26*cos(a),y-24+7*sin(a),8,gold,ink,1.5)
  }
}
function missile(p) {
  const {x,y,vx,vy,kind,charged}=p
  const a=Math.atan2(vy*sy(),vx*sx())
  at(X(x),Y(y),1,a,()=>{
    poly([-85,0,-8,-15,8,0,-9,15],charged?'#fff233bd':'#ffffffe0',null)
    line(-54,-1,0,-2,colors[kind],8)
    if(charged)dot(0,0,23,'#fff389ab',white,2)
    actor(kind,0,0,charged?.46:.39,PI/2)
  })
}
function flyText() {
  for(const e of effects){
    const {kind,value:v,age:a}=e,x=X(e.x),y=Y(e.y)
    c.save();c.globalAlpha=clamp((.67-a)*6,0,1)
    if(kind==='hit'&&a<.34)bold('−'+v,x+15,y-30-85*a,19,cream,3)
    if(kind==='bounce')shine(x,y,(1-a)*19)
    if(kind==='pop'){
      at(x,y-a*95,.67-.36*a,a*9,()=>cast[v+3](a,true))
      if(v>=2||state.combo%3===0)bold(jokes[v],x,y+21-60*a,18,'#fff361',4)
    }
    if(kind==='leak')bold('被炫了！',x,y-122*a,24,'#ff8177',4)
    if(kind==='blast'&&a<.37){
      c.globalAlpha=1-a/.37
      const size=clamp(a*9,.1,1)
      oval(x,y,v*size*sx(),v*size*sy(),'#ff6b272e','#ff5d1f',8)
      star(x,y,size*72,'#ffbb29',white,4,11,.67,a)
      bold('爆辣！',x,y,24,'#fffde1',4)
    }
    if(kind==='pan') {
      at(W/2,Y(222)-80*a,1,-.12,()=>{
        star(0,0,100,'#ffb517',white,5,13,.73)
        bold('全体起飞！',0,0,38,'#ff7650',7)
      })
    }
    c.restore()
  }
  for(const p of particles) {
    const x=X(p.x),y=Y(p.y),r=p.r*(1-p.age/.49)
    if(p.r>5)star(x,y,r*1.5,p.f,ink,.9,5,.54,p.age*8)
    else dot(x,y,r,p.f)
  }
}
function guideLine(a) {
  let x=480,y=429,dx=sin(a.angle)*18,dy=-cos(a.angle)*18,reflected=false
  for(let i=0;i<68;i++){
    x+=dx; y+=dy
    if(y<65)break
    if(abs(x-480)>352) {
      if(reflected)break
      const wall=x<480?128:832
      x=2*wall-x;dx*=-1;reflected=true
      shine(X(wall),Y(y),13)
    }
    const e=state.enemies.find(o=>hypot(x-o.x,y-o.y)<o.r+12)
    if(e){
      const r=ammo===2?(a.charged?140:105):e.r+9
      oval(X(e.x),Y(e.y),ammo===2?r*sx():r*spriteSize(),ammo===2?r*sy():r*spriteSize(),
        '#fffdca25',white,3)
      break
    }
    const k=(i-Math.floor(clock*15))%4===0
    dot(X(x),Y(y),k?5:3,a.charged?'#fff424':white,ink,1.4)
  }
}
function sling() {
  const x=center(),y=origin(),a=currentAim()
  if(a)guideLine(a)
  at(x,y,1,0,()=>{
    path('M-14 102 L-11 46 Q-58 25 -56 -4 Q-53 -26 -36 -13 Q-32 15 0 19 Q30 16 35 -13 Q54 -28 57 -5 Q59 27 12 46 L15 102Z','#99503a',ink,5)
    path('M-8 94 V39 Q-48 21 -49 0 L-42 -5 Q-16 45 42 0 Q42 14 3 38 L4 94Z','#e59039',null)
    path('M-46 1 Q-42 20 -9 32 M-5 48 V69 M11 32 Q32 24 39 12',null,'#ffd671',4)
    for(const i of [-1,1]) {
      at(46*i,0,1,.28*i,()=>{
        box(-14,-17,28,29,7,'#fe4044')
        line(-10,-10,10,-10,'#ff9980',3)
        line(-11,5,11,2,'#af2642',3)
      })
    }
    const distance=a?.pull||0
    const bx=distance?-sin(a.screen)*distance:0, by=distance?cos(a.screen)*distance:0
    for(const side of [-1,1]){
      line(side*46,-2,bx,by,ink,12)
      line(side*46,-4,bx,by,'#764052',6)
    }
    if(a?.charged){
      star(bx,by,50+4*sin(clock*12),'#ffe94fb0',white,2,12,.78,clock*2)
      bold('拉满！',0,-56,18,gold,3)
    }
    const s=ammo===0&&state.cooldown[0]>0?1-.5*state.cooldown[0]/state.delay[0]:1
    actor(ammo,bx,by,.78*s,a?a.screen*.22:0)
  })
}
function rack() {
  const left=tall?W/2-206:W/2-313, step=tall?104:98,y=H-(tall?64:54)
  for(let i=0;i<3;i++){
    const x=left+i*step,h=81,id='ammo'+i,active=ammo===i
    const cy=y-(active?6:0)
    if(active)box(x-44,cy-45,88,94,19,'#fff3a3',white,3)
    box(x-40,cy-39,80,h+1,15,'#b95934',ink,3)
    box(x-40,cy-43,80,h,15,active?'#ffdf47':cream,ink,3)
    actor(i,x,cy-10,.56)
    if(i>0&&state.cooldown[i]>0){
      box(x-39,cy-42,78,h-2,14,'#30243a99',null)
      bold(state.cooldown[i].toFixed(1),x,cy-10,23,white,3)
    }
    box(x-42,cy+14,84,25,8,active?'#ff9a2c':colors[i],ink,2.6)
    label(names[i],x,cy+26,16,ink,ink,.6)
    if(!tall){
      dot(x-32,cy-36,11,ink)
      label(''+(i+1),x-32,cy-36,13,white)
    }
    zone(id,names[i],x,cy,85,h+7,()=>selectAmmo(i))
  }
  const x=tall?W/2+158:W/2+320, full=state.energy===100
  pill(x,y,151,76,full?0:1,hover==='pan')
  at(x-43,y-11,.77,-.78,()=>{
    box(-6,-47,12,38,4,'#ff6345')
    dot(0,0,25,'#777e96',ink,4);dot(0,0,19,'#465576',ink,2)
    star(0,0,15,full?gold:white,null)
  })
  label('掀桌',x+23,y-16,23,ink,ink,1)
  box(x-61,y+4,122,16,8,'#574261',ink,2)
  if(state.energy)box(x-60,y+5,120*state.energy/100,14,7,full?'#ff5735':'#43dabb',null)
  bold(full?(tall?'点我！':'F · 点我！'):state.energy+'%',x,y+11,13,white,2)
  if(full)shine(x+63,y-25,10+4*sin(clock*6))
  zone('pan','掀桌',x,y,158,82,pan)
}
function hud() {
  const x=W/2, y=tall?98:31
  box(14,14,169,38,19,'#53314c',ink,3)
  for(let i=0;i<5;i++)heart(35+i*31,33,.94,i<state.hp)
  star(31,72,13,gold,ink,2.7)
  label(''+state.score,51,72,21,white,ink,4,'left')
  box(x-119,y-19,238,46,18,'#53314c',ink,3)
  label(stages[state.stage]+'   '+(state.wave+1)+' / 3 波',x,y-3,18,cream)
  box(x-98,y+11,196,8,4,'#301e38',null)
  const done=1-state.remaining/state.total
  if(done)box(x-98,y+11,196*done,8,4,'#a1f279',null)
  if(state.combo>=2)bold(state.combo+' 连击',tall?W-69:W-88,83,21,gold,4)
  utility(true)
  if(hint&&!currentAim()&&mode==='play'&&state.enemies.every(e=>e.y<290)){
    const y=origin()-69
    box(x-165,y-19,330,37,15,'#442739ec',cream,2)
    label('按住场地连射  ·  下拉弹弓蓄力',x,y-1,18,white)
    poly([x-9,y+18,x+9,y+18,x,y+28],cream,null)
  }
  rack()
}
function fight() {
  sceneryLayer('field'+state.stage,()=>field(state.stage))
  c.save()
  if(trauma>0)c.translate(sin(clock*169)*trauma*15,cos(clock*137)*trauma*12)
  for(const e of [...state.enemies].sort((a,b)=>a.y-b.y))foe(e)
  for(const p of state.shots)missile(p)
  sling()
  flyText()
  c.restore()
  if(red>0)box(0,0,W,H,0,null,'rgba(255,44,63,'+red+')',44)
  hud()
}
