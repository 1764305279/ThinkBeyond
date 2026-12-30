const glyphs={
  play:'M6 3L21 12 6 21Z',
  grid:'M3 3H10V10H3Z M14 3H21V10H14Z M3 14H10V21H3Z M14 14H21V21H14Z',
  paw:'M12 10Q8 10 5 17Q3 23 12 20Q21 23 19 17Q16 10 12 10 M4 8a1.4 2 0 1 1 0 .1 M9 4a1.4 2 0 1 1 0 .1 M15 4a1.4 2 0 1 1 0 .1 M20 8a1.4 2 0 1 1 0 .1',
  book:'M12 6Q6 2 2 5V20Q7 17 12 20Q17 17 22 20V5Q18 2 12 6V20',
  full:'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15',
  sound:'M3 9H7L12 5V19L7 15H3Z M16 9Q19 12 16 15 M19 6Q25 12 19 18',
  mute:'M3 9H7L12 5V19L7 15H3Z M16 9L22 15M22 9L16 15',
  pause:'M6 5H9V19H6Z M15 5H18V19H15Z',
  close:'M6 6L18 18M6 18L18 6',
  retry:'M4 10A8 8 0 1 1 5 17M3 4V11H10',
  bulb:'M8 16Q8 14 6 12A7 7 0 1 1 18 12Q16 14 16 16Z M10 20H14 M12 10V16',
  eye:'M2 12Q12 -2 22 12Q12 26 2 12 M9 12a3 3 0 1 0 0-.01',
  hand:'M7 13V4A2 2 0 0 1 11 4V10L18 11Q21 11 20 16L18 21H9L3 14Q2 11 4 11Z',
  bell:'M4 17Q6 15 6 9A6 6 0 0 1 18 9Q18 15 20 17Z M10 20Q12 23 14 20 M12 1V3'
}
function icon(key){
  const fill=['play','pause','paw','grid'].includes(key)?'currentColor':'none'
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4" fill="'+fill+'" d="'+glyphs[key]+'"/></svg>'
}
document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon)})
const recordKey='thinkbeyond.snackHeist.v1'
let scores=Array(6).fill(0), muted=false, audio
function loadScores(){
  try{
    const saved=JSON.parse(localStorage.getItem(recordKey))
    if(Array.isArray(saved))scores=scores.map((v,i)=>Math.max(v,[1,2,3].includes(saved[i])?saved[i]:0))
  }catch{ /* file URLs can disable local storage */ }
}
function record(){
  loadScores()
  scores[state.level-1]=Math.max(scores[state.level-1],state.stars)
  try{localStorage.setItem(recordKey,JSON.stringify(scores))}catch{}
}
function unlock(){
  if(!window.AudioContext||muted)return
  try{
    audio ||= new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }catch{}
}
// Short synthesized Foley: a bell, squeaks, wood clicks and a descending yowl.
function sound(kind){
  if(!audio||muted)return
  const [from,to,duration,type='sine',volume=.09]={
    bell:[1450,1380,.68,'triangle'],caught:[470,70,.59,'sawtooth',.04],
    food:[340,1030,.23],duck:[914,530,.22,'square',.036],
    hide:[210,81,.16],open:[91,363,.36,'triangle'],won:[430,1790,.44,'triangle'],
    click:[410,241,.075],key:[1650,2210,.21],locked:[160,85,.18,'square',.026]
  }[kind] || [290,180,.1]
  const osc=audio.createOscillator(),amp=audio.createGain(),now=audio.currentTime
  osc.type=type
  osc.frequency.setValueAtTime(from,now)
  osc.frequency.exponentialRampToValueAtTime(to,now+duration)
  amp.gain.setValueAtTime(.0001,now)
  amp.gain.exponentialRampToValueAtTime(volume,now+.012)
  amp.gain.exponentialRampToValueAtTime(.0001,now+duration)
  osc.connect(amp).connect(audio.destination)
  osc.start();osc.stop(now+duration+.01)
}
function miniature(w,h,draw) {
  const main=c, pic=document.createElement('canvas')
  pic.width=w*2;pic.height=h*2
  c=pic.getContext('2d')
  c.scale(2,2);c.lineJoin=c.lineCap='round'
  draw()
  c=main
  return pic.toDataURL()
}
const portraits=stalls.map((_,i)=>miniature(96,96,()=>dish(i+1,48,51,1.03)))
const starRow=n=>'<span class="stars">'+'★'.repeat(n)+'<em>'+'★'.repeat(3-n)+'</em></span>'
const total=()=>scores.reduce((a,b)=>a+b,0)
let panel=''
function dismiss(){
  panel=''
  $('shade').hidden=true
  $('home').inert=false
  document.querySelector('nav').inert=false
  last=0
}
function popup(kind,title,body,actions=[],wide=false){
  panel=kind
  stopKeys()
  $('home').inert=true
  document.querySelector('nav').inert=true
  $('paper').classList.toggle('wide',wide)
  $('heading').textContent=title
  $('details').innerHTML=body
  $('actions').replaceChildren()
  for(const [text,callback,primary] of actions){
    const b=document.createElement('button')
    b.textContent=text
    b.className=primary?'primary':''
    b.onclick=callback
    $('actions').append(b)
  }
  $('close').hidden=kind==='result'
  $('shade').hidden=false
  const focus=$('actions').querySelector('.primary') || $('details').querySelector('button') || $('close')
  focus.focus({preventScroll:true})
}
function help(){
  popup('help','鼠大馋的干饭手册',
    '<div class="tip"><i>'+icon('hand')+'</i>点地面走路，点食物、梯子或鼠洞就会自动过去。</div>'+
    '<div class="tip"><i>'+icon('bell')+'</i>隔空敲红铃，猫会分心 10 秒。点竹篓能躲起来。</div>'+
    '<div class="tip"><i>'+icon('eye')+'</i>躲开手电！警戒条满了就会被逮住。</div>'+
    '<p><b>拿到食物回家、找到小黄鸭、没被照到</b><br>每项一星，三颗全拿才是干饭王。</p>'+
    '<p>键盘可用 ← → 移动，↑ ↓ 爬梯，E 互动，B 敲铃。<br>H 提示，R 重来，Esc 暂停。</p>',
    [['知道啦',closePopup,true]],true)
}
function select(){
  loadScores()
  const tiles=stalls.map(([name,food],i)=>
    '<button data-level="'+(i+1)+'"><img alt="'+food+'" src="'+portraits[i]+'">0'+(i+1)+' · '+name+starRow(scores[i])+'</button>').join('')
  popup('levels','今晚吃哪家？','<div id="chapters">'+tiles+'</div><div id="summary">夜市战绩　★ '+total()+' / 18　 · 　每关藏着一只小黄鸭</div>',[],true)
  for(const tile of $('chapters').children)tile.onclick=()=>begin(+tile.dataset.level)
}
function pause(){
  if(!state||state.outcome!=='running')return
  popup('pause','猫不动，我不动',
    '<p>第 '+state.level+' 关　'+stalls[state.level-1][0]+'</p><p>'+tip()[0]+'</p>',
    [['主页',home],['选关',select],['继续干饭',dismiss,true]])
}
function closePopup(){
  if(panel==='result')return
  if(panel==='levels'&&state){
    if(state.outcome==='running')pause()
    else finish()
  }else dismiss()
}
function finish(){
  const s=state, won=s.outcome==='won', lastLevel=s.level===6
  const portrait=miniature(205,146,()=>mouse(104,138,1.21,1,1,won?'sneak':'caught',won?s.level:0))
  const lines=['别问，问就是包子先动的手。','全糖加冰，热量归零。','这只腿自愿跟我回家。','这口蛋糕，算我工伤。','烫的是嘴，暖的是胃。','芝士给我，知识留给猫。']
  if(won)record()
  const title=won?(total()===18?'十八星干饭王！':lastLevel?'夜市吃通关！':'得手啦！'):'被喵有编逮了！'
  const stats='<div id="score">'+starRow(s.stars)+'</div><div id="stats">✓ 带饭回家　'+(s.duck?'✓':'○')+' 小黄鸭　'+(s.clean?'✓':'○')+' 零曝光</div>'
  const body='<img id="portrait" alt="" src="'+portrait+'">'+(won?stats:'')+
    '<p>'+(won?lines[s.level-1]:s.level===5?'躲进左篓，等猫向右走远再跟上。<br>钻进右篓，等猫往左走过你再出来。':'我只是路过，顺便闻闻。<br>试试隔空敲铃，再绕过喵有编。')+'</p>'
  const actions=[['选关',select],['再来一次',()=>begin(s.level),!won]]
  if(won)actions.push(lastLevel?['回主页',home,true]:['下一关',()=>begin(s.level+1),true])
  popup('result',title,body,actions)
}
function fullscreen(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  else document.documentElement.requestFullscreen?.().catch(()=>{})
}
$('expand').hidden=!document.fullscreenEnabled
$('expand').onclick=fullscreen
$('levels').onclick=select
$('help').onclick=help
$('pause').onclick=pause
$('close').onclick=closePopup
$('sound').onclick=()=>{
  muted=!muted
  $('sound').innerHTML='<i>'+icon(muted?'mute':'sound')+'</i>'
  $('sound').setAttribute('aria-pressed',String(muted))
  if(!muted){unlock();sound('click')}
}
$('restart').onclick=()=>begin(state.level)
$('hint').onclick=()=>showTip()
