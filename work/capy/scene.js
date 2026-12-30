const $ = id => document.getElementById(id)
const stage = $('stage')
const cache = document.createElement('canvas')
const view = {}
let elapsed = 0, shake = 0, pathTime = 0
const effects = [], trail = []
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

function canvasArt(canvas, scale, x, y, fn) {
  const prev = c
  c = canvas.getContext('2d')
  c.resetTransform()
  c.clearRect(0,0,canvas.width,canvas.height)
  at(x,y,0,scale,fn)
  c = prev
}
function logo() {
  canvasArt($('logo'),1.94,538,163,()=>{
    // Each glyph has a separate baseline, key line and coloured extrusion.
    const chars = [
      ['豚',-166,-1,-.13,87],['门',-87,-8,-.08,81],['!',-32,-10,.14,92],
      ['起',28,-9,.02,89],['飞',106,-3,.11,88],['!',169,2,.23,92]
    ]
    c.transform(1,0,-0.09,1,0,0)
    for(const layer of [0,1,2,3,4]) chars.forEach(([glyph,x,y,a,size],i)=>{
      at(x,y,a,1,()=>{
        const gold = i>=3
        const col = gold ? '#ffb70d' : '#fffbea'
        const texture = gradient(-30,62,...(gold ? ['#fff693','#ffdb21','#ffae00'] : ['#ffffff','#fffde5','#ffdfab']))
        const layers = [[white,28,4],[ink,20,7],[ink,17,-1],[gold?'#f35420':'#ef7850',3,4],[texture,2,-1]]
        const [line,w,dy]=layers[layer]
        label(glyph,0,dy,size,layer===4?texture:col,1000,line,w)
      })
    })
    path('M-211 -19L-236 -31L-231 -11L-249 -13L-232 4L-211 5Z','#ffe229',ink,4)
    sparkle(204,-22,15,ink,0.2)
    sparkle(204,-22,10,'#fff264',0.2)
    sparkle(194,16,9,white,0.2)
    at(-32,-48,0.16,0.9,orange)
  })
  canvasArt($('target'),1.63,78,63,()=>gull(0,1,false,false))
}
function portrait(canvas,kind) {
  canvasArt(canvas,1.58,103,103,()=>{
    oval(0,-3,48,48,'#ffe06a',ink,4)
    actor(kind,3,4,0.92,1)
  })
}
function awards(n) {
  canvasArt($('award'),1.85,390,125,()=>{
    for(let i=0;i<3;i++){
      at((i-1)*107,i===1?-3:8,(i-1)*0.15,i===1?1.08:0.87,()=>{
        const d='M-5 -47Q0 -57 6 -47L18 -21L47 -16Q59 -15 49 -5L28 15L32 44Q32 54 22 49L0 37L-24 49Q-36 54 -33 41L-29 14L-49 -5Q-59 -16 -44 -17L-18 -21Z'
        path(d,i<n?'#ff941d':'#c6ac96',ink,5)
        at(0,-4,0,.91,()=>path(d,i<n?gradient(-35,74,'#fff879','#ffbf04'):'#eed7af'))
        stroke('M-36 -9L-13 -13L-4 -33',i<n?white:'#fffad67a',6)
        if(i<n)sparkle(30,-21,10,white)
      })
    }
  })
}

