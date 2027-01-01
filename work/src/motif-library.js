// Read the same versioned Rust entries as the studio assistant and desktop.
// Gallery graphics have a single editable layer and work with any supported event.
const fxCatalog=weft.effectCatalog(defaults).filter(p=>p.group).map(({id,version,name,group,description,layers:[layer]})=>({
 id,version,name,group,tags:description,style:layer.params.style,layer
}))
const fxGroups=[...new Set(fxCatalog.map(item=>item.group))]
const fxByStyle=Object.fromEntries(fxCatalog.map(item=>[item.style,item]))
function fxCard(item,home=false){
 const {style,name,group,layer:{params}}=item
 return `<button type="button" ${home?'data-a="fxBrowse" data-id="'+style+'"':''} data-motif="${style}" class="motifCard" style="--ink:${params.color}" aria-label="${name}，${group}">
  <canvas aria-hidden="true" width="384" height="208"></canvas>
  <span><b>${name}</b><small>${home?group:(params.durationMs/1000)+' 秒'}</small></span></button>`
}
function fxShelf(){
 const picks=['crosscut','flight','railgun','taiji','roar','revive']
 return `<section class="wrap motifShelf" aria-labelledby="motifTitle">
  <div class="sectionHead"><h2 id="motifTitle">特效预设库</h2>${btn('fxBrowse','查看全部 '+fxCatalog.length+' 款'+icon('right',16),'more')}</div>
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
 const handle=fxHandle(item)
 try{
  // Advance in bounded steps, just as the WASM preview clock requires.
  let ms=item.layer.params.durationMs*.4,frame
  while(ms>0){frame=handle.frame(Math.min(ms,50)/1000);ms-=50}
  fxPaint(canvas,frame)
 }finally{handle.free()}
}
function fxThumbnails(parent){
 for(const b of parent.querySelectorAll('[data-motif]'))fxStill(b.querySelector('canvas'),fxByStyle[b.dataset.motif])
}
function fxEvents(c){
 const events={pickup:c.mode==='tap'?'点中目标':'拾取',damage:'受伤',win:'胜利',loss:'失败'}
 if(c.mode==='avoid')delete events.pickup
 return events
}

// A separate native dialog keeps the home prompt and the editor undo stack intact.
function browseEffects(start='',insert=null,previewEvent=''){
 const dialog=document.createElement('dialog')
 dialog.className='motifBrowser'
 dialog.setAttribute('aria-labelledby','motifHeading')
 const drafts=db.projects.filter(p=>supportsEffects(newest(p)))
 const localTemplates=[2,0,1].map(i=>({prompt:hints[i],cfg:decode(hints[i]).cfg}))
 dialog.innerHTML=`<div class="motifTop"><h2 id="motifHeading">特效预设库</h2>
  <input type="search" aria-label="搜索特效" placeholder="搜刀剑、枪炮、修仙、角色技能…" maxlength="60">
  <button type="button" data-dismiss aria-label="关闭预设库">${icon('close',20)}</button></div>
  <div class="motifFilters" role="group" aria-label="特效分类">${['全部',...fxGroups].map(key=>`<button type="button" data-group="${key}">${key}</button>`).join('')}</div>
  <div class="motifBody"><section class="motifList"><div role="status"></div><div class="motifGrid"></div></section>
  <section class="motifView" aria-label="特效预览">
   <div class="motifStage"><canvas width="760" height="416" aria-label="特效画面"></canvas>
    <button type="button" data-replay>${icon('play',14)}重播</button></div>
   <div class="motifInfo"><strong></strong><span></span></div><p data-tags></p>
   ${insert?`<p>${previewEvent?'替换「'+previewEvent+'」的预演效果。':'替换当前事件的图层，可撤销。'}点「应用到草稿」后才会保存。</p>`:`
    <label>用于<select data-draft aria-label="选择草稿">
     ${localTemplates.map(({cfg},i)=>opt('new'+i,'新建 · '+modeName(cfg),'new0')).join('')}
     ${drafts.map((p,i)=>opt(String(i),esc(p.title)+' · '+modeName(newest(p))+' · v'+p.versions.length,'')).join('')}
    </select></label>
    <label>触发<select data-trigger aria-label="触发特效的事件"></select></label>
    <p>适用于点选寻宝、飞行收集和极限躲避。特效只改变画面。</p>`}
   <button type="button" class="btn primary" data-use></button>
  </section></div><div class="error" role="alert"></div>`
 document.body.append(dialog)
 const find=s=>dialog.querySelector(s),grid=find('.motifGrid'),view=find('.motifView')
 const query=find('input'),draft=find('[data-draft]'),trigger=find('[data-trigger]'),use=find('[data-use]')
 const canvas=find('.motifStage canvas'),motion=matchMedia('(prefers-reduced-motion: reduce)')
 const fail=msg=>{find('[role=alert]').textContent=msg}
 let group='全部',item=fxByStyle[start]||fxCatalog[0],handle,raf
 function stop(){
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
  view.style.setProperty('--ink',p.color)
  find('.motifInfo strong').textContent=item.name
  find('.motifInfo span').textContent=item.group+' · '+p.durationMs/1000+' 秒'
  find('[data-tags]').textContent=item.tags.split(' ').slice(0,3).join(' · ')
  play(!motion.matches)
 }
 function refresh(){
  const words=query.value.trim().toLowerCase().split(/\s+/)
  const result=fxCatalog.filter(m=>(group==='全部'||m.group===group)&&
   words.every(w=>[m.name,m.group,m.tags,m.style].join(' ').toLowerCase().includes(w)))
  for(const b of dialog.querySelectorAll('[data-group]'))b.setAttribute('aria-pressed',String(b.dataset.group===group))
  find('[role=status]').textContent=group+' · '+result.length+' 款'
  stop()
  view.hidden=!result.length
  grid.innerHTML=result.length?result.map(m=>fxCard(m)).join(''):'<div class="motifEmpty">没找到匹配的特效<button type="button" data-clear>清空筛选</button></div>'
  grid.scrollTop=0
  if(result.length){
   fxThumbnails(grid)
   select(result.includes(item)?item:result[0])
  }
 }
 function target(){
  return draft.value.startsWith('new')?localTemplates[+draft.value.slice(3)]:drafts[+draft.value]
 }
 function destination(){
  if(insert){use.textContent=previewEvent?'带入「'+previewEvent+'」预演':'带入当前事件';return}
  const dest=target(),events=fxEvents(dest.cfg||newest(dest))
  trigger.innerHTML=options(events,trigger.value)
  use.textContent=dest.cfg?'用此特效新建草稿':'带入特效编辑器'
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
    const saved=makeProject(dest.prompt,dest.cfg,null,'','已设置「'+item.name+'」特效。',null,effects)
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
  if(b.hasAttribute('data-clear')){group='全部';query.value='';refresh();query.focus()}
  if(b.dataset.group){group=b.dataset.group;refresh()}
  if(b.dataset.motif)select(fxByStyle[b.dataset.motif])
  if(b.hasAttribute('data-replay'))play(true)
  if(b===use)apply()
 }
 // Search inputs normally consume the first Escape to clear their text.
 query.onkeydown=e=>{
  if(e.key==='Escape'&&!e.isComposing){e.preventDefault();close()}
 }
 query.oninput=refresh
 if(draft)draft.onchange=destination
 dialog.showModal()
 destination()
 refresh()
 grid.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
}
