const seeds=[duelSeed,badmintonSeed,...arcadeSeeds,...featuredSeeds]
const gift=JSON.parse($('#gift').textContent)
const spring={id:'spring',pid:'spring',title:waterTitle,author:'思无界',avatar:1,plays:0,forks:0,
 intro:'山泉被岩石挡住了。挖一条水道，让小水獭泡上温泉。第三关有两处泉眼。',
 cfg:weft.decodeWater(waterIdea).cfg,allow:true,v:1,line:[]}
// 沿用旧版存储键，让本机草稿和每份分享页的二创记录仍可读取。
const guestKey='weftarc.ui.2'+(gift&&document.documentElement.dataset.service!=='yes'?'.guest.'+gift.id:'')
let dbkey=guestKey,me=gift?'思无界访客':'星野'
const empty=()=>({projects:[],releases:[],stats:{}})
let db=empty(),volatile=false,storedDrafts,storageIssue=''
const unreadable='本机作品记录无法完整读取，原数据未覆盖。'
const changedElsewhere='其他页面已更改本机作品，为保留新版，本页未覆盖。'
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const validStats=stats=>record(stats)&&Object.values(stats).every(s=>record(s)&&
 ['plays','forks'].every(k=>!Object.hasOwn(s,k)||Number.isSafeInteger(s[k])&&s[k]>=0))
