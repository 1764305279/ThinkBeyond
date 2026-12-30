// Validate a publication once, before rendering cards or starting a session.
// Keep rejected records in the original store so unrelated saves never erase them.
function usableRelease(r){
 const text=s=>typeof s==='string'&&s.trim().length>0
 const credit=a=>text(a?.id)&&text(a.title)&&text(a.author)&&Number.isSafeInteger(a.v)&&a.v>0
 return credit(r)&&text(r.pid)&&typeof r.intro==='string'&&typeof r.allow==='boolean'&&
  Array.isArray(r.line)&&r.line.every(credit)&&validate(r.cfg)===''
}
function readGift(){
 try{
  const r=JSON.parse($('#gift').textContent)
  if(r===null||usableRelease(r))return r
 }catch{}
 return undefined
}
function buildCatalog(releases){
 const byId=new Map(),local=[],latest=[]
 const projects=new Set()
 function add(r){
  byId.set(r.id,r)
  if(!projects.has(r.pid)){
   projects.add(r.pid)
   latest.push(r)
  }
 }
 // Releases are stored newest first. A bad entry must not mask a working version.
 for(const r of releases){
  if(!usableRelease(r)||byId.has(r.id)||r.id===gift?.id||seeds.some(s=>s.id===r.id))continue
  local.push(r)
  add(r)
 }
 if(gift)add(gift)
 for(const seed of seeds)if(!byId.has(seed.id))add(seed)
 return {byId,local,latest,skipped:releases.length-local.length}
}
const recentLimit=20
function releaseIds(list){
 return Array.isArray(list)?[...new Set(list.filter(id=>typeof id==='string'&&id))]:[]
}
function rememberPlay(r){
 db.recent=[r.id,...db.recent.filter(id=>id!==r.id)].slice(0,recentLimit)
 countUp(r,'plays')
}
function favoriteButton(r,action='favorite'){
 const on=db.favorites.includes(r.id)
 return `<button type="button" data-a="${action}" class="btn favorite" aria-pressed="${on}" aria-label="收藏此版本">${icon('heart',17)}<span>${on?'已收藏':'收藏'}</span></button>`
}
function toggleFavorite(){
 const r=lookup(chosen)
 if(screen!=='player'||!r)return
 const on=!db.favorites.includes(r.id)
 db.favorites=on?[r.id,...db.favorites]:db.favorites.filter(id=>id!==r.id)
 const saved=save()
 for(const b of $$('.favorite')){
  b.setAttribute('aria-pressed',String(on))
  b.querySelector('span').textContent=on?'已收藏':'收藏'
 }
 if(saved&&!$('#playWindow').open)toast(on?`已收藏 v${r.v}，可在「我的」中查看`:'已取消收藏')
}
function libraryContent(){
 if(library==='favorites'||library==='recent'){
  const list=db[library].map(lookup).filter(Boolean)
  const missing=db[library].length-list.length
  const note=missing?`<p class="libraryNote" role="status">${missing} 个版本在本机不可用，已跳过。</p>`:''
  if(!list.length)return note+(library==='favorites'?
   blank('还没有收藏','在游戏详情点「收藏」，就能随时重玩这一版。','discover','发现游戏'):
   blank('还没有游玩记录','开始游戏后，这里会保留最近玩过的版本。','discover','发现游戏'))
  return note+cards(list)
 }
 if(library==='releases'){
  const rows=catalog.local.map(r=>`<div class="ver"><div><b>${esc(r.title)} · v${r.v}</b><p>${esc(desc(r.cfg))} · ${r.allow?'可二创':'仅游玩'}</p></div>${btn('play','查看版本','btn',r.id)}</div>`)
  return skippedNote()+(rows.length?`<div class="listing">${rows.join('')}</div>`:blank('还没有发布记录','试玩草稿后，就可以发布到本机发现页。','home','开始创作'))
 }
 const arr=db.projects.filter(p=>library==='all'||p.line.length)
 return arr.length?cards(arr,true):blank('这里还没有作品',library==='forks'?'去发现页，选择一款允许二创的游戏。':'从一句话开始，做一款可以分享的小游戏。',library==='forks'?'discover':'home',library==='forks'?'发现游戏':'开始创作')
}
function skippedNote(){
 return catalog.skipped?`<p role="status" class="libraryNote">${catalog.skipped} 条发布记录无法读取。原始数据仍保留在本机。</p>`:''
}
