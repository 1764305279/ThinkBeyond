// The standalone browser page, shared games and hosted editor stay independent
// of the native picker. Only a packaged, local editor gets file actions.
const projectFiles=(()=>{
 const native=!gift&&!document.documentElement.hasAttribute('data-service')&&window.__TAURI__?.core
 if(!native?.invoke)return {tools:()=>'',actions:{}}
 let busy=false
 function tools(studio=false){
  const open=btn('openProject',icon('folder',17)+'<span>打开工程</span>','history openFile','','打开工程 (Ctrl+O)')
  if(!studio)return '<a class="history" href="mobile.html">手机创作台</a>'+btn('openGame',icon('game',17)+'<span>导入游戏</span>','history openFile','','导入 .tbgame 游戏包')+open
  return open+btn('saveProject',icon('download',17)+'<span>保存工程</span>','history saveFile','','保存工程 (Ctrl+S)')
 }
 async function choose(action,fromPublish=false){
  if(busy||generating||(!fromPublish&&$('dialog[open]')))return
  busy=true
  game?.blur()
  try{await action()}
  catch(err){toast(typeof err==='string'?err:'工程操作失败，原有草稿已保留。')}
  finally{busy=false}
 }
 // Use an explicit public projection. Local revisions, statistics and prompts stay here.
 function published({id,v,title,intro,author,allow,line,cfg,ui,effects}){
  return {id,v,title,intro,author,allow,line:line.map(({id,title,author,v})=>({id,title,author,v})),cfg,ui:gameDesign(ui),effects}
 }
 function nativeButton(c){
  if(!['tap','collect','avoid','scene','scene3d'].includes(c.mode)||c.item==='bullseye')return ''
  return btn('nativePlay',icon('game',18)+'<span>独立窗口游玩</span>','iconBtn','','独立窗口游玩')
 }
 function nativePlay(){
  if(screen!=='player'||($('dialog[open]')&&!$('#playWindow')?.open))return
  const r=lookup(chosen)
  if(!r||!nativeButton(r.cfg))return
  return choose(async()=>{
   try{
    if(await native.invoke('play_game',{cfg:r.cfg,title:r.title}))rememberPlay(r)
   }catch{toast('独立窗口无法打开，请在当前页面开始游戏。')}
  },true)
 }
 function share(r){
  return choose(async()=>{
   const data=JSON.stringify({format:'ThinkBeyond.Game',version:1,release:published(r)})
   if(await native.invoke('save_game',{data}))toast('游戏包已保存。朋友可以在思无界中导入游戏。')
  },true)
 }
 // Rust serializes fields in schema order, which can differ from editor insertion order.
 function canonical(r){
  return JSON.stringify(published(r),(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
   ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
 }
 function openGame(){
  return choose(async()=>{
   const file=await native.invoke('open_game')
   if(!file)return
   const r=file.release
   const problem=validate(r.cfg)||verifySpatial(r.cfg)
   if(problem)return toast(problem)
   try{mediaSelection(r.effects)}catch(err){return toast(err.message)}
   const existing=lookup(r.id)
   if(existing){
    if(canonical(existing)!==canonical(r))
     return toast('游戏版本标识冲突，已保留原作品。')
   }else{
    db.imports??=[]
    db.imports.unshift({...r,pid:'import:'+r.id,avatar:0})
    save()
   }
   go('player',r.id)
   if(volatile)toast('本次导入仅在会话内有效，请保留游戏包。')
  })
 }
 function saveProject(){
  if(screen!=='studio')return toast('请先进入要保存的创作台。')
  return choose(async()=>{
   const p=project()
   const data=JSON.stringify({
    format:'ThinkBeyond',version:1,title:p.title,
    line:p.line.map(({id,title,author,v})=>({id,title,author,v})),
    versions:p.versions.map(v=>v.cfg),
    designs:p.versions.map(v=>gameDesign(v.ui)),
    effects:p.versions.some(v=>v.effects!==undefined)?p.versions.map(v=>v.effects??null):undefined
   })
   if(await native.invoke('save_project',{data}))toast('已保存工程文件，包含全部草稿版本和来源署名。')
  })
 }
 function openProject(){
  return choose(async()=>{
   const file=await native.invoke('open_project')
   if(file?.category==='portrait')return toast('请进入手机创作台打开竖屏工程。')
   if(!file)return
   // Two revisions can reference the same models but different effect sheets.
   try{
    file.effects?.forEach(mediaSelection)
    file.versions.forEach(spatialMedia)
   }catch(err){return toast(err.message)}
   const checked=new Set()
   for(const cfg of file.versions){
    if(cfg.mode!=='scene3d')continue
    const refs=[...modelRefs(cfg).keys()].sort().join(',')
    if(checked.has(refs))continue
    const problem=verifySpatial(cfg)
    if(problem)return toast(problem)
    checked.add(refs)
   }
   // The Rust reader checks the entire document before any draft is created.
   const versions=file.versions.map((cfg,i)=>({
    cfg,ui:gameDesign(file.designs?.[i]),q:'从工程文件恢复 v'+(file.versions.length-i),note:explain(cfg),
    ...(file.effects?.[i]?{effects:copy(file.effects[i])}:{})
   }))
   const p={id:uid(),title:file.title,avatar:0,line:file.line,versions}
   db.projects.unshift(p)
   save()
   go('studio',p.id)
   toast(volatile?'工程仅在本次会话打开，请另存文件保留修改。':'工程已作为独立草稿打开，原文件保持不变。')
  })
 }
 document.addEventListener('keydown',event=>{
  if(screen==='modeling')return
  if(!event.ctrlKey||event.shiftKey||event.altKey||event.isComposing)return
  const key=event.key.toLowerCase()
  if(key!=='o'&&key!=='s')return
  event.preventDefault()
  event.stopPropagation()
  if(!event.repeat)(key==='o'?openProject:saveProject)()
 },true)
 return {tools,share,nativeButton,actions:{nativePlay,openGame,openProject,saveProject},enabled:true}
})()

function mountDesktopBar(frame,navigate){
 const bar=$('#desktopBar').content.firstElementChild.cloneNode(true)
 $('#app').before(bar)
 const [games,create,minimize,maximize,close]=bar.querySelectorAll('button')
 games.insertAdjacentHTML('afterbegin',icon('game'))
 create.insertAdjacentHTML('afterbegin',icon('pen',16))
 bar.querySelector('.pcCaption').insertAdjacentHTML('afterbegin',mark)
 const switcher=bar.querySelector('[role=group]')
 switcher.onclick=event=>{
  const button=event.target.closest('button')
  if(!button)return
  navigate(button===create)
  // A mouse click must not leave the next game or text arrow on the title bar.
  if(event.detail>0)button.blur()
 }
 switcher.onkeydown=event=>{
  if(event.target!==document.activeElement||![games,create].includes(event.target))return
  if(event.defaultPrevented||event.isComposing||event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return
  const target=event.key==='ArrowLeft'?games:event.key==='ArrowRight'?create:null
  if(!target)return
  event.preventDefault()
  event.stopPropagation()
  navigate(target===create)
  target.focus({preventScroll:true})
 }
 const fail=()=>toast('窗口操作失败，请使用系统窗口菜单。')
 const control=action=>async()=>{try{await action()}catch{fail()}}
 minimize.onclick=control(()=>frame.minimize())
 maximize.onclick=control(()=>frame.toggleMaximize())
 close.onclick=control(()=>frame.close())
 async function syncSize(){
  const full=await frame.isMaximized()
  maximize.title=full?'还原':'最大化'
  maximize.setAttribute('aria-label',maximize.title)
  maximize.textContent=full?'❐':'□'
 }
 // Tauri handles dragging and double clicks on the caption. Navigation to
 // another local page must leave that page with working system controls.
 const activate=control(async()=>{
  await frame.setDecorations(false)
  document.body.classList.add('pcWindow')
  await syncSize()
 })
 window.addEventListener('resize',control(syncSize))
 window.addEventListener('pagehide',()=>frame.setDecorations(true))
 window.addEventListener('pageshow',event=>{if(event.persisted)activate()})
 activate()
 return editing=>{
  games.setAttribute('aria-pressed',String(!editing))
  create.setAttribute('aria-pressed',String(editing))
 }
}

const pcFrame=(()=>{
 if(!projectFiles.enabled||!$('#modelScript')||!window.__TAURI__.window?.getCurrentWindow)return
 if(screen==='home')screen='catalog'
 const markSpace=mountDesktopBar(window.__TAURI__.window.getCurrentWindow(),navigate)
 // Keep the reading position while switching views. A new revision opens at its latest reply.
 const panels=new Map(),turns=new WeakMap()
 const activeTurn=p=>turns.get(p.versions[0])||p.versions.length
 let mode='ai',selected='',returnToIdea=null
 function canLeave(){
  if(generating||live){
   toast('请先完成或取消当前生成和预览。')
   return false
  }
  return !$('dialog[open]')
 }
 function navigate(editing){
  if(!canLeave())return
  if(!editing&&screen!=='catalog'){
   if(screen==='studio'&&mode==='studio')panels.set(pid,tab)
   go('catalog')
  }
  if(editing&&screen!=='studio'&&screen!=='home'){
   if(selected&&db.projects.some(p=>p.id===selected))go('studio',selected)
   else go('home')
  }
 }
 function sidebar(p){
  const projects=db.projects.map(item=>`<button type="button" data-project="${esc(item.id)}"
   aria-current="${item===p}">${icon('folder',16)}<span>${esc(item.title)}</span></button>`).join('')
  // Navigate the actual conversation by version number, without applying a revision.
  const active=p&&activeTurn(p)
  const sessions=p?.versions.map((item,i)=>{
   const n=p.versions.length-i
   return `<button type="button" data-turn="${n}" aria-current="${n===active}">
    <small>v${n}</small><span>${esc(item.q||'草稿记录')}</span></button>`
  }).join('')
  return `<aside class="pcLibrary" aria-label="创作记录">
    <select class="pcMode" aria-label="创作模式">${opt('ai','AI创作',mode)}${opt('studio','工作台',mode)}</select>
    <button type="button" class="pcNew" data-project="">${icon('plus',16)}新建项目</button>
    <h2>项目</h2><div class="pcProjects">${projects||'<p>还没有项目</p>'}</div>
    <h2>会话记录</h2><div class="pcSessions">${sessions||'<p>暂无会话</p>'}</div></aside>`
 }
 function composer(){
  return `<div class="pcConversation">${sidebar()}
   <main class="pcCreate"><div class="composeArea">
    <div class="composer">
     <textarea rows="3" maxlength="240" id="idea" aria-label="描述你的游戏"
      placeholder="描述你想做的游戏…"></textarea>
     <div class="composeTools"><span class="generationState" role="status"></span>
      ${btn('create',icon('up',19),'btn primary','','发送想法')}</div>
     <div class="error" id="err" role="alert"></div>
    </div></div></main></div>`
 }
 function showTurn(n){
  const message=$$('.chatlog .ask')[n-1]
  if(!message)return
  const log=$('.chatlog')
  log.scrollTop+=message.getBoundingClientRect().top-log.getBoundingClientRect().top-16
  for(const b of $$('.pcSessions button'))b.setAttribute('aria-current',String(+b.dataset.turn===n))
  turns.set(project().versions[0],n)
 }
 function setMode(next){
  if(next===mode)return
  if(screen==='home'){
   if(!canLeave()){$('.pcMode').value=mode;return}
   mode='studio'
   const idea=$('#idea')
   returnToIdea={text:idea.value,start:idea.selectionStart,end:idea.selectionEnd}
   if(db.projects.length)go('studio',db.projects[0].id)
   else actions.template('jump')
   return
  }
  if(next==='ai'&&returnToIdea&&!live&&!generating){
   const {text,start,end}=returnToIdea
   go('home')
   const idea=$('#idea')
   idea.value=text
   idea.setSelectionRange(start,end)
   idea.focus({preventScroll:true})
   return
  }
  if(next==='ai'){
   panels.set(pid,tab)
   game.blur()
   openTools('chat')
  }else if(!live)openTools(panels.get(pid)||'chat')
  mode=next
  $('.studio').classList.toggle('pcAI',mode==='ai')
  $('.pcMode').focus({preventScroll:true})
  if(mode==='ai')showTurn(activeTurn(project()))
 }
 function mount(){
  markSpace(['studio','home','creation','modeling'].includes(screen))
  if(screen==='home'){
   selected=''
   returnToIdea=null
   mode='ai'
   $('.pcMode').value=mode
  }else if(screen==='studio'){
   selected=pid
   const studio=$('.studio')
   studio.classList.add('pcEditor')
   studio.classList.toggle('pcAI',mode==='ai')
   studio.insertAdjacentHTML('afterbegin',sidebar(project()))
   if(mode==='ai')tab='chat'
   else if(panels.has(pid))tab=panels.get(pid)
   if(mode==='ai'&&turns.has(project().versions[0]))requestAnimationFrame(()=>{
    if(studio.isConnected)showTurn(activeTurn(project()))
   })
  }
 }
 $('#app').addEventListener('change',e=>{
  if(e.target.matches('.pcMode'))setMode(e.target.value)
 })
 $('#app').addEventListener('click',e=>{
  const button=e.target.closest('.pcLibrary button')
  if(!button)return
  if(button.dataset.turn)return showTurn(+button.dataset.turn)
  if(!canLeave())return
  returnToIdea=null
  const id=button.dataset.project
  if(id&&id!==selected)go('studio',id)
  else if(!id&&screen!=='home')go('home')
  $('#idea, #say')?.focus()
 })
 return {composer,mount}
})()
