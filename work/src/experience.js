// Design travels with each draft and publication. Device preferences never do.
const designOptions={
 skin:{glass:'柔光',pixel:'像素',clean:'简约'},
 tone:{mint:'薄荷绿',blue:'天蓝',lilac:'丁香紫',peach:'珊瑚橙',gold:'日光黄'},
 dock:{tr:'右上',tl:'左上',br:'右下',bl:'左下'},
 align:{center:'居中',left:'靠左',right:'靠右'},
 loader:{beam:'流光',dots:'跳动方块',off:'关闭动画'},
 display:{fill:'界面内全屏',inline:'嵌入页面'}
}
const designDefaults={skin:'glass',tone:'mint',dock:'tr',align:'center',loader:'beam',display:'fill'}
function gameDesign(value){
 const design={}
 for(const [key,choices] of Object.entries(designOptions)){
  const v=value?.[key]
  design[key]=typeof v==='string'&&Object.hasOwn(choices,v)?v:designDefaults[key]
 }
 return design
}
function designForm(design){
 const selected=gameDesign(design)
 function group(name,label){
  return `<fieldset class="pickGroup"><legend>${label}</legend><div>${Object.entries(designOptions[name]).map(([k,v])=>
   `<label title="${v}"><input type="radio" name="${name}" value="${k}" ${selected[name]===k?'checked':''}>
   ${name==='tone'?`<span data-tone="${k}"><i>${icon('check',15)}</i><span>${v}</span></span>`:`<span>${v}</span>`}</label>`
  ).join('')}</div></fieldset>`
 }
 return `<form id="design">
  <div class="row designTop"><b>游戏界面</b><div class="push"></div>${btn('resetDesign',icon('reset',15)+'恢复默认')}</div>
  ${group('skin','界面风格') }${group('tone','主题色')}
  ${group('dock','设置与暂停按钮位置') }${group('align','标题、加载与开始按钮位置')}
  ${group('loader','加载动画') }${group('display','进入游戏时')}
  <p>玩家的音量和画质设置只保存在本机。</p>
  <div class="designBottom">
  <small id="designState" role="status">当前界面已应用到草稿</small>
  <div class="error" id="err" role="alert"></div>
  <div class="row">${btn('previewIntro',icon('play',15)+'预览开场','btn')}<button class="btn primary" type="submit">应用到草稿</button></div>
  </div>
 </form>`
}
const readDesign=form=>gameDesign(Object.fromEntries(new FormData(form)))
function previewDesign(form){
 const design=readDesign(form),saved=gameDesign(project().versions[0].ui)
 const dirty=Object.keys(design).some(k=>design[k]!==saved[k])
 const status=$('#designState')
 status.textContent=dirty?'预览中，应用到草稿后才会随作品发布':'当前界面已应用到草稿'
 status.classList.toggle('pending',dirty)
 game.setDesign(design)
}
function applyDesign(node,design){
 for(const key of Object.keys(designDefaults))node.dataset[key]=design[key]
}

const playerKey='thinkbeyond.player.1'
const playerDefaults={muted:false,volume:60,resolution:0,fps:60,showFps:false}
const resolutions={0:'自动适配',640:'640 × 360',960:'960 × 540',1280:'1280 × 720',1920:'1920 × 1080'}
const frameRates={0:'跟随屏幕',30:'30 FPS',60:'60 FPS',120:'120 FPS'}
function readPlayerSettings(){
 const prefs={...playerDefaults}
 try{
  const raw=JSON.parse(localStorage.getItem(playerKey))
  if(!raw)return prefs
  for(const k of ['muted','showFps'])if(typeof raw[k]==='boolean')prefs[k]=raw[k]
  if(Number.isInteger(raw.volume)&&raw.volume>=0&&raw.volume<=100)prefs.volume=raw.volume
  if(Number.isInteger(raw.resolution)&&Object.hasOwn(resolutions,raw.resolution))prefs.resolution=raw.resolution
  if(Number.isInteger(raw.fps)&&Object.hasOwn(frameRates,raw.fps))prefs.fps=raw.fps
 }catch{/* Storage may be disabled for a local file. */}
 return prefs
}
const playerSettings=readPlayerSettings()
function persistPlayerSettings(){
 try{localStorage.setItem(playerKey,JSON.stringify(playerSettings));return true}
 catch{return false}
}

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
   jump:[280,660,.13],stage:[540,1300,.25],start:[340,680,.15],pickup:[770,1400,.11],hit:[190,48,.18],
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

function showPlayerSettings(design,sound,refresh){
 const prefs=playerSettings
 const toggle=(key,text)=>`<label class="playSwitch">${text}<input type="checkbox" name="${key}" ${prefs[key]?'checked':''}></label>`
 const choice=(key,text,list)=>`<label>${text}<select name="${key}">${options(list,prefs[key])}</select></label>`
 function form(){
  return `<form id="playPrefs">
   <h3>${icon('sound',17)}游戏音效</h3>
   ${toggle('muted','静音')}
   <label class="volumeRow">音量<input type="range" min="0" max="100" name="volume" value="${prefs.volume}"><output>${prefs.volume}%</output></label>
   <h3>${icon('monitor',17)}画面</h3>
   ${choice('resolution','渲染分辨率',resolutions)}
   ${choice('fps','帧率上限',frameRates)}
   ${toggle('showFps','显示实时帧率')}
   <p class="prefsHint">仅保存在本机，实际帧率受设备和屏幕刷新率限制。</p>
   <div class="row">${btn('resetPrefs',icon('reset',15)+'恢复默认')}<div class="push"></div>${btn('cancel','完成','btn')}</div>
  </form>`
 }
 modal('游戏设置',form(),'playSettings')
 const dialog=$('#dialog')
 applyDesign(dialog,design)
 function bind(){
  const f=$('#playPrefs')
  f.oninput=e=>{
   const input=e.target
   prefs[input.name]=input.type==='checkbox'?input.checked:+input.value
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
  if(!persistPlayerSettings()){$('#playPrefs .prefsHint').textContent='本机存储不可用，设置仅在本次打开期间生效。'}
 }
 bind()
}