function readLibrary(raw){
 const source=JSON.parse(raw)
 if(!record(source))throw new Error(unreadable)
 const validItem=r=>typeof r?.id==='string'&&typeof r.title==='string'&&
  Array.isArray(r.line)&&r.line.every(a=>typeof a?.id==='string'&&Number.isInteger(a.v))
 const validRelease=r=>validItem(r)&&Number.isInteger(r.v)&&!validate(r.cfg)
 const validProject=p=>validItem(p)&&Array.isArray(p.versions)&&p.versions.length>0&&
  p.versions.every(v=>v?.cfg&&!validate(v.cfg))
 // Keep usable records in memory. Never persist a filtered copy over the source.
 const result={...source}
 for(const [key,check] of [['projects',validProject],['releases',validRelease],['imports',validRelease]]){
  if(key==='imports'&&!Object.hasOwn(source,key))continue
  const rows=source[key]
  result[key]=Array.isArray(rows)?rows.filter(check):[]
  if(!Array.isArray(rows)||rows.length!==result[key].length)storageIssue=unreadable
 }
 if(!validStats(source.stats)){
  result.stats={}
  if(Object.hasOwn(source,'stats'))storageIssue=unreadable
 }
 return result
}
function loadDrafts(){
 db=empty();storedDrafts=undefined;storageIssue=''
 try{
  const raw=localStorage.getItem(dbkey)
  if(raw!==null)db=readLibrary(raw)
  if(!storageIssue)storedDrafts=raw
 }catch{storageIssue=unreadable}
 volatile=!!storageIssue
}
loadDrafts()
let screen=gift?'player':'home',chosen=gift?.id,pid='',tab='chat',filter='all',library='all',search='',dice=0,noteTimer,err='',lastInput='',historyStack=[]
// A second player may have incremented counters without editing any work.
function mergedStats(raw,stats){
 if(raw===null)return null
 const before=storedDrafts===null?empty():JSON.parse(storedDrafts),latest=JSON.parse(raw)
 if(!validStats(latest?.stats)||
    JSON.stringify({...before,stats:null})!==JSON.stringify({...latest,stats:null}))return null
 for(const [id,counts] of Object.entries(stats)){
  for(const k of ['plays','forks']){
   const delta=(counts[k]||0)-(before.stats?.[id]?.[k]||0)
   if(delta<=0)continue
   if(!Object.hasOwn(latest.stats,id))latest.stats[id]={}
   const entry=latest.stats[id]
   entry[k]=(entry[k]||0)+delta
  }
 }
 return latest.stats
}
function save(next=db){
 try{
  if(storedDrafts!==undefined){
   const raw=localStorage.getItem(dbkey)
   const stats=raw===storedDrafts?next.stats:mergedStats(raw,next.stats)
   if(stats){
    const updated=JSON.stringify({...next,stats})
    localStorage.setItem(dbkey,updated)
    storedDrafts=updated
    db=next;db.stats=stats
    volatile=false;storageIssue=''
    updateStorageStatus()
    return true
   }
   storageIssue=changedElsewhere
  }
 }catch{storageIssue='无法保存到本机，请检查存储权限和剩余空间。'}
 volatile=true
 updateStorageStatus()
 toast(storageIssue+' 本页的修改可能丢失。')
 return false
}
function storageWarning(){
 return volatile?`<div role="alert" class="storageWarning">${storageIssue} 修改仅在本页有效，请在离开前${projectFiles.enabled?'另存工程':'试玩后导出游玩页'}。</div>`:''
}
function savedLabel(){
 if(volatile)return '仅本次会话'
 return icon(projectFiles.enabled?'check':'cloud',16)+(projectFiles.enabled?'草稿保存在本机':'已保存到本机')
}
function updateStorageStatus(){
 const label=$('.studio .saved')
 if(!label)return
 label.innerHTML=savedLabel()
 $('.studio .storageWarning')?.remove()
 if(volatile)$('.studio header').insertAdjacentHTML('afterend',storageWarning())
}
// A revision object only lives in one loaded draft. Edits, restores and imports get fresh objects.
const playtested=new WeakSet()
// Only the latest take is kept in this studio. Neither handles nor inputs enter db.
let lastPlaytest=null
function discardPlaytest(){
 lastPlaytest?.record.free()
 lastPlaytest=null
}
function studioPlaytest(revision){
 const root=$('.studio'),toolbar=root.querySelector('.boardBar'),heading=toolbar.querySelector('b')
 const editor=root.querySelector('.assistant'),readout=$('#playtestInfo')
 const button=name=>toolbar.querySelector('[data-a="'+name+'"]')
 const badge=heading.innerHTML
 let live=null,viewer=null,paused=false,done=false,frame,prev,advance,started=false
 const locked=()=>started||!!viewer
 const matches=()=>lastPlaytest?.revision===revision
 function update(){
  const lockedNow=locked(),watching=!!viewer
  root.dataset.playtest=watching?(done?'done':paused?'paused':'replay'):started?'live':'edit'
  editor.inert=lockedNow
  for(const name of ['rename','history'])root.querySelector('[data-a="'+name+'"]').disabled=lockedNow
  button('stop').hidden=!lockedNow
  button('replay').hidden=started||!matches()||watching&&!done
  button('replayPause').hidden=!watching||done
  button('replayPause').textContent=paused?'继续':'暂停'
  button('replayStep').hidden=!watching||done
  button('restart').hidden=button('full').hidden=watching
  heading.innerHTML=watching?(done?'回放结束':paused?'回放暂停':'回放中'):started?'试玩中':badge
  if(!watching){
   const log=matches()&&lastPlaytest.record
   readout.hidden=!started&&!log
   readout.textContent=started?'草稿已锁定，停止试玩后可编辑。':log?summary(log):''
  }
 }
 function summary(log){
  return '引擎 '+log.engine+(log.seed==null?'':' · 种子 '+log.seed)+' · '+log.steps+' 步 · '+log.inputs+' 次输入'
 }
 function begin(){
  if(viewer)return
  started=true
  update()
 }
 function open(cfg,seed,assets){
  live?.free()
  live=weft.playtest(cfg,seed,assets)
  return live
 }
 function finish(extra={}){
  if(live&&started){
   const record=live.seal()
   discardPlaytest()
   if(record)lastPlaytest={revision,record,...extra}
   else toast('本局输入过多，未保留回放。')
  }else live?.free()
  live=null
  started=false
  update()
 }
 function stop(){
  if(!locked())return
  if(started)finish(game.playtestDetails?.())
  // Remount only the board. Unapplied chat, parameter and design fields survive.
  game.destroy()
  $('.stageIn').firstElementChild.outerHTML=board(revision.cfg,true)
  mountStudio(project())
  if($('#design'))previewDesign($('#design'))
 }
 function draw(){
  const frame=viewer.next()
  game.showReplay(frame.state,viewer,lastPlaytest)
  const s=frame.state
  readout.textContent='第 '+frame.tick+' 步 / '+lastPlaytest.record.steps+
   (s.count==null?'':' · 进度 '+s.count)+(s.hp==null?'':' · 生命 '+s.hp)+
   (s.time==null?'':' · '+s.time.toFixed(2)+' 秒')+
   (s.events?.length?' · '+s.events.map(hit=>hit.bad?'受伤':'命中').join('、'):'')+
   (frame.done?' · '+({won:'成功',lost:'失败',draw:'平局',running:'停止时刻',cleared:'过关'}[s.outcome]||s.outcome):'')
  done=frame.done
  if(done)update()
  return !done
 }
 function tick(now){
  if(!viewer||paused||done)return
  if(!advance((now-prev)/1000,draw))return pause()
  prev=now
  if(!done)frame=requestAnimationFrame(tick)
 }
 function replay(){
  if(started||!matches()||viewer&&!done)return
  if(viewer){stop();return game.test.replay()}
  try{viewer=lastPlaytest.record.play()}catch(err){return toast(err.message)}
  paused=done=false
  advance=simulationClock()
  update()
  readout.hidden=false
  if(draw()){
   prev=performance.now()
   frame=requestAnimationFrame(tick)
  }
 }
 function pause(){
  if(!viewer||paused||done)return
  paused=true;cancelAnimationFrame(frame);update()
 }
 function toggle(){
  if(!viewer||done)return
  if(!paused)return pause()
  paused=false;prev=performance.now();update()
  frame=requestAnimationFrame(tick)
 }
 function step(){
  if(!viewer||done)return
  pause()
  draw()
 }
 function destroy(){
  cancelAnimationFrame(frame)
  window.removeEventListener('blur',pause)
  document.removeEventListener('visibilitychange',pause)
  live?.free();viewer?.free()
  viewer=live=null
  started=false
  editor.inert=false
  heading.innerHTML=badge
 }
 window.addEventListener('blur',pause)
 document.addEventListener('visibilitychange',pause)
 const api={open,begin,finish,locked,stop,replay,pause,toggle,step,destroy}
 update()
 return api
}
function mountStudio(p){
 const revision=p.versions[0]
 if(lastPlaytest?.revision!==revision)discardPlaytest()
 const test=studioPlaytest(revision)
 mountGame(copy(revision.cfg),p.title,gameDesign(revision.ui),null,()=>{
  if(project()===p&&p.versions[0]===revision&&test.locked())playtested.add(revision)
 },test)
 const destroy=game.destroy
 game.test=test
 game.destroy=()=>{test.destroy();destroy()}
}
function editingLocked(){return !!game?.test?.locked()}

