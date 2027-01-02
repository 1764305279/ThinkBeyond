// Read the same versioned Rust entries as the studio assistant and desktop.
// Gallery graphics have a single editable layer and work with any supported event.
const fxCatalog=weft.effectCatalog(defaults).filter(p=>p.group).map(({id,version,name,group,description,layers:[layer]})=>({
 id,version,name,group,tags:description,style:layer.params.style,layer
}))
const fxGroups=[...new Set(fxCatalog.map(item=>item.group))]
const fxByStyle=Object.fromEntries(fxCatalog.map(item=>[item.style,item]))
function fxCard(item,home=false,spatial=false){
 const {style,name,group,layer:{params}}=item
 const detail=home?group:spatial?params.frames+' 帧':item.actor&&item.pose?'定格':(params.durationMs/1000)+' 秒'
 return `<button type="button" ${home?'data-a="fxBrowse" data-id="'+style+'"':''} data-motif="${style}" class="motifCard" style="--ink:${params.color||'#7fafef'}" aria-label="${esc(name)}，${esc(group)}">
  <canvas aria-hidden="true" width="384" height="208"></canvas>
  <span><b>${esc(name)}</b><small>${detail}</small></span></button>`
}
function fxShelf(){
 const picks=['crosscut','flight','railgun','taiji','roar','revive']
 return `<section class="wrap motifShelf" aria-labelledby="motifTitle">
  <div class="sectionHead"><h2 id="motifTitle">特效预设库</h2><div class="mediaLinks">${btn('fxBrowse','矢量预设 '+fxCatalog.length,'more')}${btn('mediaBrowse','图集特效','more','vfx')}${btn('mediaBrowse','3D 特效','more','spatial')}${btn('mediaBrowse','动作库'+icon('right',16),'more','sprites')}</div></div>
  <div class="motifPicks">${picks.map(key=>fxCard(fxByStyle[key],true)).join('')}</div></section>`
}
function fxHandle(item){
 return weft.previewEffects({schemaVersion:1,pickup:[item.layer]},'pickup',false)
}
function fxPaint(canvas,frame){
 const x=canvas.getContext('2d')
 x.clearRect(0,0,canvas.width,canvas.height)
 x.save()
 x.translate(canvas.width/2,canvas.height/2)
 const zoom=Math.min(canvas.width/380,canvas.height/208)
 x.scale(zoom,zoom);x.translate(-480,-270)
 drawEffects(x,frame)
 x.restore()
}
function fxStill(canvas,item){
 if(item.media){
  const image=mediaImage(item.media)
  if(!image.naturalWidth){
   image.addEventListener('load',()=>{
    if(canvas.isConnected&&canvas.dataset.asset===item.style)fxStill(canvas,item)
   },{once:true})
   canvas.dataset.asset=item.style
   return
  }
 }
 const handle=fxHandle(item)
 try{
  // Advance in bounded steps, just as the WASM preview clock requires.
  let ms=item.layer.params.durationMs*(item.media ? .5 : .4),frame
  while(ms>0){frame=handle.frame(Math.min(ms,50)/1000);ms-=50}
  fxPaint(canvas,frame)
 }finally{handle.free()}
}
function fxThumbnails(parent,lookup=fxByStyle){
 for(const b of parent.querySelectorAll('[data-motif]'))fxStill(b.querySelector('canvas'),lookup[b.dataset.motif])
}
function fxEvents(c){
 const events={pickup:c.mode==='tap'?'点中目标':'拾取',damage:'受伤',win:'胜利',loss:'失败'}
 if(c.mode==='avoid')delete events.pickup
 return events
}

// Many clips have short Chinese labels (平瞄、左闪) and English tags.
// Keep related words local to action search so effect searches stay literal.
function matchesAction(text,word){
 if(text.includes(word))return true
 switch(word){
  case '瞄准':return /瞄|\baim/.test(text)
  case '闪避':case '闪躲':return /闪避|\bdodge\b/.test(text)
  case '走路':case '行走':return /行走|\bwalk/.test(text)
  case '跑步':case '奔跑':return /奔跑|\brun/.test(text)
  case '跳跃':return /起跳|腾空|\bjump/.test(text)
  case '出拳':return /刺拳|摆拳|勾拳|直拳|重拳|\bpunch/.test(text)
  default:return false
 }
}

