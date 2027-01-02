// The public browser editor and the self-contained HTML share these two routes.
// Published snapshots still start directly in the player.
const webUI=(()=>{
 const hosted=document.documentElement.dataset.service==='yes'
 const route=()=>location.hash==='#create'?'home':'rank'
 function navigate(dest){
  if(!['home','rank'].includes(dest))return
  const hash=dest==='home'?'#create':''
  if(location.hash!==hash)history.pushState(null,'',location.pathname+location.search+hash)
 }
 function follow(){
  if(!generating&&screen!==route())go(route())
 }
 window.addEventListener('hashchange',follow)
 window.addEventListener('popstate',follow)
 function nav(){
  const link=(action,label,href,active)=>`<a href="${href}" data-a="${action}" ${active?'aria-current="page"':''}>${label}</a>`
  return `<header class="webHeader"><div class="wrap bar">
   ${btn('rank',mark+'<span>ThinkBeyond</span>','brand','','思无界 ThinkBeyond 首页')}
   <nav aria-label="主导航">
    ${link('rank','排行榜',hosted?'/':'#',screen==='rank'||screen==='discover')}
    ${link('home','创作',hosted?'/#create':'#create',screen==='home')}
    ${webClientLink}
   </nav>
   <div class="tools">${accountTools()}</div>
  </div></header>`
 }
 function home(){
  return nav()+`<main class="webCreate"><div class="composeArea">
   <h1>思无界，造万物</h1>
   ${ideaBox()}
   <div class="error" id="err" role="alert"></div>
  </div></main>`+fxShelf()
 }
 const plays=r=>db.stats[r.id]?.plays||0
 function rankedGame(r,index,sample){
  const position=String(index+1).padStart(2,'0')
  const meta=sample?'示例':plays(r)+' 次游玩'
  const cover=`<span class="poster" style="background-image:url(${posterFor(r.cfg)})">${badgeArt(r.cfg)}</span>`
  const label=`<span class="rankNumber">${position}</span>`
  const name=`<strong>${esc(r.title)}</strong>`
  const info=`<small>${esc(modeName(r.cfg))} · ${meta}</small>`
  const content=index===0
   ? `${cover}<span class="leadBody">${label}${info}${name}<span class="leadIntro">${esc(r.intro||desc(r.cfg))}</span><span class="leadPlay">${icon('play',18)}立即试玩</span></span>`
   : `${label}${cover}<span class="rankTitle">${name}${info}</span>${icon('play',18)}`
  return btn('play',content,index?'rankItem':'rankLead',r.id,'第 '+(index+1)+' 名，玩《'+r.title+'》')
 }
 function rank(){
  const played=allReleases().filter(r=>plays(r)>0).sort((a,b)=>plays(b)-plays(a))
  // Example counts belong to the built-in catalog. Never mix them into local stats.
  const sample=!played.length
  const list=sample?[bubbleEdition,fishEdition,...arcade]:played
  const top=list.slice(0,5).map((r,i)=>rankedGame(r,i,sample))
  const more=[duelSeed,spring,badmintonSeed,...featuredSeeds,duoRelease]
  return nav()+`<main class="rankPage">
   <section class="wrap">
    <div class="rankHeading"><div><h1>排行榜</h1><p>${sample?'示例榜单 · 试玩后按本机游玩次数排名':'本机游玩次数 · 按作品版本统计'}</p></div>
     ${btn('discover','全部游戏'+icon('right',16),'rankBrowse')}</div>
    <div class="rankGrid">${top[0]}${top.length>1?'<div class="rankList">'+top.slice(1).join('')+'</div>':''}</div>
   </section>
   ${cloud?platformShelf(true):''}
   <section class="wrap featured"><div class="sectionHead"><h2>精选试玩</h2>${btn('ideas',icon('idea',16)+'模板和灵感','more')}</div>${cards(more)}</section>
   ${continueShelf()}${fxShelf()}
   <section class="wrap featured"><div class="sectionHead"><h2>物理玩法</h2>${btn('physics','投篮与台球'+icon('right',16),'more')}</div></section>
   ${offlineShelf()}${arcadeShelf()}${classicShelf()}
  </main>${minor()}`
 }
 return {nav,home,route,navigate,pages:{rank},actions:{rank(){go('rank')}}}
})()
