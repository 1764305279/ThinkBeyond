// The native window remains a PC workspace even with Windows display scaling.
// Mobile, hosted clients and shared games keep their own landing pages.
const wideHome=matchMedia('(min-width: 960px)')
const pcHome=()=>!!desktopCreation&&(projectFiles.enabled||wideHome.matches)
let pendingIdea=null
function rememberIdea(){
 const input=$('#app .composer #idea')
 if(input)pendingIdea={key:dbkey,text:input.value,start:input.selectionStart,end:input.selectionEnd}
}
function restoreIdea(){
 const input=$('#app .composer #idea')
 if(!input||pendingIdea?.key!==dbkey)return
 input.value=pendingIdea.text
 input.setSelectionRange(pendingIdea.start,pendingIdea.end)
}
function workspaceSwitch(){
 if(pcFrame)return ''
 const item=(page,symbol,label)=>`<button type="button" data-a="${page}" aria-pressed="${screen===page}">${icon(symbol,17)}${label}</button>`
 return `<div class="workspaceSwitch" role="group" aria-label="切换工作区">${item('catalog','game','游戏')}${item('home','pen','创作')}</div>`
}
function pcModelingLink(){
 return desktopCreation&&$('#modelScript')?btn('modeling','3D 建模','pcModeling','','3D 建模'):''
}
function catalogHeader(){
 return `<header class="catalogHeader">${workspaceSwitch()}
 <nav>${pcModelingLink()}${btn('discover',icon('search',16)+'发现游戏',screen==='discover'?'sel':'') }${btn('mine',icon('folder',16)+'我的作品',screen==='mine'?'sel':'')}</nav>
 <div class="tools">${desktopUpdates.button()}${projectFiles.tools()}${accountTools()}</div></header>`
}
function creationHome(){
 return `<div class="pcCreate" style="background-image:linear-gradient(#080e2080,#090b19cc),url(${art.hero})">${workspaceSwitch()}${pcModelingLink()}
 <main aria-label="创作" class="composeArea"><h1>思无界，造万物</h1>${ideaBox(true)}</main></div>`
}
function creationTools(){
 return `<details class="creationTools">
 <summary title="更多创作工具" aria-label="更多创作工具">${icon('plus',20)}</summary>
 <div class="creationMenu">
 ${desktopCreation?.menuGuide()||''}
 ${btn('ideas',icon('dice',16)+'模板和灵感')}
 ${btn('mine',icon('folder',16)+'我的作品')}
 ${projectFiles.tools()}${desktopUpdates.button()}${desktopCreation?.helpButton()||''}
 </div></details>
 ${desktopCreation?.entry(true)||''}`
}

function showIdeas(){
 modal('模板和灵感',starterShelf()+`<div class="samples">${ideaSamples()}</div>`,'ideaLibrary')
}
document.addEventListener('click',event=>{
 const menu=$('.creationTools[open]')
 if(menu&&!event.target.closest('.creationTools summary'))menu.open=false
 if(event.target.closest('.ideaLibrary [data-a]'))$('#dialog').close()
},true)
document.addEventListener('keydown',event=>{
 if(event.isComposing)return
 const menu=$('.creationTools[open]')
 if(menu&&event.key==='Escape'){
  menu.open=false
  menu.querySelector('summary').focus()
 }
 if(pcFrame)return
 const group=event.target.closest('.workspaceSwitch')
 if(!group||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return
 event.preventDefault()
 const action=event.key==='Home'||event.key==='ArrowLeft'?'catalog':'home'
 group.querySelector('[data-a="'+action+'"]').click()
})
function switchWorkspace(page){
 if(screen!==page)go(page)
 if(page==='home')$('#idea')?.focus({preventScroll:true})
 else $('.workspaceSwitch [data-a=catalog]')?.focus({preventScroll:true})
}

// Profile artwork is local. Imported game packages only carry a public byline.
const portraitStyles=[
 ['#ffd495','#ec7e42','#fff1cd','M10 29 9 8l16 12h14L55 8l-1 23'],
 ['#bdaaff','#534490','#e8dfff','M10 30 6 13l21 7h10l20-7-4 21'],
 ['#acdeb6','#82b464','#eafacf','M15 30Q5 14 20 12Q30 11 32 21Q36 10 45 12Q59 15 49 31'],
 ['#91cdea','#3572a8','#e0f5ff','M11 34Q10 11 30 14L40 6l-2 10Q56 18 53 37'],
 ['#ffb3bc','#d55878','#ffebf0','M15 31Q7 0 22 5Q29 7 28 23h8Q36 5 44 5Q57 7 48 32']
]
function friendPortrait(index){
 const [sky,fur,face,ears]=portraitStyles[index%portraitStyles.length]
 return `<svg class="friendPortrait" aria-hidden="true" viewBox="0 0 64 64">
 <rect width="64" height="64" fill="${sky}"/>
 <path fill="${fur}" d="${ears}Z M9 36a23 20 0 1 0 46 0a23 20 0 1 0-46 0 M12 67a20 17 0 1 1 40 0"/>
 <path fill="${face}" d="M14 39Q14 22 32 30Q50 22 50 39Q50 52 32 52Q14 52 14 39"/>
 <path stroke="#292137" stroke-linecap="round" stroke-width="3.6" d="M24 36v3m16-3v3"/>
 <path fill="none" stroke="#292137" stroke-linecap="round" stroke-width="2" d="M29 42q3 4 6 0"/>
 <path stroke="#f58c87" stroke-linecap="round" stroke-width="3" d="M18 42h3m22 0h3"/>
 <path fill="${face}" d="m23 57 9 4 9-4v7H23Z"/></svg>`
}
function friendShelf(){
 const imported=projectFiles.enabled?db.imports||[]:[]
 const people=new Map()
 for(const game of imported)if(game.author&&!people.has(game.author))people.set(game.author,game)
 const examples=!people.size
 const rows=examples?[...featuredSeeds,duelSeed]:[...people.values()]
 return `<section class="wrap friendShelf" aria-labelledby="friendTitle">
 <div class="sectionHead"><h2 id="friendTitle">好友 <span>(${rows.length})</span></h2><small>${examples?'示例好友':'本机导入的游戏作者'}</small></div>
 <div class="friendRow">${rows.map((r,i)=>btn('friendGame',friendPortrait(i)+`<span>${esc(r.author)}</span>`,'friend',r.id,`${r.author} · 玩《${r.title}》`)).join('')}</div></section>`
}
function catalog(){
 if(!pcHome())return home()
 return `${catalogHeader()}<main class="gameCatalog" aria-label="游戏">
 ${friendShelf()}${offlineShelf()}${continueShelf()}
 <section class="wrap featured"><div class="sectionHead"><h2>推荐游戏</h2>${btn('discover','全部游戏'+icon('right',17),'more')}</div>${cards([bubbleEdition,fishEdition,duelSeed,spring,badmintonSeed,...featuredSeeds,duoRelease])}</section>
 ${arcadeShelf()}${classicShelf()}</main>${minor()}`
}
wideHome.addEventListener('change',()=>{
 if(!desktopCreation||projectFiles.enabled||generating||live||$('dialog[open]'))return
 if(screen==='catalog'&&!pcHome())go('home')
 else if(screen==='home')render(false)
})
