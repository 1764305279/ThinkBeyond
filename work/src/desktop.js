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
