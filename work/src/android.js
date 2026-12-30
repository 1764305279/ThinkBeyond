// Only the player and local selection are shipped in the Android application.
const screen='player'
const options=(o,val)=>Object.entries(o).map(([k,v])=>opt(k,v,val)).join('')
let currentRelease=null
function lobby(){
 window.ThinkBeyondPlayer?.setImmersive(false)
 game?.destroy()
 game=null
 currentRelease=null
 $('#app').innerHTML=`<main class="pocket wrap">
  <div class="row"><strong class="brand">${mark}ThinkBeyond</strong><div class="push"></div>${openReleaseButton()}</div>
  ${phoneFeed.banner()}
  <h1>选一款游戏</h1>
  <div class="pocketGames">${seeds.map(r=>`<button class="card" data-a="play" data-id="${r.id}">
  <span class="poster" style="background-image:url(${art[r.cfg.theme]})">${badgeArt(r.cfg)}
   <span class="playDot">${icon('play',22)}</span></span>
  <strong>${esc(r.title)}</strong><small>${modeName(r.cfg)} · ${r.cfg.time} 秒</small>
  </button>`).join('')}</div>
 </main>`
}
function openGame(r){
 if(!r)return
 game?.destroy()
 currentRelease=r
 $('#app').innerHTML=`<main class="pocket wrap">
  <div class="row">${btn('lobby',icon('back')+'返回游戏列表','btn')}<div class="push"></div>${ib('full','full','全屏游玩')}</div>
  <h1>${esc(r.title)}</h1><p>${esc(r.author)} · v${r.v}</p>
  ${board(r.cfg)}
  <strong>${desc(r.cfg)}</strong><p>${guide(r.cfg)}</p>
  ${r.line.map(a=>`<p>源自《${esc(a.title)}》 v${a.v} · ${esc(a.author)}</p>`).join('')}
 </main>`
 mountGame(r.cfg,r.title,r.ui)
 game.enter()
}
function androidBack(){
 if($('#dialog').open)$('#dialog').close()
 else if($('#playWindow').open)game.exit()
 else if(currentRelease||phoneFeed.active())lobby()
 else return false
 return true
}
const playerActions={
 ...phoneFeed.actions,
 lobby,play:id=>openGame(seeds.find(r=>r.id===id)),openRelease:()=>chooseRelease(openGame),
 run:()=>game.start(),pause:()=>game.pause(),restart:()=>game.restart(),settings:()=>game.settings(),
 full:()=>game.expand(),exitGame:()=>game.exit(),cancel:()=>$('#dialog').close()
}
document.addEventListener('click',event=>{
 const el=event.target.closest('[data-a]')
 if(el&&Object.hasOwn(playerActions,el.dataset.a))playerActions[el.dataset.a](el.dataset.id)
})
lobby()
