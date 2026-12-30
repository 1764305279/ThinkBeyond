// Presentation only. Every hit, item and outcome is read from the WASM game.
const particles=[]
let camera=0, tremor=0, toastTime=0, hudKey=''
function scatter(x,y,col,n,speed=40) {
  for(let i=0;i<n;i++) {
    const a=i*2.4
    particles.push({x:x/2,y:y/2,vx:cos(a)*speed,vy:sin(a)*speed-25,life:.26+Math.random()*.21,col})
  }
}
function toast(msg,seconds=1.5) {
  $('tip').textContent=msg
  toastTime=seconds
}
function effects(before,after) {
  const h=after.hero,p=before.hero
  if (h.hp<p.hp) {
    scatter(h.x,h.y-30,'#ff5353',14,62)
    tremor=.19
    sound('hurt')
    if(p.y>515) toast('跌落  −1 ♥')
  }
  if(h.vy<-560 && p.vy>-560) {
    scatter(h.x,h.y,'#fff4bd',9)
    sound(h.vy<-815?'spring':'jump')
  }
  if(h.grounded && !p.grounded) scatter(h.x,h.y-3,'#fff0b8',6,28)
  if(h.slash>p.slash) sound('slash')
  if(h.cast>p.cast) {
    scatter(h.x,h.y-45,'#7effff',24,90)
    sound('burst')
  }
  if(h.energy===100 && p.energy<100) {
    sound('ready')
    if(!after.lit && after.level===1) toast('星能已满 · 释放星爆')
  }
  if(after.coins>before.coins) {
    scatter(h.x,h.y-40,hi,7)
    sound('coin')
    if(after.coins%10===0 && h.hp>p.hp) toast('金币回复  +1 ♥')
  }
  if(after.gems>before.gems) {
    scatter(h.x,h.y-40,'#71ffff',18,68)
    toast('星晶  '+after.gems+' / 3')
    sound('crystal')
  }
  if(after.lit && !before.lit) {
    toast('旗帜已点亮 · 星能充满')
    sound('crystal')
  }
  if(after.battle && !before.battle) {
    toast('迎战 '+land[1])
    sound('boss')
  }
  after.enemies.forEach((e,i)=>{
    if(e.hp<before.enemies[i].hp) {
      scatter(e.x,e.y-38,e.hp?cream:gold,e.hp?9:23,e.hp?49:78)
      sound('hit')
      if(!e.hp && e.kind==='boss') {
        tremor=.3
        sound('clear')
        toast('封印解除 · 走进右侧传送门',3)
      }
    }
  })
}
function updateHud() {
  const h=state.hero
  const key=[state.level,h.hp,h.energy,state.coins,state.gems,state.battle,state.clear,state.enemies.at(-1).hp].join('/')
  if (key===hudKey) return
  hudKey=key
  $('life').innerHTML='<div class="hearts">'+Array.from({length:6},(_,i)=>'<i class="'+(i<h.hp?'hp':'')+'"></i>').join('')+
    '</div><div class="charge"><i style="width:'+h.energy+'%"></i></div>'
  $('loot').innerHTML='<i class="coin"></i>'+state.coins+'<i class="gem"></i>'+state.gems+' / 3'
  $('zone').textContent='0'+state.level+'　'+land[0]
  $('boss').hidden=!state.battle
  if(state.battle) {
    $('boss').firstElementChild.textContent=land[1]
    $('boss').lastElementChild.value=state.enemies.at(-1).hp/state.enemies.at(-1).max
  }
  document.body.classList.toggle('charged',h.energy===100)
}
function drawStrike(h,x,y) {
  const big=h.combo===3
  const p=clamp(1-(h.slash-12)/(big?24:16),0,1)
  const direction=h.combo===2?-1:1
  const extent=big?60:49
  ctx.save()
  ctx.translate(round(x),round(y-17))
  ctx.scale(h.face,direction)
  for(let j=0;j<3;j++) {
    ctx.strokeStyle=['#00bbec88',big?'#ffcb35':'#91ffff','#ffffeb'][j]
    ctx.lineWidth=[13,7,3][j]
    ctx.beginPath()
    ctx.arc(0,0,extent+j*2-5,Math.max(-1.75,p*3.35-3.25),p*3.35-1.36)
    ctx.stroke()
  }
  ctx.restore()
}
function paintPlay(dt) {
  const h=state.hero,t=state.ticks/60
  const target=clamp(h.x*.5-W*.35,0,state.width/2-W)
  const desired=state.battle && h.x>state.width-W*2+95?state.width/2-W:target
  camera+= (desired-camera)*(1-Math.exp(-dt*10))
  if(Math.abs(camera-target)>W*.64) camera=target
  camera=Math.max(0,camera)
  tremor=Math.max(0,tremor-dt)
  const cam=round(camera+tremor*sin(t*118)*10)
  world(t,cam,false)
  state.platforms.forEach((p,i)=>{
    const x=p.x/2-cam
    if(x>W+8 || x+p.w/2<-8) return
    stamp(stageStrips[i],x-8,p.y/2-48)
  })
  gate(state.width/2-35-cam,210,state.clear,t)
  beacon(state.checkpoint/2-cam,210,state.lit,t)
  for (const o of state.objects) {
    const x=round(o.x/2-cam)
    if(x>-30 && x<W+30) drawObject(o,x,t)
  }
  for(const e of state.enemies) {
    const x=round(e.x/2-cam)
    if(e.hp && x>-60 && x<W+60) renderMob(e,x,round(e.y/2),t,state.level)
  }
  for(const s of state.shots) {
    const x=round(s.x/2-cam),y=round(s.y/2)
    if(s.friendly) {
      const r=s.big?58:18
      shade(x,y,r,'#25faff99')
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(Math.sign(s.vx),1)
      for(let i=0;i<3;i++) {
        ctx.strokeStyle=['#268bff','#6efcff','#fffcd8'][i]
        ctx.lineWidth=[r*.5,r*.34,r*.17][i]
        ctx.beginPath()
        ctx.arc(-r*.8,0,r+i*2,-1.22,1.22)
        ctx.stroke()
      }
      ctx.restore()
    } else {
      const r=s.big?10:7
      shade(x,y,r*2,'#ff5151cc')
      orb(x,y,r,r,'#681842')
      orb(x,y,r-2,r-2,'#ff3831')
      sparkle(x,y,r-3,'#fff492')
    }
  }
  const x=round(h.x/2-cam),y=round(h.y/2)
  if(h.grounded) orb(x,y,15,3,'#132744aa')
  if(h.energy===100 || h.cast) {
    shade(x,y-20,40,'#74f8ff8c')
    starling(x-h.face*27,y-40+sin(t*4)*3,t,.52)
  }
  if (h.immune && !h.cast && state.ticks%8<3) ctx.globalAlpha=.42
  hero(x,y,h.face,.72,t,h)
  ctx.globalAlpha=1
  if(h.slash>12) drawStrike(h,x,y)
  for(let i=particles.length-1;i>=0;i--) {
    const p=particles[i]
    p.life-=dt
    if(p.life<=0) {particles.splice(i,1);continue}
    p.x+=p.vx*dt
    p.y+=p.vy*dt
    p.vy+=140*dt
    sparkle(round(p.x-cam),round(p.y),round(p.life*4),p.col)
  }
  petals(t,cam)
  updateHud()
  toastTime=Math.max(0,toastTime-dt)
  $('tip').hidden=toastTime===0
  $('guide').hidden=t>8 || state.battle || state.level!==1
}
