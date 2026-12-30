const canvas=document.getElementById('screen'),ctx=canvas.getContext('2d')
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const clouds=document.createElement('canvas')
clouds.width=530;clouds.height=260
bank(clouds.getContext('2d'),247,106,1)
const confetti=[]
let shake=0,flash=0,notice='',noticeTime=0

function disk(x,y,r,fill,border='',width=2) {
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
  ctx.fillStyle=fill;ctx.fill()
  if(border){ctx.lineWidth=width;ctx.strokeStyle=border;ctx.stroke()}
}
function rect(x,y,w,h,r,color,stroke='',width=2) {
  ctx.beginPath();ctx.roundRect(x,y,w,h,r)
  ctx.fillStyle=color;ctx.fill()
  if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
}
function text(str,x,y,size,color='#fff',outline=ink,width=4,align='center') {
  ctx.textAlign=align;ctx.textBaseline='middle'
  ctx.font='1000 '+size+'px "Microsoft YaHei",system-ui,sans-serif'
  if(outline){ctx.lineWidth=width;ctx.strokeStyle=outline;ctx.strokeText(str,x,y)}
  ctx.fillStyle=color;ctx.fillText(str,x,y)
}
const heart=new Path2D('M0 10 C-22 -4 -7 -16 0 -7 C7 -16 22 -4 0 10Z')
function drawHeart(x,y,alive=true){
  ctx.save()
  ctx.translate(x,y)
  ctx.fillStyle=alive?'#ff425a':'#49739c'
  ctx.strokeStyle=ink;ctx.lineWidth=2.6;ctx.fill(heart);ctx.stroke(heart)
  if(alive)disk(-5,-4,2,'#fff')
  ctx.restore()
}
function background(s){
  const g=ctx.createLinearGradient(0,0,0,800)
  const colors=[['#1c83ee','#69d7fb','#5fcadf'],['#6c61db','#ff9084','#ffcd83'],['#20265d','#53419a','#3c84ba']][s.stage-1]
  g.addColorStop(0,colors[0]);g.addColorStop(.55,colors[1]);g.addColorStop(1,colors[2])
  ctx.fillStyle=g;ctx.fillRect(-10,-10,500,820)
  const t=s.tick
  ctx.globalAlpha=.32
  for(let i=0;i<3;i++){
    const y=((t*.56+i*373)%1119)-150
    island(ctx,i===1?49:439,y,.69)
  }
  for(let i=0;i<12;i++){
    const k=i<6?.6:1
    const y=(t*k*1.75+i*313)%1100-200
    const x=i%2===0?480:0
    ctx.globalAlpha=(s.stage===3?.1:.26)*k
    ctx.drawImage(clouds,x-210*k+Math.sin(i*21)*70,y-75,402*k,191*k)
  }
  ctx.fillStyle='white'
  for(let i=0;i<36;i++){
    const x=(i*157)%480, y=(i*261+t*(3+i%4))%875-60
    ctx.fillRect(x,y,1.8,8+i%5*7)
  }
  ctx.globalAlpha=1
}
function drawEnemy(e){
  const boss=e.kind>=4
  const w=boss?192:e.kind===3?59:66
  ctx.save()
  ctx.translate(e.x,e.y)
  ctx.rotate(.075*Math.sin(e.age/10))
  if(boss){
    const danger=e.hp*2<e.max
    for(const d of [-1,1]){
      disk(68*d,48,13+e.age%8,danger?'#fa4863':'#ffb133')
      disk(68*d,47,10,'#fff6aa')
    }
  }
  if(e.flash>0)ctx.globalAlpha=.68
  ctx.drawImage(food[e.kind],-w/2,-w/2,w,w)
  if(e.kind===1){
    ctx.fillStyle=ink
    ctx.fillRect(-31*Math.cos(e.age*.62),-27,62*Math.cos(e.age*.62),4)
  }
  if(!boss&&e.hp<e.max){
    rect(-17,-33,34,5,3,ink)
    rect(-16,-32,32*e.hp/e.max,3,1,'#ffed67')
  }
  ctx.restore()
}
function drawPrize(g){
  const y=g.y+3*Math.sin(g.age/7)
  const color=['#ffaf1c','#ff7389','#00ebe0'][g.kind]
  disk(g.x,y,20,'#ffffff66')
  disk(g.x,y,16,color,ink,2.6)
  disk(g.x,y,13,'#ffffff33','#fff',2)
  if(g.kind===1)drawHeart(g.x,y)
  else if(g.kind===0)text('P',g.x,y+1,19,'white',ink,3)
  else{
    ctx.save();ctx.translate(g.x,y);ctx.fillStyle='white';ctx.lineWidth=2;ctx.strokeStyle=ink
    const path=new Path2D('M0-9 9-5Q8 6 0 10Q-8 6-9-5Z')
    ctx.fill(path);ctx.stroke(path);ctx.restore()
  }
}
function drawPlane(p,t) {
  ctx.save()
  ctx.translate(p.x,p.y)
  if(p.shield||p.safe){
    disk(0,0,40+Math.sin(t/5)*2,'#e3ffff33',p.shield?'#3fffee':'#fff7ae',3)
  }
  ctx.rotate(p.tilt*.28)
  if(p.safe>0&&Math.floor(t/4)%2===0)ctx.globalAlpha=.64
  for(const d of [-1,1]){
    const x=d*25-3
    rect(x,9,6,24+t%10,3,'#1bdcff')
    rect(x+1,10,4,21+t%4,2,'#f8ffcf')
  }
  ctx.drawImage(pilots[p.hull],-45,-37,90,74)
  ctx.restore()
  disk(p.x,p.y,5,'white',ink,2)
}
function drawBullet(b){
  disk(b.x,b.y,9,'#ffefee')
  disk(b.x,b.y,7.6,b.kind?'#ac1caf':'#d81539','#571140',1.5)
  disk(b.x,b.y,4.8,b.kind?'#ff86ed':'#ff543b')
  disk(b.x-1,b.y-1,2.9,'#fff7b1')
}
function drawShot(b){
  ctx.save()
  ctx.translate(b.x,b.y);ctx.rotate(Math.atan2(b.vx,-b.vy))
  if(b.kind===0){
    rect(-4,-10,8,22,4,'#fff799','#ce680e')
    rect(-2,-8,4,12,2,'white')
  }else if(b.kind===1){
    rect(-5,-20,10,38,5,'#24f7fc','#114496')
    rect(-2,-18,4,31,2,'white')
  }else{
    rect(-3,0,6,15,3,'#abff32')
    rect(-4,-9,8,16,4,'#fc6445','#6b1f3d')
    disk(-1,-5,2,'white')
  }
  ctx.restore()
}
function report(event){
  const {x,y,kind,value}=event
  const messages={power:'火力升级！',heart:'回血 +1',shield:'蛋壳护盾！',extra:'+350  能量补给'}
  if(messages[kind]){
    notice=messages[kind];noticeTime=60;sound('get')
  }
  if(kind==='pop'||kind==='spark'||kind==='ouch'||kind==='boom'){
    const big=value>=5000||kind==='boom'
    const n=big?55:kind==='spark'?3:15
    for(let i=0;i<n;i++){
      const angle=i*2.4, speed=1+(i%8)*(big?1.5:.57)
      confetti.push({x,y,vx:speed*Math.sin(angle),vy:speed*Math.cos(angle),age:0,
        size:kind==='spark'?3:big?13:7,life:kind==='spark'?9:21+i%13,
        color:['#fff','#ffae19','#ffec31','#ff7341'][i%4]})
    }
    if(kind!=='spark'){
      shake=reduced?0:big?10:kind==='ouch'?7:1.8
      sound(big?'boom':kind)
    }
    if(kind==='pop')confetti.push({x,y,vx:0,vy:-1.3,age:0,life:41,label:'+'+value})
    if(kind==='ouch')flash=13
  }
}
function particles(dt){
  for(let i=confetti.length-1;i>=0;i--){
    const b=confetti[i]
    b.x+=b.vx*dt;b.y+=b.vy*dt;b.age+=dt
    if(b.age>=b.life){confetti.splice(i,1);continue}
    ctx.globalAlpha=Math.min(1,(b.life-b.age)/9)
    if(b.label)text(b.label,Math.min(438,Math.max(42,b.x)),b.y,19,'#fff554')
    else{
      const r=b.size*(1-b.age/b.life)
      disk(b.x,b.y,r,b.color)
    }
  }
  ctx.globalAlpha=1
  if(flash>0){
    ctx.strokeStyle='rgba(255,50,45,'+flash/17+')'
    ctx.lineWidth=21;ctx.strokeRect(0,0,480,800)
  }
  flash=Math.max(0,flash-dt)
  shake=Math.max(0,shake-.65*dt)
  noticeTime=Math.max(0,noticeTime-dt)
}
function waveBanner(s) {
  const warning=s.phase==='warning'
  const clear=s.phase==='clear'
  if(!warning&&!clear && (s.phase!=='wave'||s.elapsed>99))return
  const size=warning?34:32
  ctx.save()
  ctx.translate(240,321);ctx.rotate(-.06)
  const color=warning?'#ff4148':'#ffdb38'
  rect(-192,-45,384,90,18,ink)
  rect(-192,-44,384,6,3,color);rect(-192,39,384,6,3,color)
  const title=clear?['汉堡被打包了！','快乐水没气了！','今晚吃鸡！'][s.stage-1]:warning?'首领出没！':levels[s.stage-1]
  text(title,0,-12,size,color,'')
  const caption=clear?'关卡通过   +'+s.stage*5000:warning?bosses[s.stage-1]+'  来砸场子了':'第 '+s.stage+' 关  /  共 3 关'
  text(caption,0,19,16,'white','')
  ctx.restore()
}
function hud(s) {
  const p=s.plane
  const shadow=ctx.createLinearGradient(0,0,0,124)
  shadow.addColorStop(0,'#12285e9c');shadow.addColorStop(1,'#12285e00')
  ctx.fillStyle=shadow;ctx.fillRect(0,0,480,124)
  text(String(s.score).padStart(6,'0'),17,33,30,'white',ink,5,'left')
  for(let i=0;i<5;i++)drawHeart(29+i*25,67,i<p.hp)
  text('第 '+s.stage+' 关 · '+levels[s.stage-1],282,32,19)
  rect(175,52,212,9,4,ink)
  const boss=s.enemies.find(e=>e.kind>=4)
  const ratio=boss?boss.hp/boss.max:s.phase==='wave'?s.elapsed/1800:1
  rect(177,54,208*ratio,5,2,boss?'#f94450':'#ffdd3e')
  if(boss)text(bosses[s.stage-1]+(ratio<=.5?' · 暴走':'')+'  '+Math.ceil(ratio*100)+'%',280,79,16,'#fffcb8')
  if(s.chain>1)text(s.chain+' 连击',17,100,21,'#ffef69',ink,4,'left')
  rect(13,751,125,34,17,'#173463d9')
  text('火力',45,768,17,'white','')
  for(let i=0;i<3;i++)rect(71+i*18,760,13,16,3,i<p.power?'#ffda36':'#7891aa')
  if(noticeTime>0)text(notice,240,713,22,'#fff566')
  if(s.stage===1&&s.tick<238){
    text('拖动或按方向键移动，自动开火',240,596,18,'white',ink,4)
  }
  if(p.blast>0)text('全屏炸鸡！',240,235,34,'#ffe532',ink,7)
  waveBanner(s)
  const ready=p.charge===100&&(s.phase==='wave'||s.phase==='boss')
  $('burst').classList.toggle('ready',ready)
  $('burst').disabled=!ready
  $('burst').style.setProperty('--amount',p.charge+'%')
  $('percent').textContent=ready?'清屏':p.charge+'%'
  $('mission').textContent='0'+s.stage+'   '+levels[s.stage-1]
  $('progress').firstElementChild.style.width=ratio*100+'%'
  $('guard').textContent=(boss?'首领  ':'守关  ')+bosses[s.stage-1]
}
function paint(s,dt){
  ctx.setTransform(2,0,0,2,0,0)
  ctx.lineJoin='round'
  ctx.save()
  if(shake>0)ctx.translate(Math.sin(s.tick*8)*shake,Math.cos(s.tick*5)*shake)
  background(s)
  if(s.plane.blast>0) {
    const p=s.plane
    for(let i=0;i<4;i++) {
      const r=((82-p.blast)*13+i*270)%1080
      disk(p.x,p.y,r,'#ffe53315','#fff68aac',12)
      disk(p.x,p.y,r+12,'transparent','#fff',4)
    }
  }
  s.shots.forEach(drawShot)
  s.enemies.forEach(drawEnemy)
  s.prizes.forEach(drawPrize)
  particles(dt)
  drawPlane(s.plane,s.tick)
  s.bullets.forEach(drawBullet)
  ctx.restore()
  hud(s)
}
