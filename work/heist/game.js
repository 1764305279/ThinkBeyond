let game=null,state=null,last=0,accumulator=0,clock=0,hover=-1,focusSpot=-1
let sparks=[],until=0,keyboard=0,point=null
const has=kind=>state.spots.some(o=>o.kind===kind)
const messages={
  bell:'叮！猫忙着查岗，快溜！',busy:'喵队长还在摸鱼，趁现在快走！',
  gap:'桥断了，先去拉红色拉杆。',plate:'你太轻啦！把猫引到条纹踏板上。',
  hide:'假装自己是一筐菜。点别处就能出来。',out:'菜站起来了！',
  duck:'嘎！隐藏的小黄鸭也要跟你回家。',key:'钥匙到手，食物罩能打开了！',
  open:'桥已经搭好了！',locked:'锁住了，先去拿金钥匙。',hungry:'空着手回去，鼠鼠不甘心！',
  food:'到手！快点箭头鼠洞，带饭回家。'
}
const intros=[
  '先点右上角红铃引开猫，再点大肉包。拿到后点鼠洞回家！',
  '奶茶上锁了！走梯子去找钥匙，下楼前记得敲铃。',
  '点红色拉杆接上断桥。小心猫的手电！',
  '桥要靠猫的体重才能放下。瞧瞧右边的条纹踏板。',
  '这关没有铃！先躲进左边竹篓，等猫往右走远。',
  '两层各有一只猫。哪层的铃响，哪层的猫就去查岗。'
]
function tip(){
  const s=state,cat=s.cats[0]
  const idx=(kind,lane)=>s.spots.findIndex(o=>o.kind===kind && (lane===undefined||o.lane===lane))
  if(s.level===5 && !s.lane && !s.open){
    const baskets=s.spots.map((o,i)=>o.kind==='basket'?i:-1).filter(i=>i>=0)
    if(s.x<380)return ['先点左边的竹篓躲好。',baskets[0]]
    if(s.x<750){
      if(cat.dir===1 && cat.x>=650 && cat.x<789)return ['现在！点右边竹篓躲好。',baskets[1]]
      return ['等猫朝右走过小黄鸭一段，再点右边竹篓。',baskets[1]]
    }
    if(s.hidden && !(cat.dir===-1 && cat.x<706))return ['躲在篓里别动，等猫向左走过你。',baskets[1]]
    return ['往右拉动红杆，再上楼取钥匙。',idx('crank')]
  }
  if(!s.open && has('plate'))return ['点楼下红铃，让猫踩上条纹踏板。',idx('bell',0)]
  if(s.level===5 && !s.open)return ['右下角还有个拉杆，拉下它就可以过桥。',idx('crank')]
  if(!s.open && has('crank'))return ['先敲铃再点拉杆，接通楼上的断桥。',idx('crank')]
  if(!s.key && has('key'))return [s.level===5?'点楼上的金钥匙，再点火锅。':'点金钥匙开食物罩。经过猫身边前先敲铃。',idx('key')]
  if(s.food)return [s.level===5?'点楼上的箭头鼠洞，带火锅回家！':'点箭头鼠洞回家。过猫时，记得再敲一次那层的铃。',idx('exit')]
  const lane=s.spots[idx('food')].lane
  if(s.cats.some(q=>q.lane===lane&&!q.busy)&&idx('bell',lane)>=0)
    return ['点红铃，猫就会忙上 10 秒。趁机点食物！',idx('bell',lane)]
  return ['点发光的'+stalls[s.level-1][1]+'，鼠鼠会自己找路。',idx('food')]
}
function note(text,seconds=4,i=-1){
  $('note').innerText=text
  $('note').hidden=false
  $('note').classList.toggle('tip',i>=0)
  until=clock+seconds
  focusSpot=i
}
function showTip(){
  const [msg,index]=tip()
  note(msg,7,index)
}
function controls(play){
  dismiss()
  $('home').hidden=play
  for(const id of ['hint','restart','pause'])$(id).hidden=!play
  hover=focusSpot=-1
  sparks=[]
  point=null
  keyboard=0
  accumulator=0
  canvas.style.cursor=play?'crosshair':'default'
}
function home(){
  game?.free()
  game=state=null
  controls(false)
  loadScores()
  const n=scores.indexOf(0)
  $('start').querySelector('span').textContent=n>0?'继续干饭':'开 饭 啦'
  $('start').onclick=()=>begin(n>0?n+1:1)
  $('note').hidden=true
  makeBackdrop(0)
  draw()
}
function begin(level){
  unlock()
  game?.free()
  game=weft.newHeist(level)
  state=game.step()
  controls(true)
  makeBackdrop(level,state.spots)
  note(intros[level-1],11,level===1?state.spots.findIndex(o=>o.kind==='bell'):-1)
  draw()
}
function act(command,ticks=0){
  if(!game||panel||state.outcome!=='running')return
  const prev=state
  state=game.step(ticks,command)
  if(state.serial!==prev.serial){
    const event=state.event
    sound(event)
    if(messages[event])note(messages[event],3)
    if(['key','food','duck','open','hide'].includes(event)){
      sparks=Array.from({length:14},(_,i)=>({
        x:state.x,y:floorY(state.lane)-54,vx:cos(i*2.4)*100,vy:-105+sin(i*2.4)*90,
        start:clock,color:i%2?gold:'#fff3af'
      }))
    }
    if(state.outcome!=='running')finish()
  }
}
function toStage(e){
  const r=canvas.getBoundingClientRect()
  const u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height
  const rotate=matchMedia('(orientation:portrait)').matches
  return {x:1280*(rotate?v:u),y:720*(rotate?1-u:v)}
}
function hit({x,y}){
  return state.spots.findIndex(o=>{
    if(['bridge','plate'].includes(o.kind))return false
    if(['key','food','duck'].includes(o.kind)&&state[o.kind])return false
    if(o.kind==='ladder')return Math.abs(x-o.x)<51 && y>=276 && y<=638
    const h={food:188,bell:191,basket:146,key:147,duck:76,exit:155,crank:167}[o.kind]
    return Math.abs(x-o.x)<(o.kind==='duck'?42:58) && y>floorY(o.lane)-h && y<floorY(o.lane)+15
  })
}
function use(index){if(index>=0)act({type:'use',index})}
canvas.onpointermove=e=>{
  if(!state||panel||e.pointerType==='touch')return
  hover=hit(toStage(e))
  canvas.style.cursor=hover>=0?'pointer':'crosshair'
}
canvas.onpointerleave=()=>{hover=-1}
canvas.onpointerdown=e=>{
  if(!state||panel||e.button!==0)return
  e.preventDefault()
  const pos=toStage(e),i=hit(pos)
  keyboard=0
  if(i>=0)use(i)
  else{
    const x=Math.round(pos.x), lane=pos.y<388?1:0
    act({type:'walk',x,lane})
    point={x,y:floorY(lane),start:clock}
  }
}
function nearest(accept){
  let best=-1,distance=Infinity
  state.spots.forEach((o,i)=>{
    const d=Math.abs(o.x-state.x)
    if(accept(o,d)&&d<distance){best=i;distance=d}
  })
  return best
}
function stopKeys(){
  if(keyboard && game && state.outcome==='running')state=game.step(0,{type:'stop'})
  keyboard=0
}
document.addEventListener('pointerdown',e=>{
  unlock()
  if(e.target.closest('button') && !e.target.closest('#sound'))sound('click')
},true)
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.metaKey||e.ctrlKey)return
  unlock()
  const key=e.key.toLowerCase()
  if(key==='f'){fullscreen();return}
  if(key==='escape'){
    if(panel)closePopup()
    else pause()
    return
  }
  if(panel)return
  if(!game){
    if(key==='enter' && document.activeElement.tagName!=='BUTTON')$('start').click()
    return
  }
  if(key==='r'){begin(state.level);return}
  if(key==='h'){showTip();return}
  if(key==='b'){
    // When two guards patrol, call the one on the destination lane.
    const lane=state.climb?1-state.lane:state.lane
    let bell=nearest(o=>o.kind==='bell'&&o.lane===lane)
    if(bell<0)bell=nearest(o=>o.kind==='bell')
    if(bell<0)showTip()
    else use(bell)
    return
  }
  if(['arrowup','arrowdown','w','s'].includes(key)){
    e.preventDefault()
    const up=key==='arrowup'||key==='w'
    if(up!==!!state.lane){
      keyboard=0
      use(nearest(o=>o.kind==='ladder'))
    }
    return
  }
  if(key==='e'||key===' '&&document.activeElement.tagName!=='BUTTON'){
    e.preventDefault()
    const i=nearest((o,d)=>d<=100 && (o.kind==='ladder'||o.lane===state.lane) &&
      !['plate','bridge'].includes(o.kind) && !(['food','key','duck'].includes(o.kind)&&state[o.kind]))
    if(i<0)showTip()
    else {keyboard=0;use(i)}
    return
  }
  const dir=['a','arrowleft'].includes(key)?-1:['d','arrowright'].includes(key)?1:0
  if(dir){
    e.preventDefault()
    keyboard=dir
    const lane=state.climb?1-state.lane:state.lane
    const gap=state.spots.find(o=>o.lane===lane&&o.kind==='bridge')
    let x=dir===1?1220:60
    if(!state.open&&gap&&(gap.x-state.x)*dir>0)x=gap.x-dir*75
    act({type:'walk',x,lane})
  }
})
document.addEventListener('keyup',e=>{
  if(!keyboard)return
  const keys=keyboard>0?['d','arrowright']:['a','arrowleft']
  if(keys.includes(e.key.toLowerCase()))stopKeys()
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&game&&!panel)pause()
})
window.addEventListener('blur',stopKeys)
function draw(){
  c.setTransform(1,0,0,1,0,0)
  c.drawImage(backdrop,0,0)
  c.scale(canvas.width/1280,canvas.height/720)
  c.lineJoin=c.lineCap='round'
  if(!state)cover(clock)
  else{
    scene(state,clock)
    if(point){
      const a=(clock-point.start)*2
      if(a>=1)point=null
      else oval(point.x,point.y,12+a*34,4+a*8,null,'rgba(132,253,231,'+(1-a)+')',3)
    }
  }
}
function frame(now){
  if(!panel){
    const dt=last?Math.min(.12,(now-last)/1000):0
    clock+=dt
    if(game){
      accumulator+=dt*60
      const ticks=Math.floor(accumulator)
      accumulator-=ticks
      if(ticks)act(null,ticks)
      if(clock>until && !panel){
        const msg=state.hidden && state.level===5?tip()[0]:state.food?'点鼠洞带饭回家　·　小黄鸭和零曝光各加一星':'点地面移动　·　点物件互动　·　卡住了点右上角灯泡'
        note(msg,.35)
      }
    }
    draw()
  }
  last=now
  requestAnimationFrame(frame)
}
home()
requestAnimationFrame(frame)
