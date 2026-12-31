function timeText(time) {
  return String(Math.floor(time/60)).padStart(2,'0')+':'+String(Math.floor(time%60)).padStart(2,'0')
}
function hud(f) {
  const current=f.buttons.filter((_,n)=>f.lit&(1<<n)).length
  const spills=f.spills[0]+f.spills[1]
  rect(14,10,245,42,14,ink,paper,2)
  rect(19,15,63,32,11,yellow)
  label('0'+level+' / 06',50,31,15,ink)
  label(stages[level-1][0],168,31,19,paper)
  rect(281,12,222,38,18,'#241733ea')
  f.stars.forEach((_,i)=>star(305+i*34,31,13,f.stars.filter(s=>s.taken).length>i))
  label('开关  '+current+' / '+f.buttons.length,448,31,15,current===f.buttons.length?'#63ffad':paper)
  rect(560,12,192,38,18,'#241733ea')
  label(timeText(f.time),607,31,18)
  line(650,22,650,40,'#9584a0',1.5)
  label('掉锅 '+spills,699,31,15,paper)
  rect(0,494,960,46,0,ink)
  const hint=f.open?f.ready.includes(true)?'另一位也进自己的门！':'门开啦！各进同色门':stages[level-1][1]
  label(hint,480,518,17,yellow)
  if(solo) {
    badge(active,30,518,.82,tones[active])
    label(names[active]+(touchDevice?' · 当前控制':'    A D W  或  ← → ↑'),50,518,15,tones[active],null,800,'left')
    label(touchDevice?'轻点下方切换角色':'Tab  /  Q    切换角色',938,518,15,paper,null,800,'right')
  } else {
    for (let i=0;i<2;i++) {
      const x=i?750:26
      badge(i,x,518,.8,tones[i])
      label(names[i],x+48,518,16,tones[i])
      const keys=i?'←→↑':'ADW'
      for(let n=0;n<3;n++){
        rect(x+92+34*n,506,27,24,5,tones[i])
        label(touchDevice?'←→↑'[n]:keys[n],x+105+34*n,518,16,ink)
      }
    }
  }
}
function panel(title,width,top,bottom){
  rect(0,0,960,540,0,'#140c28ad')
  rect(480-width/2,top+7,width,bottom-top,26,'#c2643a',ink,6)
  rect(480-width/2,top,width,bottom-top,26,'#ffe4a2',ink,5)
  rect(490-width/2,top+10,width-20,bottom-top-20,20,'#fff3cf','#edb865',2.5)
  group(480,top+24,-.025)
  const w=Math.max(262,title.length*36+55)
  rect(-w/2,-27,w,58,12,'#b72630',ink,4)
  rect(-w/2,-33,w,56,12,'#fa4934',ink,4)
  label(title,0,-4,30,paper,ink,1000,'center',4)
  sparkle(-w/2+22,-4,6,10,yellow)
  sparkle(w/2-22,-4,6,10,yellow)
  end()
}
function overlay(){
  if(scene==='help') {
    panel('怎么捞兄弟',626,57,485)
    for(let i=0;i<2;i++) {
      const x=342+i*278
      rect(x-128,134,256,98,15,i?'#9feff9':'#ffae7d',ink,2.5)
      mascot(i,x-79,184,.59,clock,'air',i?-1:1)
      label(names[i],x+30,164,22,ink)
      label(i?'← → 移动   ↑ 跳':'A D 移动   W 跳',x+31,200,16,ink)
    }
    const tips=[
      '红椒踩红汤，冻豆腐踩蓝汤，紫汤都别碰。',
      '踩亮所有同色开关，两人各进自己的门。',
      '躲开海胆，星星选捡。点角色能喊话。',
      touchDevice?'单人点切换换人，双人各用一组按键。':'单人 Tab / Q 换人，空格暂停，R 重开。'
    ]
    tips.forEach((s,i)=>{
      dot(257,265+i*35,12,ink)
      label(''+(i+1),257,265+i*35,14,yellow)
      label(s,284,265+i*35,18,ink,null,800,'left')
    })
  } else if(scene==='levels'){
    panel('今天吃哪锅',642,54,483)
  } else if(scene==='pause'){
    panel('中场捞人',432,81,464)
    label('第 '+level+' 关   ·   '+stages[level-1][0],480,156,18,ink)
  } else if(scene==='win'){
    panel(level===6?'全员逃锅！':'捞人成功！',488,64,467)
    const count=frame.stars.filter(s=>s.taken).length
    for(let i=0;i<3;i++)star(410+i*70,174+(i===1?-12:0),i===1?39:30,i<count)
    for(let i=0;i<2;i++)mascot(i,321+318*i,246,.76,clock,'win',i?-1:1)
    label(count===3?'三颗星，一口没剩！':frame.spills.some(Boolean)?'捞起来，还能抢救！':'双双出锅，毫发无损！',480,235,19,ink)
    label(timeText(frame.time)+'    ·    掉锅 '+(frame.spills[0]+frame.spills[1])+' 次',480,271,17,ink)
    if(level===6)label('六关共收集  '+scores.reduce((v,r)=>v+(r?.stars||0),0)+' / 18  颗星',480,301,15,'#ae2739')
  }
}
function burst(x,y,color,n=12){
  if(quiet)return
  for(let i=0;i<n;i++){
    const a=i*2.4, speed=54+(i%7)*23
    particles.push({x,y,color,dx:cos(a)*speed,dy:sin(a)*speed-89,age:0})
  }
}
function animateParticles(dt){
  particles=particles.filter(p=>{
    p.age+=dt;p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy+=440*dt
    if(p.age>.64)return false
    const r=4.4-p.age*6
    if(scene==='win')sparkle(p.x,p.y,r*2,r*3,p.color)
    else dot(p.x,p.y,r,p.color,ink,1)
    return true
  })
}
const tick=1/60
function step(){
  const old=frame
  frame=game.step(tick,...inputFrame())
  for(let i=0;i<2;i++) {
    const a=old.players[i], b=frame.players[i]
    if(frame.ready[i] && !old.ready[i] && !frame.won) shout(i,i?'你搁那儿泡澡呢？':'兄弟，等你下锅！')
    if(frame.spills[i]!==old.spills[i]){
      fx('spill')
      burst(a.x,a.y-14,tones[i],25)
    } else if(a.grounded && b.vy<0) {
      fx('jump',i);burst(a.x,a.y,paper,5)
    } else if(!a.grounded&&b.grounded) burst(b.x,b.y,tones[i],6)
  }
  if(frame.lit!==old.lit){
    fx('lit')
    frame.buttons.forEach((b,n)=>{
      if((frame.lit^old.lit)&(1<<n))burst(b.at.x,b.at.y,'#6cff9d')
    })
  }
  frame.stars.forEach((s,n)=>{
    if(s.taken&&!old.stars[n].taken){fx('star');burst(s.at.x,s.at.y,yellow,18)}
  })
  if(frame.won){
    fx('win')
    saveScore()
    setScene('win')
    burst(390,181,yellow,36);burst(570,181,tones[0],36)
    statusLine.textContent='第'+level+'关通过'
  }
}
function draw(dt) {
  const scale=canvas.width/960
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.lineCap=ctx.lineJoin='round'
  if(frame) {
    kitchen(frame,frame.time,solo,active)
    bubble()
    hud(frame)
  } else poster(quiet?0:clock)
  overlay()
  animateParticles(scene==='pause'?0:dt)
}
function cycle(now){
  requestAnimationFrame(cycle)
  if(scene==='pause')return
  const dt=lastTime===undefined?0:Math.max(0,Math.min(.06,(now-lastTime)*.001))
  lastTime=now;clock+=dt
  if(scene==='play'){
    accumulator+=dt
    while(accumulator>=tick-1e-9 && scene==='play'){
      accumulator-=tick
      step()
    }
  }
  draw(dt)
}
new ResizeObserver(()=>{
  const scale=Math.max(1,Math.min(2,Math.ceil(canvas.clientWidth*devicePixelRatio/960)))
  if(canvas.width!==960*scale){
    canvas.width=960*scale
    canvas.height=540*scale
  }
  draw(0)
}).observe(canvas)
setScene('home')
requestAnimationFrame(cycle)
