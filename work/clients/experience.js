// Design travels with each draft and publication. Device preferences never do.
const designOptions={
 pad:{arcade:'街机',glass:'晶透',pixel:'像素'},
 skin:{glass:'柔光',pixel:'像素',clean:'简约'},
 tone:{mint:'薄荷绿',blue:'天蓝',lilac:'丁香紫',peach:'珊瑚橙',gold:'日光黄'},
 dock:{tr:'右上',tl:'左上',br:'右下',bl:'左下'},
 align:{center:'居中',left:'靠左',right:'靠右'},
 loader:{beam:'流光',dots:'跳动方块',off:'关闭动画'},
 display:{fill:'界面内全屏',inline:'嵌入页面'}
}
const designDefaults={pad:'arcade',skin:'glass',tone:'mint',dock:'tr',align:'center',loader:'beam',display:'fill'}
function gameDesign(value){
 const design={}
 for(const [key,choices] of Object.entries(designOptions)){
  const v=value?.[key]
  design[key]=typeof v==='string'&&Object.hasOwn(choices,v)?v:designDefaults[key]
 }
 return design
}
function applyDesign(node,design){
 for(const key of Object.keys(designDefaults))node.dataset[key]=design[key]
}

const padPositions={left:'左侧方向键',right:'右侧方向键',off:'仅拖动'}
const padStyles={auto:'跟随作品',...designOptions.pad}
const playerKey='thinkbeyond.player.1'
const playerDefaults={padStyle:'auto',padSide:'left',muted:false,volume:60,resolution:0,fps:60,showFps:false}
const resolutions={0:'自动适配',640:'640 × 360',960:'960 × 540',1280:'1280 × 720',1920:'1920 × 1080'}
const frameRates={0:'跟随屏幕',30:'30 FPS',60:'60 FPS',120:'120 FPS'}
function readPlayerSettings(){
 const prefs={...playerDefaults}
 try{
  const raw=JSON.parse(localStorage.getItem(playerKey))
  if(!raw)return prefs
  if(typeof raw.padStyle==='string'&&Object.hasOwn(padStyles,raw.padStyle))prefs.padStyle=raw.padStyle
  if(typeof raw.padSide==='string'&&Object.hasOwn(padPositions,raw.padSide))prefs.padSide=raw.padSide
  for(const k of ['muted','showFps'])if(typeof raw[k]==='boolean')prefs[k]=raw[k]
  if(Number.isInteger(raw.volume)&&raw.volume>=0&&raw.volume<=100)prefs.volume=raw.volume
  if(Number.isInteger(raw.resolution)&&Object.hasOwn(resolutions,raw.resolution))prefs.resolution=raw.resolution
  if(Number.isInteger(raw.fps)&&Object.hasOwn(frameRates,raw.fps))prefs.fps=raw.fps
 }catch{/* Storage may be disabled for a local file. */}
 return prefs
}
const playerSettings=readPlayerSettings()

// Short synthesized game effects. Unlock on a user gesture even if loading is asynchronous.
function gameSound(){
 let audio,master
 function unlock(){
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!Audio||playerSettings.muted||!playerSettings.volume)return
  try{
   if(!audio){
    audio=new Audio()
    master=audio.createGain()
    master.connect(audio.destination)
   }
   if(audio.state==='suspended')audio.resume().catch(()=>{})
   volume()
  }catch{/* Continue silently if the device cannot open an audio output. */}
 }
 function volume(){
  if(master)master.gain.setTargetAtTime(playerSettings.muted?0:playerSettings.volume/100,audio.currentTime,.008)
 }
 function play(kind){
  if(!master||audio.state!=='running'||playerSettings.muted||!playerSettings.volume)return
  const [from,to,duration]={
   start:[340,680,.15],pickup:[770,1400,.11],hit:[190,48,.18],
   won:[480,1650,.34],lost:[320,62,.36]
  }[kind]
  const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain()
  osc.type=kind==='hit'?'triangle':'sine'
  osc.frequency.setValueAtTime(from,t)
  osc.frequency.exponentialRampToValueAtTime(to,t+duration)
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(.16,t+.009)
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
  osc.connect(gain).connect(master)
  osc.start(t);osc.stop(t+duration)
 }
 return {unlock,volume,play,close(){audio?.close().catch(()=>{});audio=master=null}}
}