// A separate native dialog keeps the home prompt and the editor undo stack intact.
function browseEffects(start='',insert=null,kind='vector',current=null,previewEvent=''){
 const media=[...mediaEntries().values()].map(mediaItem)
 const all=[...fxCatalog,...media],lookup=Object.fromEntries(all.map(m=>[m.style,m]))
 if(lookup[start]?.media)kind=lookup[start].media.kind
 const spatial=kind==='spatial'
 const kinds={vector:'矢量预设',...mediaKinds,...(insert?{}:{spatial:'3D 特效'})}
 const items=k=>k==='vector'?fxCatalog:media.filter(m=>m.media.kind===(k==='spatial'?'vfx':k))
 if(kind==='sprites'&&!items(kind).length&&items('motions').length)kind='motions'
 if(!spatial&&!items(kind).length)kind='vector'
 const isAction=()=>kind==='sprites'||kind==='motions'
 const dialog=document.createElement('dialog')
 dialog.className='motifBrowser'+(spatial?' spatialFx':'')
 dialog.setAttribute('aria-labelledby','motifHeading')
 const drafts=current?[current]:db.projects.filter(p=>(spatial?supportsSpatialFx:supportsEffects)(newest(p)))
 const prompts=spatial?sceneExamples.slice(2,4):[hints[2],hints[0],hints[1]]
 const localTemplates=current?[]:prompts.map(prompt=>({prompt,cfg:decode(prompt).cfg}))
 dialog.innerHTML=`<div class="motifTop"><h2 id="motifHeading">特效预设库</h2>
  <input type="search" aria-label="搜索特效" placeholder="搜刀剑、枪炮、修仙、角色技能…" maxlength="60">
  <button type="button" data-dismiss aria-label="关闭预设库">${icon('close',20)}</button></div>
  ${current?'':`<div class="mediaTabs" role="group" aria-label="素材类型">${Object.entries(kinds).filter(([k])=>items(k).length).map(([k,label])=>`<button type="button" data-kind="${k}">${label}<small>${k==='spatial'?Object.keys(spatialStyles).length:items(k).length}</small></button>`).join('')}</div>`}
  <div class="motifFilters" role="group" aria-label="特效分类"></div>
  <div class="motifBody"><section class="motifList"><div class="mediaNav"><div role="status"></div><div data-pages><button type="button" data-prev>上一页</button><span></span><button type="button" data-next>下一页</button></div></div><div class="motifGrid"></div></section>
  <section class="motifView" aria-label="特效预览">
   <div class="motifStage"><canvas width="760" height="416" aria-label="特效画面"></canvas>
    <button type="button" data-replay>${icon('play',14)}重播</button></div>
   <div class="motifInfo"><strong></strong><span></span></div><p data-tags></p>
   ${insert?`<p>${previewEvent?'替换「'+previewEvent+'」的预演效果。':'替换当前事件的图层，可撤销。'}点「应用到草稿」后才会保存。</p>`:`
    <label>用于<select data-draft aria-label="选择草稿" ${current?'disabled':''}>
     ${localTemplates.map(({cfg},i)=>opt('new'+i,'新建 · '+(spatial?sceneTitle(cfg):modeName(cfg)),'new0')).join('')}
     ${drafts.map((p,i)=>opt(String(i),esc(p.title)+' · '+modeName(newest(p))+' · v'+p.versions.length,'')).join('')}
    </select></label>
    <label>触发<select data-trigger aria-label="触发特效的事件"></select></label>
    ${spatial?spatialFxControls():'<p>适用于点选寻宝、飞行收集和极限躲避。特效只改变画面。</p>'}`}
   <button type="button" class="btn primary" data-use></button>
  </section></div><div class="error" role="alert"></div>`
 document.body.append(dialog)
 const find=s=>dialog.querySelector(s),grid=find('.motifGrid'),view=find('.motifView')
 const query=find('input'),draft=find('[data-draft]'),trigger=find('[data-trigger]'),use=find('[data-use]')
 const canvas=find('.motifStage canvas'),motion=matchMedia('(prefers-reduced-motion: reduce)')
 const fail=msg=>{find('[role=alert]').textContent=msg}
 const filters=find('.motifFilters'),pages=find('[data-pages]')
 let group='全部',actor='',form='',item=lookup[start]||items(kind)[0],handle,raf
 const scene=spatial?spatialFxEditor(dialog,fail,close,current):null
 const pageSize=24
 let page=kind==='vector'?0:Math.max(0,Math.floor(items(kind).indexOf(item)/pageSize))
 function categories(){
  const vector=kind==='vector'
  find('#motifHeading').textContent=vector?'特效预设库':kinds[kind]
  query.placeholder=vector?'搜刀剑、修仙、跑酷…':kind==='motions'?'搜钓鱼、施法、闪避…':kind==='sprites'?'搜挥锤、跳跃、受击…':'搜图集名称、标签、素材包…'
  query.setAttribute('aria-label',isAction()?'搜索动作':'搜索特效')
  filters.setAttribute('aria-label',isAction()?'动作筛选':'特效分类')
  view.setAttribute('aria-label',isAction()?'动作预览':'特效预览')
  canvas.setAttribute('aria-label',isAction()?'动作画面':'特效画面')
  trigger?.setAttribute('aria-label',isAction()?'触发动作的事件':'触发特效的事件')
  for(const b of dialog.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
  if(vector){
   filters.innerHTML=['全部',...fxGroups].map(key=>`<button type="button" data-group="${key}">${key}</button>`).join('')
   return
  }
  filters.innerHTML='<select aria-label="筛选素材包"></select>'+
   (isAction()?'<select aria-label="筛选角色"></select>':'')+
   (kind==='motions'?'<select aria-label="筛选动作类型"><option value="">全部类型</option><option value="animation">动画</option><option value="pose">定格</option></select>':'')+
   '<span>'+(kind==='motions'?'固定视角图集 · 用于 2D 事件反馈':'CC0 · 透明图集')+'</span>'
  const [packs,actors,forms]=filters.querySelectorAll('select')
  const options=items(kind)
  packs.add(new Option('全部素材包','全部'))
  for(const name of new Set(options.map(m=>m.group)))packs.add(new Option(name,name))
  function roles(){
   if(!actors)return
   actors.replaceChildren(new Option('全部角色',''))
   const names=new Set(options.filter(m=>group==='全部'||m.group===group).map(m=>m.actor))
   for(const name of names)actors.add(new Option(name,name))
   actors.value=actor=names.has(actor)?actor:''
  }
  roles()
  packs.onchange=()=>{group=packs.value;roles();page=0;refresh()}
  if(actors)actors.onchange=()=>{actor=actors.value;page=0;refresh()}
  if(forms)forms.onchange=()=>{form=forms.value;page=0;refresh()}
 }
 function stop(){
  scene?.stop()
  cancelAnimationFrame(raf)
  handle?.free();handle=null
 }
 function close(){
  stop()
  dialog.close()
  dialog.remove()
 }
 function play(animate){
  stop()
  canvas.dataset.asset=item.style
  if(item.media){
   const image=mediaImage(item.media)
   if(!image.naturalWidth){
    canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
    const pending=item
    image.decode().then(()=>{if(dialog.open&&item===pending&&!view.hidden)play(animate)},()=>fail('图集未能加载，请重新选择。'))
    return
   }
  }
  if(!animate){fxStill(canvas,item);return}
  handle=fxHandle(item)
  let last=performance.now()
  function tick(now){
   if(!dialog.open||document.hidden){stop();return}
   try{
    const frame=handle.frame(Math.max(0,now-last)/1000)
    last=now
    if(!frame){stop();fxStill(canvas,item);return}
    fxPaint(canvas,frame)
    raf=requestAnimationFrame(tick)
   }catch(err){stop();fail(err.message)}
  }
  raf=requestAnimationFrame(tick)
 }
 function select(next){
  item=next;fail('')
  for(const b of grid.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.motif===item.style))
  const p=item.layer.params
  view.style.setProperty('--ink',p.color||'#7fafef')
  find('.motifInfo strong').textContent=item.name
  find('.motifInfo span').textContent=item.group+' · '+p.durationMs/1000+' 秒'
  if(item.media)find('.motifInfo span').textContent+=item.pose?(item.actor?' · 定格':' · 单帧'):' · '+p.frames+' 帧'
  find('[data-tags]').textContent=item.tags.split(' ').slice(0,3).join(' · ')
  play(!motion.matches)
 }
 function refresh(){
  const action=isAction()
  const words=query.value.trim().toLowerCase().split(action?/[\s_]+/:/\s+/).filter(Boolean)
  const result=items(kind).filter(m=>{
   if(group!=='全部'&&m.group!==group||actor&&m.actor!==actor||form&&m.pose!==(form==='pose'))return false
   if(!words.length)return true
   const text=[m.name,m.group,m.tags,m.style].join(' ').toLowerCase()
   return words.every(w=>action?matchesAction(text,w):text.includes(w))
  })
  for(const b of dialog.querySelectorAll('[data-group]'))b.setAttribute('aria-pressed',String(b.dataset.group===group))
  find('[role=status]').textContent=isAction()?(actor||'全部角色')+' · '+result.length+' 项':group+' · '+result.length+' 款'
  const total=kind==='vector'?1:Math.ceil(result.length/pageSize)
  page=Math.max(0,Math.min(page,total-1))
  const visible=kind==='vector'?result:result.slice(page*pageSize,(page+1)*pageSize)
  pages.hidden=total<=1
  pages.querySelector('span').textContent=(page+1)+' / '+total
  find('[data-prev]').disabled=!page
  find('[data-next]').disabled=page+1>=total
  if(!scene)stop()
  view.hidden=!scene&&!result.length
  grid.innerHTML=result.length?visible.map(m=>fxCard(m,false,spatial)).join(''):
   spatial&&!items(kind).length?'<div class="motifEmpty">分享文件没有附带特效图集。请在完整版创作台中选用。</div>':
   '<div class="motifEmpty">没找到匹配的'+(isAction()?'动作':'特效')+'<button type="button" data-clear>清空筛选</button></div>'
  grid.scrollTop=0
  if(result.length){
   fxThumbnails(grid,lookup)
   if(scene)scene.mark()
   else select(visible.includes(item)?item:visible[0])
  }
 }
 function target(){
  return draft.value.startsWith('new')?localTemplates[+draft.value.slice(3)]:drafts[+draft.value]
 }
 function destination(){
  if(scene)return scene.open(target())
  if(insert){use.textContent=previewEvent?'带入「'+previewEvent+'」预演':'带入当前事件';return}
  const dest=target(),events=fxEvents(dest.cfg||newest(dest))
  trigger.innerHTML=options(events,trigger.value)
  use.textContent=dest.cfg?(isAction()?'用此动作新建草稿':'用此特效新建草稿'):'带入特效编辑器'
 }
 function apply(){
  if(view.hidden)return
  if(insert){close();insert(item);return}
  const layers=[copy(item.layer)]
  const dest=target(),event=trigger.value
  if(!dest.cfg&& !db.projects.includes(dest))return fail('草稿已变化，请重新打开预设库。')
  try{
   const effects=weft.normalizeEffects({schemaVersion:1,[event]:layers})
   if(dest.cfg){
    const saved=makeProject(dest.prompt,dest.cfg,null,'','已设置「'+item.name+'」'+(isAction()?'动作。':'特效。'),null,effects)
    if(!saved)return fail(storageIssue||'未能建立草稿，请重试。')
    close()
   }else{
    close()
    go('studio',dest.id)
    editEffects({event,layers})
   }
  }catch(err){fail(err.message)}
 }
 dialog.addEventListener('close',()=>{stop();dialog.remove()},{once:true})
 dialog.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.hasAttribute('data-dismiss'))return close()
  if(b.dataset.kind&&(b.dataset.kind==='spatial')!==spatial){
   close()
   return browseEffects('',null,b.dataset.kind)
  }
  if(scene&&b.dataset.motif)return scene.pick(b.dataset.motif)
  if(scene&&b.dataset.style)return scene.style(b.dataset.style)
  if(scene&&b.hasAttribute('data-replay'))return scene.play(true)
  if(scene&&b===use)return scene.apply()
  if(b.hasAttribute('data-prev')){page--;refresh()}
  if(b.hasAttribute('data-next')){page++;refresh()}
  if(b.dataset.kind||b.hasAttribute('data-clear')){
   kind=b.dataset.kind||kind;group='全部';actor=form='';page=0;query.value='';categories()
   if(!scene)destination()
   refresh()
   if(!b.dataset.kind)query.focus()
  }
  if(b.dataset.group){group=b.dataset.group;refresh()}
  if(b.dataset.motif)select(lookup[b.dataset.motif])
  if(b.hasAttribute('data-replay'))play(true)
  if(b===use)apply()
 }
 // Search inputs normally consume the first Escape to clear their text.
 query.onkeydown=e=>{
  if(e.key==='Escape'&&!e.isComposing){e.preventDefault();close()}
 }
 query.oninput=()=>{page=0;refresh()}
 categories()
 if(draft)draft.onchange=destination
 dialog.showModal()
 destination()
 refresh()
 grid.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
}