function resize() {
  const w=innerWidth,h=innerHeight
  const portrait=w<=h
  const scale=Math.min(w/1280,h/642)
  const left=640-w/scale/2
  const top=590-h*(portrait?0.675:Math.min(.82,.89-0.09*Math.max(0,h/w-.62)))/scale
  const dpr=Math.max(1,Math.min(devicePixelRatio || 1,2.5,2560/w,1800/h))
  Object.assign(view,{w,h,scale,left,top,right:left+w/scale,bottom:top+h/scale,portrait,dpr})
  stage.width=cache.width=Math.round(w*dpr)
  stage.height=cache.height=Math.round(h*dpr)
  c=cache.getContext('2d')
  c.scale(dpr*scale,dpr*scale)
  c.translate(-left,-top)
  coast(view,state.level)
  c=stage.getContext('2d')
}
function bubble(x,y,txt,tail,angle,scale) {
  at(x,y,angle,scale,()=>{
    const wide=txt.length*11+19
    const d='M-'+(wide-20)+' -25H'+(wide-20)+'Q'+wide+' -25 '+wide+' 0Q'+wide+' 25 '+(wide-20)+' 25H'+(tail+12)+'L'+(tail-1)+' 40L'+(tail-7)+' 25H-'+(wide-20)+'Q-'+wide+' 25 -'+wide+' 0Q-'+wide+' -25 -'+(wide-20)+' -25Z'
    at(0,4,0,1,()=>path(d,ink,ink,3))
    path(d,white,ink,3.5)
    label(txt,0,-2,22,ink,900)
  })
}
function hint(t) {
  const a=state.origin
  const bob=Math.sin(t*3.6)*4
  bubble(a.x+3,292+bob,state.shots?'换我来，拉满！':'按住我，往后拉！',-7,-0.046,1.06)
  at(a.x-65,a.y-18,0,1,()=>{
    const p='M7 -30Q-55 -26 -71 38'
    c.setLineDash([12,12])
    c.lineDashOffset=-t*30
    stroke(p,'#294866',9)
    stroke(p,white,5)
    c.setLineDash([])
    at(-71,43+bob,0.2,1,()=>path('M-17 -15L0 6L15 -14L0 18Z',white,'#294866',4))
  })
}
function drawPull() {
  if(!aiming) return
  const {dots,pull,ready}=aiming
  if(ready){
    for(const [i,p] of dots.entries()) {
      c.save()
      c.globalAlpha=Math.max(0.2,1-i/39)
      const r=(6-i*.08)*(i%3===0?1:0.76)
      oval(p.x,p.y,r,r,white,'#264259',2.4)
      c.restore()
    }
  }
  const power=Math.round(Math.hypot(pull.x,pull.y)/1.2)
  at(236+pull.x,423+pull.y-83,0,1,()=>{
    box(-58,-14,116,28,14,ink)
    if(ready)box(-54,-10,power*1.08,20,10,power>94?'#ff9726':'#76dc46')
    label(ready ? power+'%' : '向左拉',0,-1,17,white,900,ink,3)
  })
}
function burst(p,color,number,style) {
  for(let i=0;i<number;i++){
    const angle=Math.random()*TAU,r=100+Math.random()*315,life=0.42+Math.random()*0.45
    effects.push({x:p.x,y:p.y,vx:Math.cos(angle)*r,vy:Math.sin(angle)*r-170,
      size:0.5+Math.random()*0.85,rot:angle,spin:Math.random()*13-6,age:0,life,style,color})
  }
}
function pop(p,text,color) {
  effects.push({x:Math.max(105,Math.min(1160,p.x)),y:p.y-49,vx:0,vy:-95,age:0,life:0.97,style:'text',text,color})
}
function feedback(events) {
  let gulls=0, hit=false, blast=false
  for(const {kind,material,p} of events){
    if(kind==='skill') {sfx('skill');burst(p,'#fffba5',15,'spark')}
    if(kind==='blast') {
      blast=true
      effects.push({...p,style:'ring',age:0,life:0.43})
      burst(p,'#ffcf2c',20,'spark')
    }
    if(kind==='thud') hit=true
    if(kind==='break'){
      hit=true
      if(material==='gull'){
        gulls++
        burst(p,white,8,'feather')
        burst(p,null,3,'chip')
        burst(p,null,1,'shades')
        pop(p,['哎哟喂！','薯条还你！','鸥买嘎！','破防了！','我先溜了'][Math.floor(Math.random()*5)],'#fff78c')
      }else burst(p,{ice:'#9af9fc',boom:'#ff5847',wood:'#ffbb50'}[material],10,'shard')
    }
  }
  if(!reduceMotion)shake=Math.max(shake,blast?9:gulls?5:hit?2:0)
  if(blast)sfx('blast')
  else if(gulls)sfx('gull')
  else if(hit)sfx('hit')
}
function particles(dt) {
  for(let i=effects.length-1;i>=0;i--){
    const e=effects[i]
    e.age+=dt
    if(e.age>=e.life){effects.splice(i,1);continue}
    const k=e.age/e.life
    c.save()
    c.globalAlpha=Math.min(1,(1-k)*3)
    if(e.style==='ring'){
      const r=18+Math.sqrt(k)*182
      oval(e.x,e.y,r,r,'#ffdd3744','#fff9c8',19*(1-k))
      oval(e.x,e.y,r*0.75,r*0.75,null,'#ffaa30',13*(1-k))
    }else{
      e.x+=e.vx*dt
      e.y+=e.vy*dt
      if(e.style==='text')at(e.x,e.y,-0.1,Math.min(1,0.64+k*4),()=>label(e.text,0,0,28,e.color,1000,ink,7))
      else{
        e.vy+=750*dt
        e.rot+=e.spin*dt
        at(e.x,e.y,e.rot,e.size,()=>{
          if(e.style==='spark')sparkle(0,0,10,e.color)
          if(e.style==='chip')chip(0,0,0)
          if(e.style==='shades')shades()
          if(e.style==='feather')path('M0 12Q-13 -2 2 -12Q12 5 0 12',white,ink,1.5)
          if(e.style==='shard')path('M-10 -7L10 -5L5 5L-7 3Z',e.color,ink,1.8)
        })
      }
    }
    c.restore()
  }
}

