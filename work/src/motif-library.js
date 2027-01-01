// The catalog is a set of editable v1 layers, not a second animation player.
// Names and search terms stay in the editor. Only the chosen layers enter a revision.
const fxGroups=['武器攻击','飞行修仙','任务探索','元素魔法','战斗状态','移动竞速','场景天气','奖励反馈']
const fxCatalog=[
 ['slash','弧月刀光',0,'动作 武侠 刀剑 近战 斩击','ff553e','ffcb72',460],
 ['wave','破空剑气',0,'动作 武侠 长剑 剑刃 连斩','557dff','8bfaff',560],
 ['spear','龙胆枪突',0,'动作 三国 长枪 枪刺 突刺','ea325b','ffc48b',430],
 ['muzzle','枪口焰火',0,'射击 枪械 手枪 步枪 开火 枪炮 FPS','ff6922','ffe269',320],
 ['cannon','重炮轰击',0,'射击 火炮 大炮 爆炸 坦克 塔防','fa4317','ffce52',780],
 ['arrow','风行连箭',0,'弓箭 射击 齐射 塔防','25cc94','b0ffef',620],
 ['flight','御剑飞行',1,'仙侠 修真 飞剑 拖尾 角色 人物 技能','22bfa9','b0fff5',1050],
 ['wings','灵翼展翅',1,'角色 飞行 翅膀 天使 变身 人物 技能','7892ff','f5e2ff',1080],
 ['lotus','莲华绽放',1,'仙侠 修炼 突破 灵气 莲花 人物 技能','ec4ca2','ffd2ea',1250],
 ['swords','万剑归宗',1,'仙侠 剑阵 飞剑 法阵 大招 技能','4789ff','9ef8ff',1320],
 ['tribulation','渡劫天雷',1,'仙侠 修真 雷劫 突破 技能','9253ff','efc9ff',840],
 ['quest','接取任务',2,'角色扮演 RPG 冒险 感叹号 NPC 提示','ef941f','fff182',1060],
 ['target','目标锁定',2,'射击 准星 瞄准 追踪 塔防','ff345d','ffaea2',760],
 ['guide','寻路指引',2,'冒险 解谜 地图 导航 路径 路标','08c994','c4ffe8',1500],
 ['portal','传送入口',2,'冒险 解谜 传送门 空间 穿越','874afe','e6a8ff',1290],
 ['complete','任务完成',2,'冒险 解谜 通关 成功 打勾','18ba97','bbffe7',1100],
 ['fire','烈焰火球',3,'法师 火焰 火系 魔幻 塔防 技能','fc431c','ffe062',710],
 ['frost','冰晶冻结',3,'法师 冰霜 减速 控制 塔防 技能','289dff','b7faff',930],
 ['bolt','连锁闪电',3,'法师 雷电 电击 塔防 技能','9060ff','d3d7ff',550],
 ['wind','旋风升腾',3,'法师 风系 龙卷风 击飞 技能','13c0aa','b7ffe3',1150],
 ['tide','潮汐拍岸',3,'法师 海洋 水系 浪花 水花 技能','188bff','80f5ff',1060],
 ['shield','护盾格挡',4,'角色 防御 无敌 护甲 坦克 动作','3884ff','b6ebff',820],
 ['heal','治疗回春',4,'角色 生命 回复 加血 治愈 辅助 RPG','12c77b','acffc0',1150],
 ['poison','中毒侵蚀',4,'角色 伤害 持续 掉血 负面 RPG','a448ef','e6baff',1170],
 ['critical','暴击命中',4,'格斗 受伤 伤害 打击 火花 动作','ff3e42','ffb849',420],
 ['stun','眩晕星环',4,'角色 控制 击晕 格斗 星星','f08816','fff194',1280],
 ['dash','疾风冲刺',5,'跑酷 闪避 位移 加速 残影 动作','426aff','8cedff',500],
 ['boost','氮气喷射',5,'赛车 加速 推进 喷焰 飞行 科幻','9f4afa','5cf7ff',720],
 ['jump','二段跳跃',5,'平台 横版 跑酷 起跳 弹射','0cb199','a6ffdf',600],
 ['land','落地冲击',5,'平台 横版 跑酷 震地 冲击波','db7130','ffe9b4',570],
 ['snow','初雪飘落',6,'休闲 生存 模拟经营 冬天 雪花 下雪','5293ff','d6f8ff',2160],
 ['rain','斜风细雨',6,'生存 模拟经营 下雨 雨滴','328cff','89e5ff',1680],
 ['petals','落樱纷飞',6,'休闲 养成 模拟经营 春天 花瓣 樱花','ef5495','ffd5ec',2200],
 ['fireflies','林间萤光',6,'冒险 休闲 治愈 森林 夜晚 萤火虫','64d942','fcff89',2200],
 ['meteor','流星雨',6,'太空 星空 飞行 科幻 冒险 陨石','717bff','b2f7ff',1760],
 ['coin','金币拾取',7,'收集 经营 跑酷 金钱 掉落 道具','ef9115','fff193',830],
 ['chest','宝箱开启',7,'冒险 抽卡 开箱 掉落 装备','e48116','fff390',1250],
 ['level','等级提升',7,'角色 升级 养成 经验 RPG','47a4ff','ffe674',1010],
 ['match','宝石消除',7,'益智 休闲 三消 连击 合成 配对','db4ca5','ffe1fb',650],
 ['firework','庆典烟花',7,'胜利 结算 通关 庆祝 成就 派对','f34e91','ffde78',1350]
].map(([style,name,group,tags,color,accent,durationMs])=>({
 style,name,group:fxGroups[group],tags,
 layer:{id:'fx-'+style,version:1,preset:'motif',delayMs:0,
  params:{style,color:'#'+color,accent:'#'+accent,radiusPx:136,durationMs}}
}))
const fxByStyle=Object.fromEntries(fxCatalog.map(item=>[item.style,item]))
function fxCard(item,home=false){
 const {style,name,group,layer:{params}}=item
 return `<button type="button" ${home?'data-a="fxBrowse" data-id="'+style+'"':''} data-motif="${style}" class="motifCard" style="--ink:${params.color||'#7fafef'}" aria-label="${esc(name)}，${esc(group)}">
  <canvas aria-hidden="true" width="384" height="208"></canvas>
  <span><b>${esc(name)}</b><small>${home?group:(params.durationMs/1000)+' 秒'}</small></span></button>`
}
function fxShelf(){
 const picks=['slash','flight','cannon','lotus','frost','coin']
 return `<section class="wrap motifShelf" aria-labelledby="motifTitle">
  <div class="sectionHead"><h2 id="motifTitle">特效预设库</h2><div class="mediaLinks">${btn('fxBrowse','矢量预设 '+fxCatalog.length,'more')}${btn('mediaBrowse','图集特效','more','vfx')}${btn('mediaBrowse','动作库'+icon('right',16),'more','sprites')}</div></div>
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

// A separate native dialog keeps the home prompt and the editor undo stack intact.
function browseEffects(start='',insert=null,kind='vector'){
 const media=[...mediaEntries().values()].map(mediaItem)
 const all=[...fxCatalog,...media],lookup=Object.fromEntries(all.map(m=>[m.style,m]))
 if(lookup[start]?.media)kind=lookup[start].media.kind
 const kinds={vector:'矢量预设',...mediaKinds}
 const items=k=>k==='vector'?fxCatalog:media.filter(m=>m.media.kind===k)
 if(!items(kind).length)kind='vector'
 const dialog=document.createElement('dialog')
 dialog.className='motifBrowser'
 dialog.setAttribute('aria-labelledby','motifHeading')
 const drafts=db.projects.filter(p=>supportsEffects(newest(p)))
 const localTemplates=[2,0,1].map(i=>({prompt:hints[i],cfg:decode(hints[i]).cfg}))
 dialog.innerHTML=`<div class="motifTop"><h2 id="motifHeading">特效预设库</h2>
  <input type="search" aria-label="搜索特效" placeholder="搜刀剑、修仙、跑酷…" maxlength="60">
  <button type="button" data-dismiss aria-label="关闭预设库">${icon('close',20)}</button></div>
  <div class="mediaTabs" role="group" aria-label="素材类型">${Object.entries(kinds).filter(([k])=>items(k).length).map(([k,label])=>`<button type="button" data-kind="${k}">${label}<small>${items(k).length}</small></button>`).join('')}</div>
  <div class="motifFilters" role="group" aria-label="特效分类"></div>
  <div class="motifBody"><section class="motifList"><div class="mediaNav"><div role="status"></div><div data-pages><button type="button" data-prev>上一页</button><span></span><button type="button" data-next>下一页</button></div></div><div class="motifGrid"></div></section>
  <section class="motifView" aria-label="特效预览">
   <div class="motifStage"><canvas width="760" height="416" aria-label="特效画面"></canvas>
    <button type="button" data-replay>${icon('play',14)}重播</button></div>
   <div class="motifInfo"><strong></strong><span></span></div><p data-tags></p>
   ${insert?'<p>替换当前事件的图层，可撤销。点「应用到草稿」后才会保存。</p>':`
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
 const filters=find('.motifFilters'),pages=find('[data-pages]')
 let group='全部',item=lookup[start]||items(kind)[0],handle,raf
 const pageSize=24
 let page=kind==='vector'?0:Math.max(0,Math.floor(items(kind).indexOf(item)/pageSize))
 function categories(){
  const vector=kind==='vector'
  find('#motifHeading').textContent=vector?'特效预设库':kinds[kind]
  query.placeholder=vector?'搜刀剑、修仙、跑酷…':'搜索名称、动作、素材包…'
  for(const b of dialog.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
  const groups=vector?fxGroups:[...new Set(items(kind).map(m=>m.group))]
  filters.innerHTML=vector?['全部',...groups].map(key=>`<button type="button" data-group="${key}">${key}</button>`).join(''):
    '<select aria-label="筛选素材包">'+['全部',...groups].map(key=>opt(key,key==='全部'?'全部素材包':esc(key),group)).join('')+'</select><span>'+(kind==='motions'?'固定视角图集 · 用于 2D 事件反馈':'CC0 · 透明图集')+'</span>'
  const selectPack=filters.querySelector('select')
  if(selectPack)selectPack.onchange=()=>{group=selectPack.value;page=0;refresh()}
 }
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
  if(item.media)find('.motifInfo span').textContent+=item.media.frames===1?' · 单帧':' · '+p.frames+' 帧'
  find('[data-tags]').textContent=item.tags.split(' ').slice(0,3).join(' · ')
  play(!motion.matches)
 }
 function refresh(){
  const words=query.value.trim().toLowerCase().split(/\s+/)
  const result=items(kind).filter(m=>(group==='全部'||m.group===group)&&
   words.every(w=>[m.name,m.group,m.tags,m.style].join(' ').toLowerCase().includes(w)))
  for(const b of dialog.querySelectorAll('[data-group]'))b.setAttribute('aria-pressed',String(b.dataset.group===group))
  find('[role=status]').textContent=group+' · '+result.length+' 款'
  const total=kind==='vector'?1:Math.ceil(result.length/pageSize)
  page=Math.max(0,Math.min(page,total-1))
  const visible=kind==='vector'?result:result.slice(page*pageSize,(page+1)*pageSize)
  pages.hidden=total<=1
  pages.querySelector('span').textContent=(page+1)+' / '+total
  find('[data-prev]').disabled=!page
  find('[data-next]').disabled=page+1>=total
  stop()
  view.hidden=!result.length
  grid.innerHTML=result.length?visible.map(m=>fxCard(m)).join(''):'<div class="motifEmpty">没找到匹配的特效<button type="button" data-clear>清空筛选</button></div>'
  grid.scrollTop=0
  if(result.length){
   fxThumbnails(grid,lookup)
   select(visible.includes(item)?item:visible[0])
  }
 }
 function target(){
  return draft.value.startsWith('new')?localTemplates[+draft.value.slice(3)]:drafts[+draft.value]
 }
 function destination(){
  if(insert){use.textContent='带入当前事件';return}
  const dest=target(),events=fxEvents(dest.cfg||newest(dest))
  trigger.innerHTML=options(events,trigger.value)
  use.textContent=dest.cfg?'用此特效新建草稿':'带入特效编辑器'
 }
 function apply(){
  if(view.hidden)return
  const layers=[copy(item.layer)]
  if(insert){close();insert(layers);return}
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
  if(b.hasAttribute('data-prev')){page--;refresh()}
  if(b.hasAttribute('data-next')){page++;refresh()}
  if(b.dataset.kind||b.hasAttribute('data-clear')){
   kind=b.dataset.kind||kind;group='全部';page=0;query.value='';categories();refresh()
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
