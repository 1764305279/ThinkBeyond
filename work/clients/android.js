// Only the player and local selection are shipped in the Android application.
const screen='player'
const options=(o,val)=>Object.entries(o).map(([k,v])=>opt(k,v,val)).join('')
let currentRelease=null
const updates=window.ThinkBeyondPlayer
let updateText='',canDownload=false,checking=false
function paintUpdate(){
 const row=$('#playerUpdate')
 if(!row)return
 row.querySelector('span').textContent=updateText
 row.querySelector('[data-a="checkUpdate"]').disabled=checking
 row.querySelector('[data-a="downloadUpdate"]').hidden=!canDownload
}
function checkUpdate(){
 if(checking||!updates?.checkUpdate)return
 checking=true
 canDownload=false
 updateText='正在检查更新…'
 paintUpdate()
 updates.checkUpdate()
}
window.playerUpdate=(current,text)=>{
 checking=false
 canDownload=false
 try{
  const data=JSON.parse(text)
  const file=data?.files?.['ThinkBeyond-Player-debug.apk']
  const validVersion=v=>typeof v==='string'&&/^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.([1-9]\d{0,4})$/.test(v)
  if(!validVersion(data?.version)||typeof data.tag!=='string'||!/^main-[a-f0-9]{12}$/.test(data.tag)||
     !Number.isInteger(file?.size)||file.size<1||file.size>67108864||
     typeof file.sha256!=='string'||!/^[a-f0-9]{64}$/.test(file.sha256))throw Error()
  const [major,minor,build]=data.version.split('.').map(Number)
  if(!validVersion(current))updateText='本地测试版 · 网站版本 '+data.version
  else{
   const [oldMajor,oldMinor,oldBuild]=current.split('.').map(Number)
   if(build<=oldBuild)updateText='当前版本 '+current+'，暂无更新'
   else if(major<oldMajor||(major===oldMajor&&minor<oldMinor))throw Error()
   else{
    canDownload=true
    updateText='有新版本 '+data.version+'。测试签名不同，不能覆盖安装。卸载会清除本机数据，请先在应用外备份作品。'
   }
  }
 }catch{updateText=text?'安装包信息尚未就绪':'网络不可用，稍后重试'}
 paintUpdate()
}
const libraryTabs={discover:'发现',favorites:'我的收藏',recent:'最近游玩'}
let libraryTab='discover',lobbyScroll=0
function lobby(){
 window.ThinkBeyondPlayer?.setImmersive(false)
 game?.destroy()
 game=null
 currentRelease=null
 $('#app').innerHTML=`<main class="pocket wrap">
  <div class="row"><strong class="brand">${mark}ThinkBeyond</strong><div class="push"></div>${openReleaseButton()}</div>
  ${updates?.checkUpdate?'<div id="playerUpdate"><span role="status"></span><button class="btn" data-a="checkUpdate">检查更新</button><button class="btn" data-a="downloadUpdate" hidden>前往下载页</button></div>':''}
  ${phoneFeed.banner()}
  <h1>选一款游戏</h1>
  <nav class="libraryTabs" aria-label="游戏列表">${Object.entries(libraryTabs).map(([id,label])=>
   `<button data-a="library" data-id="${id}" aria-pressed="${libraryTab===id}">${label}</button>`).join('')}</nav>
  ${phoneLibrary.warning()?`<p role="status">${phoneLibrary.warning()}</p>`:''}
  <div class="pocketGames">${phoneLibrary.list(libraryTab).map(r=>`<button class="card" data-a="play" data-id="${r.id}">
  <span class="poster" style="background-image:url(${art[r.cfg.theme]})">${badgeArt(r.cfg)}
   <span class="playDot">${icon('play',22)}</span></span>
  <strong>${phoneLibrary.favorite(r)?icon('heart',15):''}${esc(r.title)}</strong>
  <small>${libraryTab==='discover'?modeName(r.cfg)+' · '+r.cfg.time+' 秒':esc(r.author)+' · v'+r.v}</small>
  </button>`).join('')}</div>
 </main>`
 const grid=$('.pocketGames')
 if(!grid.childElementCount){
  grid.insertAdjacentHTML('afterend',`<p class="libraryEmpty">${libraryTab==='favorites'?
   '在作品详情点「收藏」，就能在这里找到这个版本。':'开始游戏后，这里会保留最近玩过的 20 个版本。'}</p>`)
 }else if(libraryTab==='recent'){
  grid.insertAdjacentHTML('afterend',btn('clearRecent','清空最近游玩','btn clearRecent'))
 }
 paintUpdate()
 window.scrollTo(0,lobbyScroll)
}
function showLibrary(id){
 if(!Object.hasOwn(libraryTabs,id))return
 libraryTab=id
 lobbyScroll=0
 lobby()
}
function paintFavorite(){
 const button=$('[data-a=favorite]')
 const active=phoneLibrary.favorite(currentRelease)
 button.setAttribute('aria-pressed',String(active))
 button.innerHTML=icon('heart',17)+(active?'已收藏':'收藏')
}
function openGame(r){
 if(!r)return
 lobbyScroll=window.scrollY
 game?.destroy()
 currentRelease=r
 $('#app').innerHTML=`<main class="pocket wrap">
  <div class="row">${btn('lobby',icon('back')+'返回游戏列表','btn')}<div class="push"></div>${ib('full','full','全屏游玩')}</div>
  <h1>${esc(r.title)}</h1>
  <div class="releaseCredit"><span>${esc(r.author)} · v${r.v}</span>${btn('favorite','收藏','btn')}</div>
  ${board(r.cfg)}
  <strong>${desc(r.cfg)}</strong><p>${guide(r.cfg)}</p>
  ${r.line.map(a=>`<p>源自《${esc(a.title)}》 v${a.v} · ${esc(a.author)}</p>`).join('')}
 </main>`
 paintFavorite()
 window.scrollTo(0,0)
 mountGame(r.cfg,r.title,r.ui,()=>phoneLibrary.started(r))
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
 checkUpdate,downloadUpdate:()=>{if(canDownload)updates.openDownloads()},
 lobby,library:showLibrary,play:id=>openGame(phoneLibrary.list(libraryTab).find(r=>r.id===id)),
 openRelease:()=>chooseRelease(openGame),
 favorite:()=>{if(phoneLibrary.toggle(currentRelease))paintFavorite()},
 clearRecent:()=>modal('清空最近游玩？','<p>清空后，未收藏的外部作品需要重新导入。收藏和竖屏游戏不受影响。</p>'+
  btn('confirmClear','确认清空','btn primary')+btn('cancel','取消','btn')),
 confirmClear:()=>{if(phoneLibrary.clear()){$('#dialog').close();showLibrary('recent')}},
 run:()=>game.start(),pause:()=>game.pause(),restart:()=>game.restart(),settings:()=>game.settings(),
 full:()=>game.expand(),exitGame:()=>game.exit(),cancel:()=>$('#dialog').close()
}
document.addEventListener('click',event=>{
 const el=event.target.closest('[data-a]')
 if(el&&Object.hasOwn(playerActions,el.dataset.a))playerActions[el.dataset.a](el.dataset.id)
})
lobby()
if(updates?.checkUpdate){
 checkUpdate()
 setInterval(()=>{if(!document.hidden)checkUpdate()},600000)
}