function showPlayerSettings(design,sound,refresh,hasPad,portrait=false){
 let padTab=false
 const prefs=playerSettings
 const toggle=(key,text)=>`<label class="playSwitch">${text}<input type="checkbox" name="${key}" ${prefs[key]?'checked':''}></label>`
 const choice=(key,text,list)=>`<label>${text}<select name="${key}">${options(list,prefs[key])}</select></label>`
 function form(){
  return `<form id="playPrefs">
   ${hasPad?`<div class="prefsTabs">
    <button type="button" aria-pressed="${!padTab}">${icon('sound',16)}音画</button>
    <button type="button" aria-pressed="${padTab}">${icon('game',18)}虚拟按键</button></div>`:''}
   ${padTab?`<div class="padOptions">
    ${choice('padSide','按键布局',padPositions)}
    ${choice('padStyle','按钮样式',padStyles)}
    <p>按住方向键移动，滑向斜角可斜走。按住 A 加速，B 微调。</p></div>
    ${padPreview(prefs.padStyle==='auto'?design.pad:prefs.padStyle,prefs.padSide,design.tone)}`:`
   <h3>${icon('sound',17)}游戏音效</h3>
   ${toggle('muted','静音')}
   <label class="volumeRow">音量<input type="range" min="0" max="100" name="volume" value="${prefs.volume}"><output>${prefs.volume}%</output></label>
   <h3>${icon('monitor',17)}画面</h3>
   ${choice('resolution','渲染分辨率',$('.phoneFeed')?{0:'自动适配',640:'长边 640',960:'长边 960',1280:'长边 1280',1920:'长边 1920'}:
    portrait?{0:'自动适配',640:'360 × 640',960:'540 × 960',1280:'720 × 1280',1920:'1080 × 1920'}:resolutions)}
   ${choice('fps','帧率上限',frameRates)}
   ${toggle('showFps','显示实时帧率')}`}
   <p class="prefsHint">${padTab?'按键偏好仅保存在本机。':'仅保存在本机，实际帧率受设备和屏幕刷新率限制。'}</p>
   <div class="row">${btn('resetPrefs',icon('reset',15)+'恢复默认')}<div class="push"></div>${btn('cancel','完成','btn')}</div>
  </form>`
 }
 modal('游戏设置',form(),'playSettings')
 const dialog=$('#dialog')
 applyDesign(dialog,design)
 function bind(){
  const f=$('#playPrefs')
  f.classList.toggle('showPad',padTab)
  f.querySelectorAll('.prefsTabs button').forEach((tab,index)=>{
   tab.onclick=()=>{
    padTab=index===1
    f.outerHTML=form()
    bind()
    $('#playPrefs .prefsTabs [aria-pressed=true]').focus({preventScroll:true})
   }
  })
  f.oninput=e=>{
   const input=e.target
   if(input.name==='padStyle'||input.name==='padSide'){
    prefs[input.name]=input.value
    const sample=f.querySelector('.padSample')
    sample.dataset.pad=prefs.padStyle==='auto'?design.pad:prefs.padStyle
    sample.dataset.side=prefs.padSide
   }else prefs[input.name]=input.type==='checkbox'?input.checked:+input.value
   if(input.name==='volume'){
    f.querySelector('output').textContent=prefs.volume+'%'
    prefs.muted=f.elements.muted.checked=false
   }
   if(['muted','volume'].includes(input.name))sound.unlock()
   saveSettings()
  }
  f.onchange=e=>{
   if(['volume','muted'].includes(e.target.name))sound.play('pickup')
  }
  f.querySelector('[data-a=resetPrefs]').onclick=()=>{
   Object.assign(prefs,playerDefaults)
   f.outerHTML=form()
   bind()
   sound.unlock()
   saveSettings()
  }
 }
 function saveSettings(){
  sound.volume()
  refresh()
  try{localStorage.setItem(playerKey,JSON.stringify(prefs))}
  catch{$('#playPrefs .prefsHint').textContent='本机存储不可用，设置仅在本次打开期间生效。'}
 }
 bind()
}
