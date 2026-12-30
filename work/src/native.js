// The WebView renders a launch card only. All live input, frames and results stay in Rust.
let game=null
function exportGame(r){return projectFiles.share(r)}
function board(c,studio=false){
 return `<div class="gameSlot"><div class="board" id="board" data-state="new" style="--scene:url(${art[c.theme]})">
 <div class="arena"></div><div class="gameControls">
 ${btn('exitGame',icon('back')+'<span>返回</span>','exitGame','',studio?'返回创作台':'返回作品详情')}
 </div><div class="curtain intro" id="curtain"></div></div></div>`
}
function mountGame(cfg,title,ui,onStart,onInput){
 const panel=$('#board'),slot=panel.parentNode,dialog=$('#playWindow')
 const studio=screen==='studio'
 let design,disposed=false
 function setDesign(value){
  design=gameDesign(value)
  applyDesign(panel,design)
  $('#curtain').innerHTML=`<div class="introText"><span class="gameMode">${icon('game',18)}${modeName(cfg)}</span>
   <h2>${esc(title)}</h2><p>${desc(cfg)}</p></div>
   ${btn('run',icon('play',20)+(studio?'开始试玩':'开始游戏'),'btn playPrimary')}
   <p class="playGuide">${isSpatial(cfg)?'方向键或 WASD 移动，靠近并面向目标按 E':guide(cfg)} · 空格暂停，Esc 返回</p>`
 }
 function expand(){if(!dialog.open){dialog.append(panel);dialog.showModal()}}
 function exit(){if(dialog.open){slot.append(panel);dialog.close()}}
 function enter(){if(design.display==='fill')expand()}
 async function start(){
  if(disposed||panel.dataset.state==='loading')return
  if(!projectFiles.enabled)return toast('请在思无界应用内启动游戏。')
  const button=panel.querySelector('[data-a=run]')
  button.disabled=true
  panel.dataset.state='loading'
  try{
   const tested=await projectFiles.play(cfg,title)
   onStart?.()
   if(tested)onInput?.()
   if(!disposed){
    exit()
    if(studio&&tested)toast('已试玩此版本，可以发布游戏。')
   }
  }catch(e){
   if(!disposed)toast(typeof e==='string'?e:'无法启动游戏，请重试。')
  }finally{
   button.disabled=false
   panel.dataset.state='new'
  }
 }
 dialog.oncancel=e=>{e.preventDefault();exit()}
 setDesign(ui)
 game={setDesign,expand,exit,enter,start,restart:start,previewIntro:expand,blur(){},pause(){},settings(){},
  destroy(){disposed=true;exit();dialog.oncancel=null}}
}