const project=()=>db.projects.find(p=>p.id===pid)
const newest=p=>p.versions[0].cfg
const allReleases=()=>[...db.releases,...(projectFiles.enabled?db.imports||[]:[]),...(gift?[gift]:[]),spring,fishEdition,bubbleEdition,...arcade,...seeds]
const showList=()=>allReleases().filter((r,i,a)=>a.findIndex(x=>x.pid===r.pid)===i)
const lookup=id=>allReleases().find(r=>r.id===id)
const current=p=>db.releases.find(r=>r.pid===p.id)
const stat=(r,k)=>(r[k]||0)+(db.stats[r.id]?.[k]||0)
function countUp(r,k){if(!Object.hasOwn(db.stats,r.id))db.stats[r.id]={};const s=db.stats[r.id];s[k]=(s[k]||0)+1;save()}
function toast(s){let n=$('#notice');n.textContent=s;n.classList.add('visible');clearTimeout(noteTimer);noteTimer=setTimeout(()=>n.classList.remove('visible'),3200)}
const btn=(a,t,cls='',id='',title='')=>`<button type="button" class="${cls}" data-a="${a}" ${id?`data-id="${esc(id)}"`:''} ${title?`title="${esc(title)}" aria-label="${esc(title)}"`:''}>${t}</button>`
const ib=(a,i,title)=>btn(a,icon(i),'iconBtn','',title)
const tag=(s,i)=>`<span class="tag">${i?icon(i,14):''}${s}</span>`
const brand=()=>btn('home',`${mark}<span>ThinkBeyond</span>`,'brand','','思无界 ThinkBeyond 首页')
const nav=()=>`<header><div class="wrap bar">${brand()}<nav>${[['home','创作首页'],['discover','发现游戏'],['mine','我的作品']].map(([a,t])=>btn(a,t.slice(0,2)+'<span>'+t.slice(2)+'</span>',screen===a?'sel':'','',t)).join('')}</nav><div class="push"></div><div class="tools">${desktopUpdates.button()}${projectFiles.tools()}${accountTools()}</div></div></header>`
const minor=()=>`<footer class="wrap"><span>思无界 ThinkBeyond</span><span>${cloud?.demo?'本机模拟 · ':''}${volatile?'修改仅在本页有效':'作品保存在本机'} · 社区精选为示例</span>${cloud?'<a href="/admin">管理后台</a>':''}</footer>`
const options=(o,val)=>Object.entries(o).map(([k,v])=>opt(k,v,val)).join('')
const chips=(arr,a)=>arr.map((t,i)=>btn(a,esc(t),'chip',String(i))).join('')
const number=n=>n>=10000?(n/10000).toFixed(1)+'万':n.toLocaleString('zh-CN')
function remixEntry(r){
 return r.allow
  ?btn('remix',icon('branch',16)+'二创','remixEntry',r.id,`二创《${r.title}》 · v${r.v}`)
  :`<span class="remixEntry" title="作者设置为仅游玩">${icon('lock',14)}仅游玩</span>`
}
function card(r,draft=false){
 let c=draft?newest(r):r.cfg,rel=draft?current(r):r
 const badge=draft&&(rel?rel.rev===r.versions.length&&rel.title===r.title?'已发布':'有新草稿':'草稿')
 const main=`<button type="button" class="card${arcadeInfo[c.mode]?' classicMark':''}" data-a="${draft?'open':'play'}" data-id="${esc(r.id)}">
 <span class="poster" style="background-image:url(${posterFor(c)})">
 ${badgeArt(c)}${draft?`<span class="stamp">${icon('folder',13)}${badge}</span>`:`<span class="hits">${icon('play',12)}${number(stat(r,'plays'))}</span>`}
 <span class="playDot">${icon(draft?'pen':'play',22)}</span></span>
 <span class="titleRow"><strong>${esc(r.title)}</strong><small>${modeName(c)}</small></span>
 <span class="by">${avatar(r.avatar)}${esc(draft?`草稿 v${r.versions.length} · ${themeName(c)}`:r.author)}<span class="push"></span>${draft?`${icon('pen',14)}编辑`:r.allow?`${icon('branch',14)}${stat(r,'forks')}`:''}</span>
 </button>`
 return draft?main:`<div class="gameCard">${main}${remixEntry(r)}</div>`
}
const cards=(arr,d=false)=>`<div class="cards">${arr.map(r=>card(r,d)).join('')}</div>`
function arcadeShelf(){
 return `<section class="wrap featured arcadeShelf" aria-labelledby="arcadeTitle">
 <div class="sectionHead"><h2 id="arcadeTitle">横版闯关</h2>${btn('discover','全部游戏'+icon('right',17),'more')}</div>
 <div class="arcadeRow">${arcade.map(r=>`<article class="arcadeCard">
 <button class="card" data-a="play" data-id="${r.id}" aria-label="玩${r.title}，${modes[r.cfg.mode]}">
 <span class="poster" style="background-image:url(${art[r.cfg.theme]})">
 ${badgeArt(r.cfg)}<span class="stamp">${r.cfg.mode==='duo'?'同屏双人':'单人'} · ${r.cfg.target} 关</span>
 <span class="playDot">${icon('play',19)}</span></span>
 <span class="titleRow"><strong>${r.title}</strong><small>${modes[r.cfg.mode]}</small></span>
 </button>${btn('template',icon('pen',14)+'用此模板创作','useTemplate',r.id,`用${modes[r.cfg.mode]}模板创作`)}
 </article>`).join('')}</div></section>`
}
function home(){
 return `<section class="sky"><div class="skyArt" style="background-image:url(${art.hero})"></div>${nav()}
 <main class="wrap hero"><div class="composeArea">
 ${btn('aiCreate',icon('star',19)+'AI 创作<span>选择分类和风格</span>'+icon('right',15),'kicker creationEntry','','AI 创作')}
 <h1>思无界，造万物</h1>
 <div class="composer"><textarea rows="3" spellcheck="false" maxlength="240" id="idea" aria-label="描述你的游戏" placeholder="描述你的游戏，例如让纸飞机穿越云海，收集 10 颗星星就能通关…"></textarea>
 <div class="composeTools">
 <label class="selectMode">${icon('game',19)}<select id="mode" aria-label="选择玩法">${opt('','自动玩法','')}${options(modes)}</select>${icon('down',14)}</label>
 ${modelBar('home')}
 ${btn('create','开始创作'+icon('arrow',18),'btn primary')}</div>
 <span class="generationState" role="status"></span></div>
 <div class="samples">${btn('waterHint','挖土引水','chip')}${btn('badmintonHint','羽毛球','chip')}${btn('duelHint',modes.duel,'chip')}${btn('play',icon('play',13)+bubbleTitle,'chip bubbleDemo','bubble','玩泡泡岛大作战')}${btn('play',icon('play',13)+fishTitle,'chip fishDemo','chop','玩这鱼会躲！剁鱼挑战')}${chips(inspirations.map(example=>example.title||example.label),'inspire')}${chips(['钥匙密室','灯塔救援','3D 密室','3D 灯塔救援'],'sceneHint')}${btn('random',icon('dice',17)+'<span>随机灵感</span>','random','','随机灵感')}</div><div class="error" id="err" role="alert"></div></div>
 </main></section>
 ${arcadeShelf()}
    ${offlineShelf()}
 <section class="wrap featured classics"><div class="sectionHead"><h2>经典街机</h2>${btn('classics','查看经典玩法'+icon('right',17),'more')}</div>${cards(arcadeSeeds)}</section>
 <section class="wrap featured"><div class="sectionHead"><h2>社区精选</h2>${btn('discover','发现更多'+icon('right',17),'more')}</div>${cards([duelSeed,spring,badmintonSeed,...featuredSeeds])}</section>${minor()}`
}
// Both adapters use the same picker. The offline adapter supplies no catalog.
function homeModelPicker(infoAction,current,balance){
 const local={id:'',name:'本地规则',description:'免费离线创作，无需登录'}
 const selected=current||local
 const price=m=>m===local?'免费':m.price+' 积分/次'
 const status=!cloud?'本机离线':!cloud.online?'服务暂停':cloud.user?`可用 ${balance} 积分`:cloud.demo?'模拟体验':'云端需登录'
 const hint=current?(!cloud.user?'登录使用':balance<current.price?'积分不足':''):''
 const models=cloud?.models||[]
 const option=m=>{
  const active=m===selected
  const reason=m===local?'':!cloud.online?'服务暂停':!m.ready?'待配置':''
  const detail=[m.provider,m.description].filter(Boolean).join(' · ')
  return `<button type="button" role="menuitemradio" tabindex="-1" data-model="${esc(m.id)}" aria-checked="${active}" ${reason?'disabled':''}>
   <span class="modelIcon">${icon(m===local?'monitor':'star',18)}</span>
   <span class="modelInfo"><strong>${esc(m.name)}</strong><small>${esc(detail)}</small></span>
   <span class="modelCost">${price(m)}${reason?`<small>${reason}</small>`:''}</span>
   ${active?icon('check',16):''}</button>`
 }
 return `<div class="modelBar home">
  <button type="button" class="modelTrigger" aria-haspopup="menu" aria-controls="homeModels" aria-expanded="false"
   aria-label="选择创作模型，当前${esc(selected.name)}，${price(selected)}${hint?'，'+hint:''}" title="${esc(selected.name)}">
   ${icon(current?'star':'monitor',17)}<span class="modelName">${esc(selected.name)}</span>
   <span class="modelNote">${price(selected)}</span>${icon('down',14)}</button>
  ${hint?btn('account',hint,'modelAccount'):''}
  <div class="modelPopup" hidden>
   <div class="modelHeading"><b>选择创作模型</b><span>${status}</span></div>
   ${models.length>5?'<input type="search" aria-label="搜索模型" placeholder="搜索模型或提供方" autocomplete="off"><span class="noModels" role="status">没有匹配的模型</span>':''}
   <div id="homeModels" role="menu" aria-label="创作模型">
    ${option(local)}${models.map(option).join('')}
    <button type="button" data-a="${infoAction}" class="modelGuide" role="menuitem" tabindex="-1">
     ${icon('help',16)}${cloud?'模型与计费说明':'选择云端模型'}${icon('right',14)}</button>
   </div>
  </div>
 </div>`
}
function results(){
 const query=search.trim().toLowerCase()
 const arr=showList().filter(r=>{
   const {mode,theme}=r.cfg,classic=arcadeInfo[mode]
   const matches=filter==='all'||filter===mode||(filter==='classic'&&classic)||
     (filter==='remix'&&r.allow)||(filter==='branch'&&r.line.length)
   const fields=[r.title,r.author,r.intro,themes[theme],theme==='neon'?'霓虹':'',modeName(r.cfg),classic?.keywords]
   return matches&&fields.join(' ').toLowerCase().includes(query)
 })
 return arr.length?cards(arr):blank('暂时没有匹配的作品','换个关键词，或查看全部作品。','clear','查看全部')
}
function blank(t,s,a,l){return `<div class="blank">${icon('folder',38)}<h3>${t}</h3><p>${s}</p>${btn(a,l,'btn primary')}</div>`}
function discover(){
 return `${nav()}<main class="wrap index"><div class="sectionHead"><h1>发现游戏</h1><label class="finder">${icon('search',17)}<input type="search" value="${esc(search)}" id="search" aria-label="搜索游戏或作者" placeholder="搜索游戏或作者"></label></div>
 <div class="filters">${Object.entries({all:'全部',classic:'经典街机',remix:'可二创',...modes,scene:'互动场景',scene3d:'3D 场景',branch:'二创作品'}).map(([k,v])=>btn('filter',v,k===filter?'on':'',k)).join('')}</div>
 <div id="results">${results()}</div></main>${minor()}`
}
function mine(){
 const arr=library==='releases'?db.releases:db.projects.filter(p=>library==='all'||p.line.length)
 return `${nav()}<main class="wrap index"><div class="sectionHead"><h1>我的作品</h1>${btn('home',icon('plus')+'新建游戏','btn primary')}</div>
 <div class="filters">${Object.entries({all:'全部草稿',forks:'我的二创',releases:'发布记录'}).map(([k,t])=>btn('library',t,k===library?'on':'',k)).join('')}${cloud?btn('reviews','审核记录'):''}</div>
 ${arr.length?library==='releases'?`<div class="listing">${arr.map(r=>`<div class="ver"><div><b>${esc(r.title)} · v${r.v}</b><p>${esc(desc(r.cfg))} · ${r.allow?'可二创':'仅游玩'}</p></div>${btn('play','查看版本','btn',r.id)}</div>`).join('')}</div>`:cards(arr,true):blank('这里还没有作品',library==='forks'?'去发现页，选择一款允许二创的游戏。':'从一句话开始，做一款可以分享的小游戏。',library==='forks'?'discover':'home',library==='forks'?'发现游戏':'开始创作')}</main>${minor()}`
}
const identity=r=>`<span class="by">${avatar(r.avatar)}${esc(r.author)}</span>`
function lineage(r){
 if(!r.line.length)return ''
 return `<div class="lineage"><small>${icon('branch',15)}创作来源</small>${r.line.map(a=>`<div>${lookup(a.id)?btn('play',esc(a.title)+' · v'+a.v,'textLink',a.id):`<b>${esc(a.title)} · v${a.v}</b>`}<span>${esc(a.author)}</span></div>`).join('')}</div>`
}
const configTable=c=>`<div class="summary">${(isBadminton(c)?[['game',modeName(c)],['monitor',badmintonPlayers[c.players]],['star','抢 '+c.target+' 分']]:[['game',modeName(c)],['clock',c.time+' 秒'],isWater(c)?['drop','每关 '+c.target+' 滴']:isDuel(c)?['heart','每人 '+c.hp+' 点生命']:c.mode==='link'?['star',c.target+' 对']:pointGame(c.mode)?['star',c.target+' 分']:c.mode==='chop'?['star',c.target+' 刀']:isScene(c)?['star',c.entities.length+' 个对象']:['heart',c.lives+(c.mode==='duo'?' 条共享生命':' 条生命')]]).map(([i,s])=>tag(s,i)).join('')}</div>`
function player(){
 const r=lookup(chosen),c=r.cfg
 const own=db.releases.includes(r)
 return `${nav()}<main class="wrap player">
 <div class="breadcrumbs">${btn('back',icon('back',16)+'返回')}${icon('right',13)}<span>游戏详情</span></div>
 <div class="gameGrid"><section><div class="row boardBar"><b>${icon('game')}游玩</b><div class="push"></div>${ib('restart','reset','重新开始')}${ib('full','full','全屏游玩')}${remixEntry(r)}</div>${board(c)}
 <div class="instructions"><b>目标</b>${desc(c)}<span class="push"></span>${guide(c)}</div></section>
 <aside class="meta"><div class="row">${tag(r.line.length?'二创作品':'原创作品',r.line.length?'branch':'star')}<small>v${r.v}</small></div>
 <h1>${esc(r.title)}</h1>${identity(r)}<p>${esc(r.intro)}</p>
 ${configTable(c)}
 <div class="numbers"><span>${icon('play',15)}${number(stat(r,'plays'))} 次游玩</span><span>${icon('branch',15)}${stat(r,'forks')} 次二创</span></div>
 ${r.allow?btn('remix',icon('branch')+'二创这个版本','btn primary wide',r.id):`<div class="locked">${icon('lock',16)}作者设置为仅游玩</div>`}
 ${r.allow?'<small class="footnote">保留原作署名，在独立副本中修改</small>':''}
 ${r===fishEdition||r===bubbleEdition?btn('template','用此模板创作','btn wide',r.cfg.mode):''}
 ${own||arcade.includes(r)||arcadeSeeds.includes(r)||r===fishEdition||r===bubbleEdition?`<div class="moreBtns">${btn('export',icon('download',16)+(projectFiles.enabled?'分享游戏包':'导出游玩页'),'btn',r.id)}${own?btn('open','编辑草稿','btn',r.pid):''}</div>`:''}
 ${cloud&&db.releases.includes(r)?btn('review','提交在线审核','btn wide',r.id):''}
 ${cloud&&r===gift?btn('report','举报这个版本','textLink reportLink',r.id):''}
 ${lineage(r)}</aside></div>
 ${showList().some(s=>s.line.some(a=>a.id===r.id))?`<div class="sectionHead"><h2>从这一版诞生</h2></div>${cards(showList().filter(s=>s.line.some(a=>a.id===r.id)))}`:''}</main>${minor()}`
}
function params(c){
 const stages=isPlatform(c.mode),garden=c.mode==='garden'
 const select=(key,opts)=>`<label><span data-label="${key}">${key==='speed'?speedLabel(c.mode):labels[key]}</span><select name="${key}" ${(key==='item'&&!usesItem(c.mode))||(key==='speed'&&(garden||c.mode==='link'))?'disabled':''}>${options(opts,c[key])}</select></label>`
 const num=(key,min,max)=>`<label>${key==='target'?`<span id="targetLabel" data-label="target">${isWater(c)?'每关水量（滴）':isBadminton(c)?'目标分':stages?'关数':c.mode==='chop'?'命中刀数':targetLabel(c.mode)}</span>`:key==='lives'?`<span data-label="lives">${lifeLabel(c.mode)}</span>`:labels[key]}${key==='time'?'（秒）':''}<input name="${key}" type="number" value="${c[key]}" min="${min}" max="${max}" required ${(key==='target'&&['avoid','bubble'].includes(c.mode))||(key==='lives'&&!usesLives(c.mode)&&!garden)?'disabled':''}></label>`
 if(isWater(c))return `<form id="params"><div class="formGrid">${select('theme',themes)}${select('level',{1:'第一关',2:'第二关',3:'第三关'})}${num('time',20,180)}${num('target',10,40)}</div><button class="btn primary wide" type="submit">应用设置</button><div id="err" class="error" role="alert"></div></form>`
 if(isBadminton(c))return `<form id="params"><div class="formGrid">${select('players',badmintonPlayers)}${num('target',1,21)}</div><button class="btn primary wide" type="submit">应用设置</button><div id="err" class="error" role="alert"></div></form>`
 if(isDuel(c))return `<form id="params"><div class="formGrid">${num('time',10,120)}${num('hp',10,300)}</div><button class="btn primary wide" type="submit">应用设置</button><div id="err" class="error" role="alert"></div></form>`
 return `<form id="params"><div class="formGrid">${select('theme',themes)}${select('mode',classicModes)}${select('speed',{1:'舒缓',2:'标准',3:'快速'})}${num('time',10,120)}${num('lives',garden?2:1,garden?6:9)}${num('target',1,targetMax(c.mode))}${select('item',items)}</div>
 <p id="stageNote" class="footnote" ${stages?'':'hidden'}>可选 1 至 3 关。限时和生命由整局共用，每关至少预留 10 秒。</p>
 <p id="bubbleNote" class="footnote" ${c.mode==='bubble'?'':'hidden'}>场景决定地图。生命按每人计算，可在游戏首页选择电脑对手或双人同屏。</p>
 <p id="linkNote" class="footnote" ${c.mode==='link'?'':'hidden'}>可选 1 至 16 对，限时 10 至 120 秒。相同星标之间只走空格和一圈外沿，最多转两次弯。无解时自动重排。</p>
 <p id="gardenNote" class="footnote" ${garden?'':'hidden'}>6 × 6 花圃可选 2 至 6 种颜色，每朵 10 分，目标为 1 至 360 分。相邻两朵同色即可摘取。</p>
 <p id="chopNote" class="footnote" ${c.mode==='chop'?'':'hidden'}>场景决定厨房配色。剁鱼不扣生命，目标最多 50 刀且不能超过限时秒数。</p>
 <div class="error" id="err" role="alert"></div><button class="btn primary wide" type="submit">应用到预览</button></form>`
}
function chat(p){
 const msgs=p.versions.slice().reverse().map((s,i)=>`<div class="ask">${esc(s.q)}</div><div class="reply"><div class="speaker">${mark}ThinkBeyond 助手 <small>v${i+1}</small></div><p>${esc(s.note)}</p>${s.receipt?`<small class="receipt">${esc(s.receipt)}</small>`:''}${i===p.versions.length-1?`<div class="applied">${icon('check',16)}已应用到预览</div>`:''}</div>`).join('')
 const c=newest(p)
 const arr=isWater(c)?waterEdits.slice(0,2):isBadminton(c)?badmintonEdits(c):isDuel(c)?duelEdits.slice(0,2):c.mode==='bubble'?bubbleEdits.slice(0,2):c.mode==='chop'?fishEdits.slice(0,2):isScene(c)?sceneEdits.slice(0,2):isPlatform(c.mode)?[c.target===1?'改成三关，限时 60 秒':'只玩一关','多给两条命']:arcadeInfo[c.mode]?.hints.slice(0,2)||examples.filter(t=>!t.includes(themeName(c))).slice(0,2)
 const undo=p.versions[0].assistant&&p.versions.length>1?btn('undoAssistant',icon('undo',15)+'撤销这次修改','assistantUndo',String(p.versions.length)):''
 return `<div class="chatlog">${msgs}${undo}</div>
 <div class="chatBox"><div class="suggest">${chips(arr,'suggest')}</div>
 <div class="error" id="err" role="alert"></div><div class="say"><textarea rows="2" id="say" spellcheck="false" maxlength="240" aria-label="描述修改" placeholder="告诉我，想怎么改…"></textarea>
 <div class="row">${modelBar('editor')}${btn('send',icon('up',18),'btn primary','','发送修改')}</div></div></div>`
}
function studio(){
 const p=project(),c=newest(p),n=p.versions.length
 const detail=isWater(c)?'第 '+c.level+' 关起':isDuel(c)?'每人 '+c.hp+' 点生命':isBadminton(c)?badmintonPlayers[c.players]:isScene(c)?c.entities.length+' 个对象':c.mode==='link'?c.target+' 对星标':c.mode==='garden'?c.lives+' 种颜色':speeds[c.speed]+'速度'
 const fixedDesign=c.mode==='chop'||c.mode==='bubble'
 if(fixedDesign&&tab==='design')tab='chat'
 return `<div class="studio"><header><div class="bar">${ib('mine','back','返回我的作品')}<span class="line"></span>${btn('home',mark,'homeMark','','返回创作首页')}
 ${btn('rename',`<strong>${esc(p.title)}</strong>${icon('pen',15)}`,'projectName')}<span class="saved">${savedLabel()}</span>
 <div class="push"></div>${desktopUpdates.button()}${projectFiles.tools(true)}${btn('history',icon('history')+'<span>版本记录</span>','history','','版本记录')}${btn('publish',icon('publish',17)+'发布游戏','btn primary')}</div></header>
 ${storageWarning()}<div class="workbench"><aside class="assistant">
 <div class="tabs">${btn('chat',icon('star',16)+'对话创作',tab==='chat'?'sel':'')}${isScene(c)?btn('sceneEdit',icon('sliders',16)+'编辑场景','sceneEdit'):btn('params',icon('sliders',16)+'参数调节',tab==='params'?'sel':'')}${fixedDesign?'':btn('design',icon('palette',16)+'界面设计',tab==='design'?'sel':'')}</div>
 ${p.line.length?btn('source',icon('branch',15)+`源自 ${esc(p.line.at(-1).title)} · v${p.line.at(-1).v}`+icon('right',14),'source'):''}
 ${tab==='chat'?chat(p):tab==='design'?designForm(p.versions[0].ui):params(c)}</aside>
 <main class="preview"><div class="bar boardBar"><b>${icon('monitor',18)}游戏预览</b><small>v${n}</small><div class="push"></div><button data-a="replay" hidden>回放</button><button data-a="replayPause" hidden>暂停</button><button data-a="replayStep" hidden>单步</button><button data-a="stop" hidden>停止</button>${ib('restart','reset','重新试玩')}${ib('full','full','全屏试玩')}</div>
 <div class="stage"><div class="stageIn">${board(c,true)}<div class="goal"><p id="playtestInfo" hidden></p><div class="row"><strong>${desc(c)}</strong>${tag(modeName(c))}</div><p>${guide(c)} · ${c.mode==='salvage'?'Esc':'空格'}暂停</p></div></div></div>
 <div class="status"><i></i>预览就绪<span class="push"></span>${themeName(c)}场景<span>·</span>${detail}<span>·</span>16 ∶ 9</div></main></div></div>`
}
function render(top=true){
 game?.destroy();game=null
 if(screen!=='studio')discardPlaytest()
 if($('#dialog').open)$('#dialog').close()
 $('#app').innerHTML=({home,creation,discover,mine,player,studio})[screen]()
 if(screen==='creation')setupCreation()
 if(volatile&&(screen==='mine'||screen==='home'))$('#app').insertAdjacentHTML('afterbegin',storageWarning())
 if(screen==='studio'){
  mountStudio(project())
  const log=$('.chatlog')
  if(log)log.scrollTop=log.scrollHeight
 }else if(screen==='player'){
  const r=lookup(chosen)
  mountGame(r.cfg,r.title,r.ui,()=>countUp(r,'plays'))
  game.enter()
 }
 if(top)scrollTo(0,0)
}
