const saveKey='thinkbeyond.dorm.v1'
let audioOn=true, records=[0,0,0], audio
try{
  const saved=JSON.parse(localStorage.getItem(saveKey))
  if(saved) {
    audioOn=saved.sound!==false
    records=records.map((_,i)=>clamp(Number(saved.stars?.[i])||0,0,3))
  }
}catch{}
function save(){
  try{localStorage.setItem(saveKey,JSON.stringify({stars:records,sound:audioOn}))}catch{}
}
function unlockAudio(){
  try{
    if(!audioOn)return
    if(!audio)audio=new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }catch{}
}
function toggleSound(){audioOn=!audioOn;save();unlockAudio();sound('buy')}
const sounds={
  click:[490,305,.045,'sine',.045],buy:[420,1140,.14,'triangle',.12],
  punch:[138,34,.18,'sawtooth',.055],shoot:[370,99,.077,'triangle',.055],
  parry:[620,1700,.2,'square',.045],repair:[216,651,.25,'triangle',.11],
  lost:[340,41,.74,'triangle',.18],won:[380,1570,.5,'sine',.12],error:[158,94,.13,'square',.035]
}
function sound(key){
  if(!audioOn||!audio||audio.state!=='running')return
  const [a,b,len,type,vol]=sounds[key],at=audio.currentTime
  const oscillator=audio.createOscillator(),envelope=audio.createGain()
  oscillator.type=type;oscillator.frequency.setValueAtTime(a,at)
  oscillator.frequency.exponentialRampToValueAtTime(b,at+len)
  envelope.gain.setValueAtTime(vol,at);envelope.gain.exponentialRampToValueAtTime(.0001,at+len)
  oscillator.connect(envelope);envelope.connect(audio.destination)
  oscillator.start(at);oscillator.stop(at+len)
}

let screenName='home',helpFrom='home',game,s,started=false,locked=false
let selected=-1,speed=1,accum=0,prev=0,notice,effects=[],lastHit,parried,lastShot
function go(next){
  if(next==='help')helpFrom=screenName
  screenName=next; notice=null; prev=performance.now()
}
function release(){game?.free();game=null}
function home(){release();go('home')}
function begin(night){
  release()
  game=weft.newDorm(night,Math.random()*4294967296)
  s=game.step(0)
  speed=1;selected=-1;started=false;accum=0
  effects=[];parried=lastHit=-100;lastShot=Array(6).fill(-100)
  go('play')
}
function pause(){if(screenName==='play'&&!s.offer.length)go('pause')}
function resume(){go('play')}
function tell(text){
  notice={text,until:performance.now()+1350}
  live.textContent=text
}
function pop(who,text,color=cream,dx=0){
  effects.push({who,text,color,start:s.tick,duration:17,dx})
}
function score(){return 1+Number(s.defeated===5)+Number(s.hp*2>=s.max_hp)}
function buildItem(item){
  const slot=selected>=0?selected:s.slots.indexOf(null)
  if(slot<0){tell('已放满，点设备可升级或拆除');return}
  action('build',{slot,item})
}
function action(kind,args={}){
  if(screenName!=='play')return
  try{s=game.act({kind,...args})}
  catch(e){tell(e.message);sound('error');return}
  notice=null;started=true
  if(kind==='bed')pop('bed','+'+s.income+'/秒',yellow)
  if(kind==='door')pop('door','加固！',mint)
  if(kind==='block')pop('door','秒睡！',mint)
  if(kind==='repair')pop('door','补好啦！',mint)
  if(kind==='build'||kind==='sell')selected=-1
  if(kind==='take'){tell('获得「'+gifts[args.gift][0]+'」');prev=performance.now()}
  sound(kind==='repair'?'repair':'buy')
}
function update(ticks){
  const before=s
  s=game.step(ticks)
  effects=effects.filter(f=>s.tick-f.start<=f.duration)
  if(s.shots.length){
    for(const shot of s.shots){
      lastShot[shot.slot]=s.tick
      effects.push({...shot,start:s.tick,duration:5})
    }
    const damage=s.shots.reduce((n,shot)=>n+shot.damage,0)
    pop('boss','−'+damage,yellow,s.tick%69-35)
    sound('shoot')
  }
  if(s.hit||s.reflect){
    lastHit=s.tick
    if(s.reflect){parried=s.tick;pop('boss','反弹 −'+s.reflect,mint);sound('parry')}
    else {pop('door','−'+s.hit,'#ff99ad');sound('punch')}
  }
  if(before.defeated<s.defeated){tell('击退！ +'+(30+10*s.wave)+' 金币  +5 电力');sound('buy')}
  if(s.outcome!=='running'){
    const win=s.outcome==='won'
    if(win){records[s.stage]=Math.max(records[s.stage],score());save()}
    release();sound(win?'won':'lost');go('end')
  }
}
function render(){
  const t=performance.now()/1000
  seen.clear();locked=false
  if(screenName==='home')cover(t)
  else if(screenName==='select')selectMenu(t)
  else if(screenName==='help')helpMenu()
  else{
    const L=layout()
    locked=screenName!=='play'||s.offer.length>0
    battle(L,started?(s.tick+accum/50)/20:t)
    hud(L)
    if(locked){locked=false;dialog()}
  }
  finishButtons()
}
function frame(now){
  const dt=clamp(now-prev,0,125)
  prev=now
  if(screenName==='play'&&started&&!s.offer.length){
    accum+=dt*speed
    const ticks=Math.floor(accum/50)
    if(ticks){accum-=ticks*50;update(ticks)}
  }
  render()
  requestAnimationFrame(frame)
}
addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||event.repeat)return
  const k=event.key.toLowerCase()
  if(k==='enter'&&document.activeElement?.tagName==='BUTTON')return
  let id
  if(k==='escape')id=buttons.has('close')?'close':buttons.has('back')?'back':buttons.has('resume')?'resume':buttons.has('select')?'select':'pause'
  else if(k===' '||k==='enter')id=({home:'start',select:'night0',help:'back',pause:'resume',end:'retry',play:'pause'})[screenName]
  else if('1234'.includes(k))id=(screenName==='select'?'night':s?.offer.length?'take':'item')+(Number(k)-1)
  else id=({b:'bed',d:'door',q:'repair',e:'block',u:'upgrade',m:'sound',f:'speed'})[k]
  if(id){event.preventDefault();buttons.get(id)?.click()}
})
addEventListener('resize',()=>{resize();render()})
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();render()}})
addEventListener('pagehide',e=>{if(!e.persisted)release()})
resize()
frame(performance.now())