const supportsSpatialFx=c=>isSpatial(c)&&!c.behaviors
const spatialStyles={nova:'金色星爆',helix:'螺旋光柱',fountain:'浪花喷泉',orbit:'环绕星轨'}
function spatialFxControls(){
 return `<div class="spatialStyles" role="group" aria-label="3D 粒子轨迹">
  ${Object.entries(spatialStyles).map(([k,label])=>`<button type="button" data-style="${k}">${label}</button>`).join('')}
 </div><label class="spatialToggle"><input type="checkbox" data-toggle>启用当前特效</label>`
}

// Edits live in a private copy until Apply. Searching the atlas never changes either event.
function spatialFxEditor(dialog,fail,close,current){
 const find=s=>dialog.querySelector(s),canvas=find('.motifStage canvas'),ctx=canvas.getContext('2d')
 const trigger=find('[data-trigger]'),toggle=find('[data-toggle]'),use=find('[data-use]')
 const replay=find('[data-replay]'),motion=matchMedia('(prefers-reduced-motion: reduce)')
 const atlases=[...mediaEntries().values()].filter(m=>m.kind==='vfx')
 canvas.width=640;canvas.height=360
 let dest,revision,cfg,fx,choices,session,epoch=0,raf
 if(!atlases.length){
  toggle.disabled=true
  for(const b of dialog.querySelectorAll('[data-style]'))b.disabled=true
 }
 function stop(){
  epoch++
  cancelAnimationFrame(raf)
  session?.free()
  session=null
 }
 function mark(){
  const selected=fx[trigger.value]
  for(const b of dialog.querySelectorAll('[data-motif]'))b.setAttribute('aria-pressed',String(b.dataset.motif===selected?.asset))
  for(const b of dialog.querySelectorAll('[data-style]'))b.setAttribute('aria-pressed',String(b.dataset.style===selected?.style))
 }
 function unavailable(err){
  stop()
  replay.disabled=use.disabled=true
  delete canvas.dataset.asset
  ctx.clearRect(0,0,canvas.width,canvas.height)
  fail(err.message)
 }
 function play(animate){
  if(!session)return
  cancelAnimationFrame(raf)
  const event=trigger.value,{width,height}=canvas
  const paint=t=>{
   try{
    const rgba=fx[event]?session.previewEffect(event,t,!animate,width,height):session.pixels(width,height)
    ctx.putImageData(new ImageData(rgba,width,height),0,0)
   }catch(err){unavailable(err)}
  }
  if(!animate||!fx[event])return paint(.4)
  const start=performance.now()
  function tick(now){
   if(!dialog.open)return
   if(document.hidden||now-start>=1000){paint(.4);return}
   paint(Math.max(0,now-start)/1000)
   if(session)raf=requestAnimationFrame(tick)
  }
  tick(start)
 }
 async function update(){
  stop()
  const event=trigger.value,selected=fx[event],id=epoch
  mark()
  fail('')
  toggle.checked=!!selected
  find('.motifInfo strong').textContent=selected?spatialStyles[selected.style]:'当前特效已关闭'
  find('.motifInfo span').textContent=selected?mediaEntries().get(selected.asset)?.name||'图集缺失':''
  find('[data-tags]').textContent=atlases.length?'选择图集和粒子轨迹，分别设置两个事件。每次播放 1 秒。':'请在完整版创作台中选用特效。'
  canvas.setAttribute('aria-label',trigger.selectedOptions[0].text+' · '+find('.motifInfo strong').textContent)
  replay.disabled=use.disabled=true
  delete canvas.dataset.asset
  ctx.clearRect(0,0,canvas.width,canvas.height)
  let pending
  try{
   const candidate={...cfg,fx3d:copy(fx)}
   pending=weft.spatial(candidate,spatialAssets())
   await loadSpatialEffects(pending,candidate)
   if(id!==epoch||!dialog.open)return
   session=pending;pending=null
   play(!motion.matches)
   if(!session)return
   canvas.dataset.asset=selected?.asset||''
   replay.disabled=!selected
   use.disabled=!atlases.length
  }catch(err){
   if(id===epoch)unavailable(err)
  }finally{pending?.free()}
 }
 function open(target){
  dest=target
  revision=dest.versions?.[0]
  cfg=revision?.cfg||dest.cfg
  const defaults=spatialDefaults(cfg)
  // Legacy drafts have no active effects. Defaults are suggestions for re-enabling one event.
  fx=copy(cfg.fx3d||{version:defaults.version})
  choices=copy({...defaults,...fx})
  for(const event of ['interact','unlock']){
   if(!mediaEntries().has(choices[event].asset)&&atlases.length)choices[event].asset=atlases[0].id
  }
  const labels=sceneExit(cfg).kind==='boat'?{interact:'点亮灯塔',unlock:'救援船出现'}:{interact:'拾取钥匙',unlock:'开启大门'}
  trigger.innerHTML=options(labels,trigger.value)
  use.textContent=revision?'应用到草稿':'用此特效新建草稿'
  update()
 }
 function configure(patch){
  const event=trigger.value
  fx[event]=choices[event]={...choices[event],...patch}
  update()
 }
 toggle.onchange=()=>{
  if(toggle.checked)return configure({})
  delete fx[trigger.value]
  update()
 }
 trigger.onchange=update
 function apply(){
  const next={...cfg,fx3d:copy(fx)}
  const summary=[...trigger.options].map(o=>o.text+' · '+(spatialStyles[fx[o.value]?.style]||'已关闭')).join('，')+'。'
  if(!revision){
   makeProject(dest.prompt,next,null,'',summary)
   if(screen==='studio')close()
   else fail(storageIssue||'未能建立草稿，请重试。')
   return
  }
  if(!db.projects.includes(dest)||dest.versions[0]!==revision||current&&project()!==current)return fail(staleMessage)
  // Re-enabling an event can change key order without changing either binding.
  const unchanged=['interact','unlock'].every(key=>
   cfg.fx3d?.[key]?.style===fx[key]?.style&&cfg.fx3d?.[key]?.asset===fx[key]?.asset)
  if(unchanged)return fail('这组特效已在使用中。')
  if(!current)go('studio',dest.id)
  if(change('调整 3D 特效',next,summary,'',revision.ui,'effects'))close()
  else fail('未能应用，请检查当前版本和待保存的修改。')
 }
 return {stop,open,mark,play,apply,pick:asset=>configure({asset}),style:style=>configure({style})}
}
