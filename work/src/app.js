const gift=readGift()
// A cached page can receive pagehide without a visibility change. Restoring it
// only re-enables the controls. The player must explicitly resume the session.
let pageHidden=false
const playSuspended=()=>pageHidden||document.hidden
window.addEventListener('pagehide',()=>{pageHidden=true;game?.blur()})
window.addEventListener('pageshow',()=>{pageHidden=false})
document.addEventListener('visibilitychange',()=>{if(document.hidden)game?.blur()})
const guestKey='weftarc.ui.2'+(gift?'.guest.'+gift.id:'')
let dbkey=guestKey,me=gift?'访客小梭':'星野'
const empty=()=>({projects:[],releases:[],stats:{},favorites:[],recent:[]})
let db,catalog,volatile=false,damagedStore=false
function loadDrafts(){
 db=empty();volatile=false;damagedStore=false
 try{
  const saved=JSON.parse(localStorage.getItem(dbkey))
  if(saved!==null){
   if(!Array.isArray(saved.projects)||!Array.isArray(saved.releases))throw new Error()
   db=saved
   if(!db.stats||typeof db.stats!=='object'||Array.isArray(db.stats))db.stats={}
   db.favorites=releaseIds(db.favorites)
   db.recent=releaseIds(db.recent).slice(0,recentLimit)
  }
 }catch{volatile=true;damagedStore=true}
 catalog=buildCatalog(db.releases)
}
loadDrafts()
let screen=gift===undefined?'unavailable':gift?'player':'home',chosen=gift?.id,pid='',tab='chat',filter='all',library='all',search='',dice=0,noteTimer,err='',lastInput='',historyStack=[]
function save(){
 if(damagedStore){toast('无法读取原存档，已停止写入。修改只在本次打开时有效。');return false}
 try{localStorage.setItem(dbkey,JSON.stringify(db));volatile=false;return true}
 catch{volatile=true;toast('当前无法写入本地存储，离开页面后可能丢失修改。');return false}
}
// A revision object only lives in one loaded draft. Edits, restores and imports get fresh objects.
const playtested=new WeakSet()
const project=()=>db.projects.find(p=>p.id===pid)
const newest=p=>p.versions[0].cfg
const showList=()=>catalog.latest
const lookup=id=>catalog.byId.get(id)
const current=p=>catalog.local.find(r=>r.pid===p.id)
const total=n=>Number.isSafeInteger(n)&&n>0?n:0
const stat=(r,k)=>total(r[k])+total(db.stats[r.id]?.[k])
function countUp(r,k){
 const prev=Object.hasOwn(db.stats,r.id)?db.stats[r.id]:null
 db.stats={...db.stats,[r.id]:{plays:total(prev?.plays),forks:total(prev?.forks),[k]:total(prev?.[k])+1}}
 save()
}
function toast(s){let n=$('#notice');n.textContent=s;n.classList.add('visible');clearTimeout(noteTimer);noteTimer=setTimeout(()=>n.classList.remove('visible'),3200)}
const btn=(a,t,cls='',id='',title='')=>`<button type="button" class="${cls}" data-a="${a}" ${id?`data-id="${esc(id)}"`:''} ${title?`title="${esc(title)}" aria-label="${esc(title)}"`:''}>${t}</button>`
const ib=(a,i,title)=>btn(a,icon(i),'iconBtn','',title)
const tag=(s,i)=>`<span class="tag">${i?icon(i,14):''}${s}</span>`
const brand=()=>btn('home',`${mark}<span>ThinkBeyond</span>`,'brand','','ThinkBeyond 首页')
const nav=()=>`<header><div class="wrap bar">${brand()}<nav>${[['home','创作首页'],['discover','发现游戏'],['mine','我的作品']].map(([a,t])=>btn(a,t.slice(0,2)+'<span>'+t.slice(2)+'</span>',screen===a?'sel':'','',t)).join('')}</nav><div class="push"></div><div class="tools">${projectFiles.tools()}${accountTools()}</div></div></header>`
const minor=()=>`<footer class="wrap"><span>ThinkBeyond</span><span>${cloud?.demo?'本机模拟 · ':''}作品保存在本机 · 社区精选为示例</span>${cloud?'<a href="/admin">管理后台</a>':''}</footer>`
const options=(o,val)=>Object.entries(o).map(([k,v])=>opt(k,v,val)).join('')
const chips=(arr,a)=>arr.map((t,i)=>btn(a,esc(t),'chip',String(i))).join('')
const number=n=>n>=10000?(n/10000).toFixed(1)+'万':n.toLocaleString('zh-CN')
function card(r,draft=false){
 let c=draft?newest(r):r.cfg,rel=draft?current(r):r
 const badge=draft?(rel?rel.rev===r.versions.length&&rel.title===r.title?'已发布':'有新草稿':'草稿'):r.allow?'可二创':'仅游玩'
 return `<button class="card" data-a="${draft?'open':'play'}" data-id="${esc(r.id)}">
 <span class="poster" style="background-image:var(--poster-${esc(c.theme)})">
 ${badgeArt(c)}<span class="stamp">${icon(draft?'folder':r.allow?'branch':'lock',13)}${badge}</span>
 ${draft?'':`<span class="hits">${icon('play',12)}${number(stat(r,'plays'))}</span>`}
 <span class="playDot">${icon(draft?'pen':'play',22)}</span></span>
 <span class="titleRow"><strong>${esc(r.title)}</strong><small>${modeName(c)}</small></span>
 <span class="by">${avatar(r.avatar)}<span class="byline">${esc(draft?`草稿 v${r.versions.length} · ${themes[c.theme]}`:r.author)}</span><span class="push"></span>${draft?`${icon('pen',14)}编辑`:`${db.favorites.includes(r.id)?'<span class="savedHeart" aria-label="已收藏">'+icon('heart',14)+'</span>':''}<span class="edition">v${r.v}</span>`}</span>
 </button>`
}
const cards=(arr,d=false)=>`<div class="cards">${arr.map(r=>card(r,d)).join('')}</div>`
function home(){
 return `<section class="sky"><div class="skyArt" style="background-image:url(${art.hero})"></div>${nav()}
 <main class="wrap hero"><div class="composeArea">
 <div class="kicker">${icon('star',19)}AI 游戏创作引擎</div>
 <h1>思无界，造万物</h1>
 <div class="composer"><textarea rows="2" spellcheck="false" maxlength="240" id="idea" aria-label="描述你的游戏" placeholder="例如，让纸飞机穿越云海，收集 10 颗星星就能通关…"></textarea>
 ${modelBar('home')}
 <div class="row"><label class="selectMode">${icon('game',19)}<select id="mode" aria-label="选择玩法">${opt('','自动玩法','')}${options(modes)}</select>${icon('down',14)}</label><span class="line"></span>${btn('random',icon('dice',17)+'随机灵感','random')}<div class="push"></div>${btn('create','开始创作'+icon('arrow',18),'btn primary')}</div></div>
 <div class="samples">${chips(['云海收集','霓虹躲避','森林寻宝','深海探险'],'inspire')}${chips(['钥匙密室','灯塔救援'],'sceneHint')}</div><div class="error" id="err" role="alert"></div></div>
 </main></section>
 <section class="wrap featured"><div class="sectionHead"><h2>社区精选</h2>${btn('discover','发现更多'+icon('right',17),'more')}</div>${cards(seeds)}</section>${minor()}`
}
function results(){
 const arr=showList().filter(r=>(filter==='all'||filter===r.cfg.mode||filter==='remix'&&r.allow||filter==='branch'&&r.line.length)&&(r.title+r.author+r.intro+themes[r.cfg.theme]).toLowerCase().includes(search.trim().toLowerCase()))
 return arr.length?cards(arr):blank('暂时没有匹配的作品','换个关键词，或查看全部作品。','clear','查看全部')
}
function blank(t,s,a,l){return `<div class="blank">${icon('folder',38)}<h3>${t}</h3><p>${s}</p>${btn(a,l,'btn primary')}</div>`}
function discover(){
 return `${nav()}<main class="wrap index"><div class="sectionHead"><h1>发现游戏</h1><label class="finder">${icon('search',17)}<input type="search" value="${esc(search)}" id="search" aria-label="搜索游戏或作者" placeholder="搜索游戏或作者"></label></div>
 <div class="filters">${Object.entries({all:'全部',remix:'可二创',...modes,scene:'互动场景',branch:'二创作品'}).map(([k,v])=>btn('filter',v,k===filter?'on':'',k)).join('')}</div>
 ${skippedNote()}<div id="results">${results()}</div></main>${minor()}`
}
function mine(){
 const tabs=[['all','全部草稿'],['forks','我的二创'],['releases','发布记录'],['favorites','我的收藏','heart'],['recent','最近玩过','history']]
 return `${nav()}<main class="wrap index"><div class="sectionHead"><h1>我的作品</h1>${btn('home',icon('plus')+'新建游戏','btn primary')}</div>
 <div class="filters libraryTabs">${tabs.map(([k,t,i])=>btn('library',(i?icon(i,16):'')+t,k===library?'on':'',k)).join('')}</div>
 ${libraryContent()}</main>${minor()}`
}
function unavailable(){
 return `${nav()}<main class="wrap index">${blank('这个版本暂时无法打开','分享文件可能不完整。请向作者索取完整的游玩页。','discover','发现其他游戏')}</main>`
}
const identity=r=>`<span class="by">${avatar(r.avatar)}${esc(r.author)}</span>`
function lineage(r){
 if(!r.line.length)return ''
 return `<div class="lineage"><small>${icon('branch',15)}创作来源</small>${r.line.map(a=>`<div>${lookup(a.id)?btn('play',esc(a.title)+' · v'+a.v,'textLink',a.id):`<b>${esc(a.title)} · v${a.v}</b>`}<span>${esc(a.author)}</span></div>`).join('')}</div>`
}
const configTable=c=>`<div class="summary">${[['game',modeName(c)],['clock',c.time+' 秒'],isScene(c)?['star',c.entities.length+' 个对象']:['heart',c.lives+' 条生命']].map(([i,s])=>tag(s,i)).join('')}</div>`
function player(){
 const r=lookup(chosen),c=r.cfg
 return `${nav()}<main class="wrap player">
 <div class="breadcrumbs">${btn('back',icon('back',16)+'返回')}${icon('right',13)}<span>游戏详情</span></div>
 <div class="gameGrid"><section><div class="row boardBar"><b>${icon('game')}游玩</b><div class="push"></div>${ib('restart','reset','重新开始')}${ib('full','full','全屏游玩')}</div>${board(c)}
 <div class="instructions"><b>目标</b>${desc(c)}<span class="push"></span>${guide(c)}</div></section>
 <aside class="meta"><div class="row releaseInfo">${tag(r.line.length?'二创作品':'原创作品',r.line.length?'branch':'star')}<small>v${r.v}</small>${favoriteButton(r)}</div>
 <h1>${esc(r.title)}</h1>${identity(r)}<p>${esc(r.intro)}</p>
 ${configTable(c)}
 <div class="numbers"><span>${icon('play',15)}${number(stat(r,'plays'))} 次游玩</span><span>${icon('branch',15)}${stat(r,'forks')} 次二创</span></div>
 ${r.allow?btn('remix',icon('branch')+'二创这个版本','btn primary wide',r.id):`<div class="locked">${icon('lock',16)}作者设置为仅游玩</div>`}
 ${r.allow?'<small class="footnote">保留原作署名，在独立副本中修改</small>':''}
 ${db.releases.includes(r)?`<div class="moreBtns">${btn('export',icon('download',16)+'导出游玩页','btn',r.id)}${db.projects.some(p=>p.id===r.pid)?btn('open','编辑草稿','btn',r.pid):''}</div>`:''}
 ${lineage(r)}</aside></div>
 ${showList().some(s=>s.line.some(a=>a.id===r.id))?`<div class="sectionHead"><h2>从这一版诞生</h2></div>${cards(showList().filter(s=>s.line.some(a=>a.id===r.id)))}`:''}</main>${minor()}`
}
function params(c){
 const select=(key,opts)=>`<label>${labels[key]}<select name="${key}" ${key==='item'&&c.mode==='avoid'?'disabled':''}>${options(opts,c[key])}</select></label>`
 const num=(key,min,max)=>`<label>${labels[key]}${key==='time'?'（秒）':''}<input name="${key}" type="number" value="${c[key]}" min="${min}" max="${max}" required ${key==='target'&&c.mode==='avoid'?'disabled':''}></label>`
 return `<form id="params"><div class="formGrid">${select('theme',themes)}${select('mode',modes)}${select('speed',{1:'舒缓',2:'标准',3:'快速'})}${num('time',10,120)}${num('lives',1,9)}${num('target',1,50)}${select('item',items)}</div>
 <div class="error" id="err" role="alert"></div><button class="btn primary wide" type="submit">应用到预览</button></form>`
}
function chat(p){
 const msgs=p.versions.slice().reverse().map((s,i)=>`<div class="ask">${esc(s.q)}</div><div class="reply"><div class="speaker">${mark}ThinkBeyond 助手 <small>v${i+1}</small></div><p>${esc(s.note)}</p>${s.receipt?`<small class="receipt">${esc(s.receipt)}</small>`:''}${i===p.versions.length-1?`<div class="applied">${icon('check',16)}已应用到预览</div>`:''}</div>`).join('')
 const scene=isScene(newest(p))
 const arr=scene?[0,1]:[0,1,2,3,4].filter(i=>!examples[i].includes(themes[newest(p).theme])).slice(0,2)
 return `<div class="chatlog">${msgs}</div>
 <div class="chatBox"><div class="suggest">${arr.map(i=>btn('suggest',(scene?sceneEdits:examples)[i],'chip',String(i))).join('')}</div>
 <div class="error" id="err" role="alert"></div><div class="say"><textarea rows="2" id="say" spellcheck="false" maxlength="240" aria-label="描述修改" placeholder="告诉我，想怎么改…"></textarea>
 <div class="row">${modelBar('editor')}${btn('send',icon('up',18),'btn primary','','发送修改')}</div></div></div>`
}
function studio(){
 const p=project(),c=newest(p),n=p.versions.length
 return `<div class="studio"><header><div class="bar">${ib('mine','back','返回我的作品')}<span class="line"></span>${btn('home',mark,'homeMark','','返回创作首页')}
 ${btn('rename',`<strong>${esc(p.title)}</strong>${icon('pen',15)}`,'projectName')}<span class="saved">${icon(projectFiles.enabled?'check':'cloud',16)}${volatile?'仅本次会话':projectFiles.enabled?'草稿保存在本机':'已保存到本机'}</span>
 <div class="push"></div>${projectFiles.tools(true)}${btn('history',icon('history')+'<span>版本记录</span>','history','','版本记录')}${btn('publish',icon('publish',17)+'发布游戏','btn primary')}</div></header>
 <div class="workbench"><aside class="assistant">
 <div class="tabs">${btn('chat',icon('star',16)+'对话创作',tab==='chat'?'sel':'')}${isScene(c)?btn('sceneEdit',icon('sliders',16)+'编辑场景','sceneEdit'):btn('params',icon('sliders',16)+'参数调节',tab==='params'?'sel':'')}${btn('design',icon('palette',16)+'界面设计',tab==='design'?'sel':'')}</div>
 ${p.line.length?btn('source',icon('branch',15)+`源自 ${esc(p.line.at(-1).title)} · v${p.line.at(-1).v}`+icon('right',14),'source'):''}
 ${tab==='chat'?chat(p):tab==='design'?designForm(p.versions[0].ui):params(c)}</aside>
 <main class="preview"><div class="bar boardBar"><b>${icon('monitor',18)}游戏预览</b><small>v${n}</small><div class="push"></div>${ib('restart','reset','重新试玩')}${ib('full','full','全屏试玩')}</div>
 <div class="stage"><div class="stageIn">${board(c,true)}<div class="goal"><div class="row"><strong>${desc(c)}</strong>${tag(modeName(c))}</div><p>${guide(c)} · 空格暂停</p></div></div></div>
 <div class="status"><i></i>预览就绪<span class="push"></span>${themes[c.theme]}场景<span>·</span>${isScene(c)?c.entities.length+' 个对象':speeds[c.speed]+'速度'}<span>·</span>16 ∶ 9</div></main></div></div>`
}
function render(top=true){
 game?.destroy();game=null
 if($('#dialog').open)$('#dialog').close()
 $('#app').innerHTML=({home,discover,mine,player,studio,unavailable})[screen]()
 if(screen==='studio'){
  const p=project()
  const revision=p.versions[0]
  mountGame(revision.cfg,p.title,revision.ui,null,()=>playtested.add(revision))
  const log=$('.chatlog')
  if(log)log.scrollTop=log.scrollHeight
 }else if(screen==='player'){
  const r=lookup(chosen)
  mountGame(r.cfg,r.title,r.ui,()=>rememberPlay(r))
  game.enter()
 }
 if(top)scrollTo(0,0)
}
