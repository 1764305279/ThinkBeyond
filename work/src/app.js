const gift=JSON.parse($('#gift').textContent)
const guestKey='weftarc.ui.2'+(gift?'.guest.'+gift.id:'')
let dbkey=guestKey,me=gift?'访客小梭':'星野'
const empty=()=>({projects:[],releases:[],stats:{}})
let db=empty(),volatile=false
function loadDrafts(){
 db=empty();volatile=false
 try{db=JSON.parse(localStorage.getItem(dbkey))||empty()}catch{volatile=true}
}
loadDrafts()
let screen=gift?'player':'home',chosen=gift?.id,pid='',tab='chat',filter='all',library='all',search='',dice=0,noteTimer,err='',lastInput='',historyStack=[]
const save=()=>{try{localStorage.setItem(dbkey,JSON.stringify(db))}catch{volatile=true;toast('当前无法写入本地存储，离开页面后可能丢失修改。')}}
// A revision object only lives in one loaded draft. Edits, restores and imports get fresh objects.
const playtested=new WeakSet()
const project=()=>db.projects.find(p=>p.id===pid)
const newest=p=>p.versions[0].cfg
const fishEdition={
 id:'chop',pid:'chop',title:fishTitle,author:'思无界',avatar:3,allow:true,v:1,line:[],
 intro:'一条不肯乖乖躺好的鱼！刀落下时才算命中。它翘头就瞄尾巴，蹦起来就等它落下。',
 cfg:weft.decode('剁鱼',defaults,'').cfg
}
const fishEdits=['改成命中 8 刀','速度慢一点','限时 45 秒']

