// The hosted site and the browser library start on the gallery. Shared offline
// files and the native player retain their direct-to-game launch flow.
function webDetails(){
 return !projectFiles.enabled&&(!gift||document.documentElement.dataset.service==='yes')
}
function detail(r){
 const c=r.cfg, own=db.releases.includes(r)
 const canExport=own||arcade.includes(r)||arcadeSeeds.includes(r)||r===fishEdition||r===bubbleEdition
 const artTile=`<span class="poster" style="background-image:url(${posterFor(c)})">${badgeArt(c)}</span>`
 return `${nav()}<main class="wrap player gameDetail">
 <div class="breadcrumbs">${btn('back',icon('back',16)+'返回')}${icon('right',13)}<span>游戏详情</span></div>
 <div class="detailHero">
 <section class="gallery" aria-label="游戏图片与视频">
  <div class="feature">
   ${artTile}<canvas hidden width="960" height="540" aria-label="游戏画面"></canvas>
   <video playsinline muted hidden aria-label="玩法视频"></video>
   <div class="clipTools" hidden>
    <button type="button" aria-label="暂停视频">${icon('pause')}</button><progress max="8" value="0"></progress><span></span>
   </div>
   ${ib('previewFull','full','全屏查看开场')}
   <div class="mediaError" role="status"></div>
  </div>
  <div class="filmstrip">${['游戏封面','实机画面','玩法视频'].map((name,i)=>`<button type="button" aria-pressed="${i===0}" data-slide="${i}">
    ${i===0?artTile:'<img alt="" src="'+posterFor(c)+'">'}${i===2?icon('play',15):''}${name}</button>`).join('')}
  </div>
 </section>
 <div class="inlineGame" hidden></div>
 <aside class="meta launchPanel">
  <div class="row">${tag(r.line.length?'二创作品':'原创作品',r.line.length?'branch':'star')}<small>v${r.v}</small></div>
  <h1>${esc(r.title)}</h1>${identity(r)}
  <p>${esc(desc(c))}</p>
  <div class="launchActions">${btn('launch',icon('play',23)+'开始游戏','btn playNow wide')}
   <div class="detailStats"><span>${icon('game',16)}${esc(modeName(c))}</span><span>${icon('play',14)}${number(stat(r,'plays'))} 次游玩</span></div>
  </div>
 </aside></div>
 <section class="description">
  <div class="detailHeading"><h2>游戏介绍</h2><div class="releaseTools">
   ${canExport?btn('export',icon('download',16)+'导出游玩页','btn',r.id):''}
   ${own&&db.projects.some(p=>p.id===r.pid)?btn('open','编辑草稿','btn',r.pid):''}
   ${cloud&&own?btn('review','提交在线审核','btn',r.id):''}
   ${cloud&&r===gift?btn('report','举报这个版本','textLink reportLink',r.id):''}
   ${r===fishEdition||r===bubbleEdition?btn('template','用此模板创作','btn',c.mode):''}
  </div></div>
  <p>${esc(r.intro)}</p>
  ${configTable(c)}
  <div class="howTo"><b>操作方法</b><span>${esc(guide(c))}</span></div>
  ${lineage(r)}
 </section>
 <section class="detailCommunity">
  <div class="detailHeading"><h2>二创社区</h2>${r.allow?btn('remix',icon('branch',16)+'二创这个版本','btn forkHere',r.id):`<span class="privateNote">${icon('lock',15)}作者设置为仅游玩</span>`}</div>
  <div id="forkList"></div>
 </section>
 <section class="discussion">
  <div class="detailHeading"><h2>玩家评论</h2></div>
  <div id="commentComposer"></div><div id="comments"></div>
 </section></main>${minor()}`
}
let closeDetail
function mountDetail(r){
 const page=$('.gameDetail'),gallery=page.querySelector('.gallery'),slot=page.querySelector('.inlineGame')
 const media=detailMedia(gallery,r.cfg,r.effects)
 const launch=page.querySelector('.playNow')
 const restore=()=>{
  if(slot.hidden)return
  game?.destroy();game=null
  slot.replaceChildren();slot.hidden=true;gallery.hidden=false
  launch.innerHTML=icon('play',23)+'开始游戏'
  launch.focus({preventScroll:true})
 }
 closeDetail=()=>{media.close();closeDetail=null}
 function open(intro){
  if(!slot.hidden){restore();return}
  media.stop()
  gallery.hidden=true;slot.hidden=false
  launch.innerHTML=icon('back')+'返回介绍'
  slot.innerHTML=`<div class="row boardBar"><b>游戏中</b><div class="push"></div>${remixEntry(r)}${ib('restart','reset','重新开始')}${ib('full','full','全屏游玩')}</div>${board(r.cfg)}`
  mountGame(r.cfg,r.title,r.ui,()=>{
   countUp(r,'plays')
   page.querySelector('.detailStats span:last-child').innerHTML=icon('play',14)+number(stat(r,'plays'))+' 次游玩'
  },null,null,r.effects)
  if(intro)game.expand()
  else game.start()
  // Only a direct fullscreen launch returns to the gallery. Expanding an
  // inline game must leave its paused session available when fullscreen ends.
  if($('#playWindow').open){
   const exit=game.exit
   game.exit=()=>{exit();restore()}
  }else slot.scrollIntoView({block:'nearest'})
 }
 launch.onclick=()=>open(false)
 page.querySelector('[data-a=previewFull]').onclick=()=>open(true)
 mountCommunity(r,page)
}