function draw(dt) {
  const t=elapsed
  c.resetTransform()
  c.drawImage(cache,0,0)
  c.scale(view.dpr*view.scale,view.dpr*view.scale)
  c.translate(-view.left,-view.top)
  for(let i=0;i<38;i++){
    const a=t*2.5+i*7
    const x=(i*359)%1480-100+Math.sin(a*0.2)*9
    if(Math.sin(a)>0)sparkle(x,418+(i*47)%90,Math.sin(a)*6.8,white)
  }
  for(let i=0;i<4;i++){
    at(414+i*45+Math.sin(t*.35)*20,275-23*(i%3)+Math.sin(t+i)*4,0.12,0.66+i*.08,()=>{
      c.scale(1,Math.sin(t*3+i)*0.64+0.6)
      stroke('M-10 -3Q-5 -4 0 3 Q4 -5 10 -4','#366b82',2.6)
    })
  }
  // Tall phones leave room above the trajectory for a larger view of the cast.
  if(view.h>view.w*1.32) {
    const y=view.top+view.h*.335/view.scale
    const kind=state.bodies[state.hero]?.kind || state.queue[0] || 'capy'
    at(640,y,0,1,()=>{
      actor(kind,-407,Math.sin(t*3)*8,2.35,t,-.17)
      actor('gull',407,Math.cos(t*3)*7,2.55,t,.16,false,0)
      label(names[state.level-1],0,-36,89,'#ffdf43',1000,ink,16)
      label('打飞所有抢薯条的海鸥',0,65,46,white,900,ink,10)
      sparkle(-263,-72,19,white,.2)
      sparkle(246,25,13,white,-.2)
    })
  }
  c.translate(Math.sin(t*172)*shake,Math.cos(t*204)*shake)
  shake=Math.max(0,shake-dt*28)
  oval(238,590,66,11,'#a34c2b61')
  for(const b of state.bodies){
    if(b.kind!=='ground'&&!b.dead&&b.p.y+b.h/2>580)oval(b.p.x,591,b.w*.76,7,'#8e3b2244')
  }
  for(const b of state.bodies){
    if(!b.dead && ['wood','ice','boom','stone'].includes(b.kind))obstacle(b)
  }
  let gullNumber=state.total
  for(const b of state.bodies){
    if(b.kind!=='gull')continue
    const variant=(--gullNumber)%3
    if(!b.dead)actor('gull',b.p.x,b.p.y,1.01,t,b.angle,Math.abs(b.vel.y)>90,variant)
  }
  const ready=state.phase==='ready'
  const {x,y}=state.origin
  const px=x+(aiming?.pull.x||0),py=y+(aiming?.pull.y||0)
  const waiting=state.queue.slice(ready?1:0)
  waiting.forEach((kind,i)=>{
    const s=waiting.length>2?.65:.81
    const u=waiting.length>2?159-58*i:138-79*i
    oval(u,590,36*s,6,'#9f4a2c66')
    actor(kind,u,590-34*s+Math.sin(t*3+i)*1.8,s,t+i*1.4,Math.sin(t*3+i)*.05)
  })
  sling(false,t)
  band(false,px,py)
  if(ready)actor(state.queue[0],px,py-3,1.11,t,aiming?-0.23:Math.sin(t*2)*.025)
  if(aiming)band(true,px-8,py+7)
  else if(!ready)band(true,px,py)
  sling(true,t)
  if(!aiming && ready)band(true,px+27,py+6)
  if(ready && !aiming)hint(t)
  if(ready && !aiming && !state.shots && state.level===1){
    bubble(1013,241+Math.sin(t*3)*3,'就薯我最狂！',-47,.054,1)
  }
  drawPull()
  const hero=state.bodies[state.hero]
  pathTime+=dt
  if(hero && !hero.dead && pathTime>0.018) {
    trail.push({...hero.p,age:0})
    pathTime=0
  }
  for(const p of trail){
    p.age+=dt
    const r=Math.max(0,1-p.age/.42)
    oval(p.x,p.y,12*r,12*r,'#fffbdc9c')
  }
  while(trail[0]?.age>.42)trail.shift()
  if(hero && !hero.dead){
    actor(hero.kind,hero.p.x,hero.p.y,1.01,t,hero.angle,true)
  }
  particles(dt)
}