const bubbleEdition={
 id:'bubble',pid:'bubble',title:bubbleTitle,author:'思无界',avatar:1,allow:true,v:1,line:[],
 intro:'和青团、桃桃一起打水仗！用泡泡冲开木箱，捡道具，躲开连锁水花。可挑战电脑，也可在一台设备上和朋友对战。',
 cfg:weft.decode('泡泡对战',defaults,'').cfg
}
const bubbleEdits=['换成森林，每人两条命','限时 60 秒','速度慢一点']
const allReleases=()=>[...db.releases,...(gift?[gift]:[]),fishEdition,bubbleEdition,...arcade,...seeds,...arcadeSeeds]
const showList=()=>allReleases().filter((r,i,a)=>a.findIndex(x=>x.pid===r.pid)===i)
const lookup=id=>allReleases().find(r=>r.id===id)
const current=p=>db.releases.find(r=>r.pid===p.id)
const stat=(r,k)=>(r[k]||0)+(db.stats[r.id]?.[k]||0)
function countUp(r,k){let s=db.stats[r.id]??={};s[k]=(s[k]||0)+1;save()}
function toast(s){let n=$('#notice');n.textContent=s;n.classList.add('visible');clearTimeout(noteTimer);noteTimer=setTimeout(()=>n.classList.remove('visible'),3200)}
const btn=(a,t,cls='',id='',title='')=>`<button type="button" class="${cls}" data-a="${a}" ${id?`data-id="${esc(id)}"`:''} ${title?`title="${esc(title)}" aria-label="${esc(title)}"`:''}>${t}</button>`
const ib=(a,i,title)=>btn(a,icon(i),'iconBtn','',title)
const tag=(s,i)=>`<span class="tag">${i?icon(i,14):''}${s}</span>`
const brand=()=>btn('home',`${mark}<span>ThinkBeyond</span>`,'brand','','思无界 ThinkBeyond 首页')
const nav=()=>`<header><div class="wrap bar">${brand()}<nav>${[['home','创作首页'],['discover','发现游戏'],['mine','我的作品']].map(([a,t])=>btn(a,t.slice(0,2)+'<span>'+t.slice(2)+'</span>',screen===a?'sel':'','',t)).join('')}</nav><div class="push"></div><div class="tools">${projectFiles.tools()}${accountTools()}</div></div></header>`
const minor=()=>`<footer class="wrap"><span>思无界 ThinkBeyond</span><span>${cloud?.demo?'本机模拟 · ':''}作品保存在本机 · 社区精选为示例</span>${cloud?'<a href="/admin">管理后台</a>':''}</footer>`
const options=(o,val)=>Object.entries(o).map(([k,v])=>opt(k,v,val)).join('')
const chips=(arr,a)=>arr.map((t,i)=>btn(a,esc(t),'chip',String(i))).join('')
const number=n=>n>=10000?(n/10000).toFixed(1)+'万':n.toLocaleString('zh-CN')
function card(r,draft=false){
 let c=draft?newest(r):r.cfg,rel=draft?current(r):r
 const badge=draft?(rel?rel.rev===r.versions.length&&rel.title===r.title?'已发布':'有新草稿':'草稿'):r.allow?'可二创':'仅游玩'
 return `<button class="card${arcadeInfo[c.mode]?' classicMark':''}" data-a="${draft?'open':'play'}" data-id="${r.id}">
 <span class="poster" style="background-image:url(${posterFor(c)})">
 ${badgeArt(c)}<span class="stamp">${icon(draft?'folder':r.allow?'branch':'lock',13)}${badge}</span>
 ${draft?'':`<span class="hits">${icon('play',12)}${number(stat(r,'plays'))}</span>`}
 <span class="playDot">${icon(draft?'pen':'play',22)}</span></span>
 <span class="titleRow"><strong>${esc(r.title)}</strong><small>${modeName(c)}</small></span>
 <span class="by">${avatar(r.avatar)}${esc(draft?`草稿 v${r.versions.length} · ${themes[c.theme]}`:r.author)}<span class="push"></span>${draft?`${icon('pen',14)}编辑`:r.allow?`${icon('branch',14)}${stat(r,'forks')}`:''}</span>
 </button>`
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
 <div class="kicker">${icon('star',19)}AI 游戏创作引擎</div>
 <h1>思无界，造万物</h1>
 <div class="composer"><textarea rows="2" spellcheck="false" maxlength="240" id="idea" aria-label="描述你的游戏" placeholder="例如，让纸飞机穿越云海，收集 10 颗星星就能通关…"></textarea>
 ${modelBar('home')}
 <div class="row"><label class="selectMode">${icon('game',19)}<select id="mode" aria-label="选择玩法">${opt('','自动玩法','')}${options(modes)}</select>${icon('down',14)}</label><span class="line"></span>${btn('random',icon('dice',17)+'随机灵感','random')}<div class="push"></div>${btn('create','开始创作'+icon('arrow',18),'btn primary')}</div></div>
 <div class="samples">${btn('play',icon('play',13)+bubbleTitle,'chip bubbleDemo','bubble','玩泡泡岛大作战')}${btn('play',icon('play',13)+fishTitle,'chip fishDemo','chop','玩这鱼会躲！剁鱼挑战')}${chips(['云海收集','霓虹躲避','森林寻宝','深海探险'],'inspire')}${chips(['钥匙密室','灯塔救援','3D 密室','3D 灯塔救援'],'sceneHint')}</div><div class="error" id="err" role="alert"></div></div>
 </main></section>
 <section class="wrap featured classics"><div class="sectionHead"><h2>经典街机</h2>${btn('classics','查看经典玩法'+icon('right',17),'more')}</div>${cards(arcadeSeeds)}</section>
 ${arcadeShelf()}
 <section class="wrap featured"><div class="sectionHead"><h2>社区精选</h2>${btn('discover','发现更多'+icon('right',17),'more')}</div>${cards(seeds)}</section>${minor()}`
}
function results(){
 const query=search.trim().toLowerCase()
 const arr=showList().filter(r=>{
   const {mode,theme}=r.cfg,classic=arcadeInfo[mode]
   const matches=filter==='all'||filter===mode||(filter==='classic'&&classic)||
     (filter==='remix'&&r.allow)||(filter==='branch'&&r.line.length)
   const fields=[r.title,r.author,r.intro,themes[theme],modeName(r.cfg),classic?.keywords]
   return matches&&fields.join(' ').toLowerCase().includes(query)
 })
 return arr.length?cards(arr):blank('暂时没有匹配的作品','换个关键词，或查看全部作品。','clear','查看全部')
}
function blank(t,s,a,l){return `<div class="blank">${icon('folder',38)}<h3>${t}</h3><p>${s}</p>${btn(a,l,'btn primary')}</div>`}
function discover(){
 return `${nav()}<main class="wrap index"><div class="sectionHead"><h1>发现游戏</h1><label class="finder">${icon('search',17)}<input type="search" value="${esc(search)}" id="search" aria-label="搜游戏、玩法或作者" placeholder="搜游戏、玩法或作者"></label></div>
 <div class="filters">${Object.entries({all:'全部',classic:'经典街机',remix:'可二创',...modes,scene:'互动场景',scene3d:'3D 场景',branch:'二创作品'}).map(([k,v])=>btn('filter',v,k===filter?'on':'',k)).join('')}</div>
 <div id="results">${results()}</div></main>${minor()}`
}
function mine(){
 const arr=library==='releases'?db.releases:db.projects.filter(p=>library==='all'||p.line.length)
 return `${nav()}<main class="wrap index"><div class="sectionHead"><h1>我的作品</h1>${btn('home',icon('plus')+'新建游戏','btn primary')}</div>
 <div class="filters">${Object.entries({all:'全部草稿',forks:'我的二创',releases:'发布记录'}).map(([k,t])=>btn('library',t,k===library?'on':'',k)).join('')}</div>
 ${arr.length?library==='releases'?`<div class="listing">${arr.map(r=>`<div class="ver"><div><b>${esc(r.title)} · v${r.v}</b><p>${esc(desc(r.cfg))} · ${r.allow?'可二创':'仅游玩'}</p></div>${btn('play','查看版本','btn',r.id)}</div>`).join('')}</div>`:cards(arr,true):blank('这里还没有作品',library==='forks'?'去发现页，选择一款允许二创的游戏。':'从一句话开始，做一款可以分享的小游戏。',library==='forks'?'discover':'home',library==='forks'?'发现游戏':'开始创作')}</main>${minor()}`
}
const identity=r=>`<span class="by">${avatar(r.avatar)}${esc(r.author)}</span>`
function lineage(r){
 if(!r.line.length)return ''
 return `<div class="lineage"><small>${icon('branch',15)}创作来源</small>${r.line.map(a=>`<div>${lookup(a.id)?btn('play',esc(a.title)+' · v'+a.v,'textLink',a.id):`<b>${esc(a.title)} · v${a.v}</b>`}<span>${esc(a.author)}</span></div>`).join('')}</div>`
}
const configTable=c=>`<div class="summary">${[['game',modeName(c)],['clock',c.time+' 秒'],isScene(c)?['star',c.entities.length+' 个对象']:c.mode==='chop'?['star',c.target+' 刀']:['heart',c.lives+(c.mode==='duo'?' 条共享生命':' 条生命')]].map(([i,s])=>tag(s,i)).join('')}</div>`
function player(){
 const r=lookup(chosen),c=r.cfg
 const own=db.releases.includes(r)
 return `${nav()}<main class="wrap player">
 <div class="breadcrumbs">${btn('back',icon('back',16)+'返回')}${icon('right',13)}<span>游戏详情</span></div>
 <div class="gameGrid"><section><div class="row boardBar"><b>${icon('game')}游玩</b><div class="push"></div>${ib('restart','reset','重新开始')}${ib('full','full','全屏游玩')}</div>${board(c)}
 <div class="instructions"><b>目标</b>${desc(c)}<span class="push"></span>${guide(c)}</div></section>
 <aside class="meta"><div class="row">${tag(r.line.length?'二创作品':'原创作品',r.line.length?'branch':'star')}<small>v${r.v}</small></div>
 <h1>${esc(r.title)}</h1>${identity(r)}<p>${esc(r.intro)}</p>
 ${configTable(c)}
 <div class="numbers"><span>${icon('play',15)}${number(stat(r,'plays'))} 次游玩</span><span>${icon('branch',15)}${stat(r,'forks')} 次二创</span></div>
 ${r.allow?btn('remix',icon('branch')+'二创这个版本','btn primary wide',r.id):`<div class="locked">${icon('lock',16)}作者设置为仅游玩</div>`}
 ${r.allow?'<small class="footnote">保留原作署名，在独立副本中修改</small>':''}
 ${own||arcadeSeeds.includes(r)||arcade.includes(r)||r===fishEdition||r===bubbleEdition?`<div class="moreBtns">${btn('export',icon('download',16)+'导出游玩页','btn',r.id)}${own?btn('open','编辑草稿','btn',r.pid):''}${r===fishEdition||r===bubbleEdition?btn('template','用此模板创作','btn',r.id):''}</div>`:''}
 ${lineage(r)}</aside></div>
 ${showList().some(s=>s.line.some(a=>a.id===r.id))?`<div class="sectionHead"><h2>从这一版诞生</h2></div>${cards(showList().filter(s=>s.line.some(a=>a.id===r.id)))}`:''}</main>${minor()}`
}
function params(c){
 const stages=isPlatform(c.mode)
 const select=(key,opts)=>`<label><span data-label="${key}">${key==='speed'?speedLabel(c.mode):labels[key]}</span><select name="${key}" ${key==='item'&&!usesItem(c.mode)?'disabled':''}>${options(opts,c[key])}</select></label>`
 const num=(key,min,max)=>`<label><span data-label="${key}">${key==='target'?targetLabel(c.mode):labels[key]}</span>${key==='time'?'（秒）':''}<input name="${key}" type="number" value="${c[key]}" min="${min}" max="${max}" required ${(key==='target'&&['avoid','bubble'].includes(c.mode))||(key==='lives'&&c.mode==='chop')?'disabled':''}></label>`
 return `<form id="params"><div class="formGrid">${select('theme',themes)}${select('mode',modes)}${select('speed',{1:'舒缓',2:'标准',3:'快速'})}${num('time',10,120)}${num('lives',1,9)}${num('target',1,stages?3:50)}${select('item',items)}</div>
 <p id="stageNote" class="footnote" ${stages?'':'hidden'}>可选 1 至 3 关。限时和生命由整局共用，每关至少预留 10 秒。</p>
 <p id="bubbleNote" class="footnote" ${c.mode==='bubble'?'':'hidden'}>场景决定地图。生命按每人计算，可在游戏首页选择电脑对手或双人同屏。</p>
 <p id="chopNote" class="footnote" ${c.mode==='chop'?'':'hidden'}>场景决定厨房配色。剁鱼不扣生命，目标最多 50 刀且不能超过限时秒数。</p>
 <div class="error" id="err" role="alert"></div><button class="btn primary wide" type="submit">应用到预览</button></form>`
}
function chat(p){
 const msgs=p.versions.slice().reverse().map((s,i)=>`<div class="ask">${esc(s.q)}</div><div class="reply"><div class="speaker">${mark}ThinkBeyond 助手 <small>v${i+1}</small></div><p>${esc(s.note)}</p>${s.receipt?`<small class="receipt">${esc(s.receipt)}</small>`:''}${i===p.versions.length-1?`<div class="applied">${icon('check',16)}已应用到预览</div>`:''}</div>`).join('')
 const c=newest(p)
 const arr=isScene(c)?sceneEdits.slice(0,2):c.mode==='bubble'?bubbleEdits.slice(0,2):c.mode==='chop'?fishEdits.slice(0,2):isPlatform(c.mode)?[c.target===1?'改成三关，限时 60 秒':'只玩一关','多给两条命']:arcadeInfo[c.mode]?.hints.slice(0,2)||examples.filter(t=>!t.includes(themes[c.theme])).slice(0,2)
 return `<div class="chatlog">${msgs}</div>
 <div class="chatBox"><div class="suggest">${chips(arr,'suggest')}</div>
 <div class="error" id="err" role="alert"></div><div class="say"><textarea rows="2" id="say" spellcheck="false" maxlength="240" aria-label="描述修改" placeholder="告诉我，想怎么改…"></textarea>
 <div class="row">${modelBar('editor')}${btn('send',icon('up',18),'btn primary','','发送修改')}</div></div></div>`
}
function studio(){
 const p=project(),c=newest(p),n=p.versions.length
 const fixedDesign=['chop','bubble'].includes(c.mode)
 if(fixedDesign&&tab==='design')tab='chat'
 return `<div class="studio"><header><div class="bar">${ib('mine','back','返回我的作品')}<span class="line"></span>${btn('home',mark,'homeMark','','返回创作首页')}
 ${btn('rename',`<strong>${esc(p.title)}</strong>${icon('pen',15)}`,'projectName')}<span class="saved">${icon(projectFiles.enabled?'check':'cloud',16)}${volatile?'仅本次会话':projectFiles.enabled?'草稿保存在本机':'已保存到本机'}</span>
 <div class="push"></div>${projectFiles.tools(true)}${btn('history',icon('history')+'<span>版本记录</span>','history','','版本记录')}${btn('publish',icon('publish',17)+'发布游戏','btn primary')}</div></header>
 <div class="workbench"><aside class="assistant">
 <div class="tabs">${btn('chat',icon('star',16)+'对话创作',tab==='chat'?'sel':'')}${isScene(c)?btn('sceneEdit',icon('sliders',16)+'编辑场景','sceneEdit'):btn('params',icon('sliders',16)+'参数调节',tab==='params'?'sel':'')}${fixedDesign?'':btn('design',icon('palette',16)+'界面设计',tab==='design'?'sel':'')}</div>
 ${p.line.length?btn('source',icon('branch',15)+`源自 ${esc(p.line.at(-1).title)} · v${p.line.at(-1).v}`+icon('right',14),'source'):''}
 ${tab==='chat'?chat(p):tab==='design'?designForm(p.versions[0].ui):params(c)}</aside>
 <main class="preview"><div class="bar boardBar"><b>${icon('monitor',18)}游戏预览</b><small>v${n}</small><div class="push"></div>${ib('restart','reset','重新试玩')}${ib('full','full','全屏试玩')}</div>
 <div class="stage"><div class="stageIn">${board(c,true)}<div class="goal"><div class="row"><strong>${desc(c)}</strong>${tag(modeName(c))}</div><p>${guide(c)}${c.mode==='bubble'?'':' · 空格暂停'}</p></div></div></div>
 <div class="status"><i></i>预览就绪<span class="push"></span>${themes[c.theme]}场景<span>·</span>${isScene(c)?c.entities.length+' 个对象':speeds[c.speed]+'速度'}<span>·</span>${c.mode==='bubble'?'16 ∶ 10':'16 ∶ 9'}</div></main></div></div>`
}
function render(top=true){
 game?.destroy();game=null
 if($('#dialog').open)$('#dialog').close()
 $('#app').innerHTML=({home,discover,mine,player,studio})[screen]()
 if(screen==='studio'){
  const p=project()
  const revision=p.versions[0]
  mountGame(revision.cfg,p.title,revision.ui,null,()=>playtested.add(revision))
  const log=$('.chatlog')
  if(log)log.scrollTop=log.scrollHeight
 }else if(screen==='player'){
  const r=lookup(chosen)
  mountGame(r.cfg,r.title,r.ui,()=>countUp(r,'plays'))
  game.enter?.()
 }
 if(top)scrollTo(0,0)
}
