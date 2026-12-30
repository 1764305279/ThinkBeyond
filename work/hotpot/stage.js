function star(x,y,r,lit=true,angle=0) {
  group(x,y,angle,r/16)
  ctx.beginPath()
  for(let j=0;j<10;j++){
    const a=j*PI/5, s=j%2?9.4:16
    ctx.lineTo(sin(a)*s,-cos(a)*s)
  }
  ctx.closePath()
  paint(lit?grad(-12,23,'#fff58c','#ffcb17','#ff9015'):'#5c5073',ink,3)
  if(lit) {
    stroke('M-7 -3L-3 -4L0 -10','#fffde2',2)
    oval(-3,0,1.2,2.4,ink);oval(3,0,1.2,2.4,ink)
  }
  end()
}
function badge(i,x,y,s,c=paper) {
  group(x,y,0,s)
  if(!i) {
    path('M0 -12 Q-1 -5 5 -3L7 -7 Q16 5 4 10 Q-9 14 -10 3 Q-10 -3 -7 -6 L-6 -2 Q-1 -5 0 -12Z',c)
    path('M0 0Q-6 8 -1 10Q6 10 0 0',darks[0])
  } else {
    for(let j=0;j<3;j++){
      ctx.rotate(PI/3)
      stroke('M0 -11V11M-3 -8L0 -5L3 -8M-3 8L0 5L3 8',c,2.4)
    }
  }
  end()
}
function tickIcon(x,y,color=paper) {
  group(x,y)
  stroke('M-6 0L-2 4L7 -5',color,3.6)
  end()
}
function exitDoor(p,i,f,t) {
  group(p.x,p.y)
  const open=f.open, ready=f.ready[i]
  if(open) glow(0,-28,75,tones[i]+'bb')
  rect(-34,-70,68,71,7,darks[i],ink,3)
  rect(-30,-67,60,66,6,tones[i],ink,2)
  rect(-24,-57,48,55,3,open?grad(-55,55,ink,darks[i]):'#422642',ink,2.5)
  if(!open) {
    for(let j=-16;j<=16;j+=8)line(j,-54,j,-5,'#65415a',2)
    rect(-8,-37,16,16,8,null,paper,3)
    rect(-11,-31,22,16,3,yellow,ink,2)
    dot(0,-24,2.8,ink);line(0,-23,0,-20,ink,2.4)
  } else if(!ready) {
    group(0,-27+sin(t*5)*3)
    stroke('M-8 -5L0 2L8 -5M-8 4L0 11L8 4',paper,3)
    end()
  }
  path('M-40 -54L-32 -69H32L40 -54Q35 -45 26 -51Q19 -45 12 -51Q5 -45 0 -51Q-6 -45 -14 -51Q-20 -45 -27 -51Q-36 -45 -40 -54Z',tones[i],ink,2.5)
  rect(-17,-80,34,26,8,ready?'#56eb7c':darks[i],ink,2.5)
  if(ready) tickIcon(0,-67,ink)
  else badge(i,0,-67,.94)
  rect(-36,-5,72,6,2,tones[i],ink,2)
  end()
}
function platform(p,t,f) {
  const w=p.w, i=p.soup==='red'?0:p.soup==='blue'?1:-1
  if(p.swing) {
    line(p.origin-64,p.y+13,p.origin+188,p.y+13,ink,7)
    line(p.origin-64,p.y+13,p.origin+188,p.y+13,'#b5adbf',3)
    dot(p.origin-64,p.y+13,6,'#f7cf88',ink,2)
    dot(p.origin+188,p.y+13,6,'#f7cf88',ink,2)
  }
  group(p.x,p.y)
  if(!p.active) {
    ctx.setLineDash([8,6])
    rect(1,1,w-2,21,5,'#31254466','#fff7d98a',2)
    ctx.setLineDash([])
    const waiting=f.buttons.filter((b,n)=>(p.needs & ~f.lit) & (1<<n))
    waiting.forEach((b,n)=>{
      const x=w/2+(n-(waiting.length-1)/2)*24
      dot(x,11,9,ink)
      badge(b.owner,x,11,.69,tones[b.owner])
    })
  } else if(i<0) {
    // Bamboo steamers bound with contrasting strips and brass rivets.
    const metal=p.bridge || p.swing
    rect(2,2,w-4,25,7,metal?'#31707d':'#b96132',ink,3)
    rect(4,10,w-8,11,3,metal?'#6bb0a3':'#ee9843')
    for(let n=11;n<w-5;n+=18) line(n,10,n,21,metal?'#417277':'#be6c36',1.5)
    for (const x of [16,w-16]) {
      rect(x-5,7,10,18,2,'#4d3853',ink,1.5)
      dot(x,15,2.4,yellow)
    }
    rect(0,0,w,9,4,metal?'#a3ffe0':'#ffe292',ink,2.8)
    line(7,2.7,w-7,2.7,'#fffced',1.5)
    if(p.swing){
      group(w/2,16)
      stroke('M-10 -4L-15 0L-10 4M10 -4L15 0L10 4',ink,2.5)
      end()
    }
  } else {
    rect(0,0,w,27,7,darks[i],ink,3)
    rect(1,1,w-2,19,6,tones[i])
    for(let k=0;k<w-8;k+=10){
      oval(k+6,5,6,3+sin(t*5+k)*1.8,tones[i])
      if(k%30) line(k+4,5,k+7,5,paper,2.2)
    }
    for(const x of [19,w-19])badge(i,x,15,.68,i?'#17407b':paper)
    for(let j=0;j<5;j++){
      const age=(t*1.25+j*.39)%1
      dot(9+(w-20)*j/4,1-age*17,3*(1-age),tones[i])
    }
    line(5,23,w-5,23,ink,2)
  }
  end()
}
function pad(b,n,f,t) {
  const lit=f.lit&(1<<n), i=b.owner
  const tray=f.trays.find(p=>p.y===b.at.y && b.at.x>=p.x && b.at.x<=p.x+p.w)
  if(!tray.active) return
  group(b.at.x,b.at.y)
  rect(-28,-4,56,8,3,'#695467',ink,2.4)
  rect(-23,lit?-7:-13,46,lit?7:13,4,lit?'#66ff9d':tones[i],ink,2.4)
  if(!lit) {
    line(-19,-10,19,-10,paper,2)
    const y=-35+sin(t*4)*2
    path('M-5 -21H5L0 -15Z',paper,ink,1.5)
    dot(0,y,13,darks[i],ink,2.5)
    dot(0,y,11,null,paper,1.3)
    badge(i,0,y,.76)
  } else {
    dot(0,13,10,'#73ff99',ink,2)
    tickIcon(0,13,ink)
  }
  end()
}
function puffer(p,t) {
  group(p.x,p.y,.18*sin(6*t))
  for(let n=0;n<10;n++){
    ctx.rotate(PI/5)
    path('M-5 -12 L0 -22 L5 -12','#ff96ef',ink,2)
  }
  dot(0,0,15,'#9d4ec8',ink,2.8)
  for (const d of [-1,1]){
    oval(d*6,-3,5,4,paper,ink,1.6)
    dot(d*4,-2,1.8,ink)
    line(d*2,-5,d*11,-9,ink,3)
  }
  stroke('M-6 7Q0 1 6 7',ink,2)
  end()
}
function kitchen(f,t,solo,active) {
  background(f.level)
  for(let i=0;i<2;i++)exitDoor(f.doors[i],i,f,t)
  for(const p of f.trays)platform(p,t,f)
  f.buttons.forEach((b,n)=>pad(b,n,f,t))
  for(const s of f.stars) if(!s.taken) {
    const x=s.at.x,y=s.at.y+sin(t*3+x)*3
    glow(x,y,29,'#fff53394')
    star(x,y,15,true,.12*sin(t*4))
    sparkle(x+13,y-10,3,5)
  }
  for(const s of f.spikes)puffer(s.at,t)
  rect(0,487,960,53,0,'#7124a5')
  for(let x=0;x<980;x+=18) {
    oval(x,488,12,5+2*sin(t*4+x),'#d960dd')
    dot(x+5,488-(t*23+x)%20,1.8,'#f9adff')
  }
  for (const i of solo?[1-active,active]:[0,1]){
    const p=f.players[i], b=f.players[1-i]
    const apart=Math.abs(p.x-b.x)<29 && Math.abs(p.y-b.y)<10
    const x=p.x+(apart?(i?12:-12):0)
    if(p.grounded) oval(x,p.y-1,18,3,'#21152f99')
    group(x,p.y)
    if(p.inv>.1) ctx.globalAlpha=.72+.2*sin(39*t)
    const pose=p.inv>.38?'ouch':f.ready[i]?'win':!p.grounded?'air':Math.abs(p.vx)>25?'run':'idle'
    mascot(i,0,-23,.408,t,pose,p.facing)
    if(p.inv>.15){
      label(['熟了！','谢邀，已熟','捞我！','离谱！'][f.spills[i]%4],Math.max(-x+44,Math.min(916-x,0)),-65,14,paper,ink)
    } else if(solo&&active===i){
      path('M-7 -64H7L0 -55Z',yellow,ink,2.5)
    } else if (!solo && f.time<4 && p.y===454 && !p.vx){
      label((i+1)+'P',0,-63,14,tones[i],ink)
    }
    end()
  }
}

const quips=[
  ['哥们，捞一下！','我先辣为敬','走位！走位！','熟人别装生'],
  ['我已冻住','别催，在化了','这锅我不背','豆腐也要面子']
]
let chatter=null
function shout(i,words) {
  if(scene!=='play')return
  chatter={i,words:words||quips[i][Math.floor(frame.time*1.5)%4],until:frame.time+1.65}
  fx('swap')
}
function bubble() {
  if(!chatter || frame.time>chatter.until || frame.won)return
  const {i,words}=chatter,p=frame.players[i]
  if (p.inv>.1) return
  const x=Math.max(67,Math.min(p.x,893)), y=Math.max(72,p.y-84)
  group(x,y)
  rect(-58,-14,116,28,12,paper,ink,2.6)
  const tip=Math.max(-40,Math.min(p.x-x,40))
  group(tip,0)
  path('M-6 13L0 20L6 13',paper,ink,2.4)
  line(-6,12,6,12,paper,3)
  end()
  label(words,0,0,14,ink)
  end()
}
