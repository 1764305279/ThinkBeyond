// The workshop edits a candidate. Geometry, behavior validation and simulation stay in Rust.
function workshopGoal(cfg) {
 const b=cfg.behaviors
 const win=b.events.find(ev=>ev.trigger.trigger==='interact'&&ev.actions.some(a=>a.action==='win'))
 return {target:win?.trigger.entity||cfg.entities.at(-1).id,value:b.counters[0]?.target||1}
}
function workshopInfo(c) {
 const b=c.behaviors, names={keys:'钥匙',beacons:'灯塔'}
 const keys=b.counters.find(k=>k.id==='keys'),lights=b.counters.find(k=>k.id==='beacons')
 const timer=b.timers.find(k=>k.id==='rescue')
 if(keys&&lights&&timer&&['door','battery','boat'].every(id=>c.entities.some(e=>e.id===id))){
  return c.time+' 秒内集齐 '+keys.target+' 把钥匙开门，取电池后 '+timer.duration+' 秒内点亮 '+lights.target+' 座灯塔并登船'
 }
 return [c.time+' 秒',...b.counters.map(k=>(Object.hasOwn(names,k.id)?names[k.id]:k.id)+' × '+k.target),
  ...b.timers.map(k=>k.id+' 计时 '+k.duration+' 秒')].join(' · ')
}
function workshopProgress(c,state) {
 const b=state.behaviors
 if(!b)return '准备中'
 const values=c.behaviors.counters.map((k,i)=>(['①','②','③'][i]||'')+(b.counters[k.id]||0)+'/'+k.target)
 const timers=Object.values(b.timers).filter(t=>t>0).map(t=>Math.ceil(t/60)+'s')
 return [...values.slice(0,2),...timers.slice(0,1)].join(' · ')||'进行中'
}
function openWorkshop(original,apply,selection=0) {
 const assets=spatialAssets(), data=JSON.parse($('#kitData')?.textContent||'{}')
 const key='thinkbeyond.prefabs.v1', history=[], future=[]
 let c=copy(original), tab='物体', index=selection, eventIndex=0, valid=false
 let displayedPrefabs=[]
 const entries=()=>{try{const items=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(items)?items.filter(p=>p?.version===1&&typeof p.name==='string'&&p.object?.id&&Array.isArray(p.events)).slice(0,20):[]}catch{return []}}
 const label=id=>({keys:'钥匙',beacons:'灯塔',power:'供电',rescue:'登船',battery:'电池',west:'西塔',east:'东塔',door:'仓库门',boat:'救援船'}[id]||id)
 const available=['key','beacon','door','boat'].filter(id=>assets[id+'-v1'])
 const actions={set_entity_enabled:'允许交互',set_entity_visible:'显示物体',set_entity_active:'激活物体',increment_counter:'增加计数',set_variable:'变量赋值',start_timer:'启动计时',stop_timer:'停止计时',win:'胜利',lose:'失败'}
 const triggers={interact:'与物体交互',start:'开局',counter_reached:'计数达标',timer_elapsed:'计时结束',variable_changed:'变量改变'}
 const conditions={always:'始终成立',counter_at_least:'计数至少',variable_equals:'变量等于',entity_active:'物体已激活',entity_enabled:'允许交互',timer_running:'正在计时'}
 const fields={interact:['entity'],counter_reached:['counter'],timer_elapsed:['timer'],variable_changed:['variable'],counter_at_least:['counter','value'],variable_equals:['variable','value'],entity_active:['entity'],entity_enabled:['entity'],timer_running:['timer'],set_entity_enabled:['entity','enabled'],set_entity_visible:['entity','visible'],set_entity_active:['entity','active'],increment_counter:['counter','amount'],set_variable:['variable','value'],start_timer:['timer'],stop_timer:['timer']}
 const groups={counter:'counters',timer:'timers',variable:'variables'}
 const labels={entity:'对象',counter:'计数器',timer:'计时器',variable:'变量',value:'值',amount:'增量',enabled:'允许',active:'激活',visible:'显示'}
 const registry={trigger:triggers,condition:conditions,action:actions}
 const tabs=['物体','事件','状态','预制件','资源']
 modal('场景工坊','<div id="kit"><div class="kitView"><canvas width="480" height="270" aria-label="Rust 场景预览"></canvas><div id="kitStatus" role="status"></div><div id="kitHistory"></div></div><section><nav></nav><div id="kitFields"></div></section></div><div class="kitFooter"><span id="kitTip" role="alert"></span><button type="button" id="kitApply" class="btn primary">应用到草稿</button></div>')
 const root=$('#kit'), panel=$('#kitFields'), tip=$('#kitTip'), canvas=root.querySelector('canvas'), status=$('#kitStatus')
 const ids=type=>type==='entity'?c.entities.map(o=>o.id):c.behaviors[groups[type]].map(o=>o.id)
 const dictionary=values=>Object.fromEntries(values.map(a=>[a,a]))
 const btn=(name,title,sel=false)=>'<button type="button" data-kit="'+esc(name)+'" class="btn'+(sel?' primary':'')+'">'+esc(title)+'</button>'
 const select=(field,title,value,opts)=>'<label>'+esc(title)+'<select data-k="'+field+'">'+Object.entries(opts).map(([k,v])=>'<option value="'+esc(k)+'"'+(String(value)===k?' selected':'')+'>'+esc(String(v))+'</option>').join('')+'</select></label>'
 const num=(k,title,v)=>'<label>'+title+'<input type="number" step="1" required data-k="'+k+'" value="'+esc(String(v))+'"></label>'
 const bool=(k,title,v)=>'<label class="kitCheck"><input type="checkbox" data-k="'+k+'" '+(v?'checked':'')+'>'+title+'</label>'
 const obj=()=>c.entities[index], current=()=>c.behaviors.events[eventIndex]
 const unique=(names,prefix)=>{let i=1;while(names.includes(prefix+i))i++;return prefix+i}
 function changeDraft(fn){
  const before=copy(c)
  let message
  try{message=fn()}catch(e){c=before;render();tip.textContent=e.message;return}
  if(JSON.stringify(before)!==JSON.stringify(c)){history.push(before);if(history.length>60)history.shift();future.length=0}
  render()
  if(valid&&message)tip.textContent=message
 }
 function preview(){
  let session
  valid=false
  try{
   const problem=weft.validate(c)
   if(problem)throw Error(problem)
   session=weft.spatial(c,assets)
   const bytes=session.pixels(canvas.width,canvas.height)
   canvas.getContext('2d').putImageData(new ImageData(bytes,canvas.width,canvas.height),0,0)
   valid=true
   status.textContent=c.entities.length+' 个物体 · '+(c.behaviors?.events.length||c.rules.length)+' 条规则 · 校验通过'
  }catch(e){
   status.textContent='预览保留上次有效画面'
   tip.textContent=e.message
  }finally{session?.free();$('#kitApply').disabled=!valid}
 }
 function card(o,kind,prefix,remove){
  const name=o[kind]
  let body=select(prefix+'.'+kind,'类型',name,registry[kind])
  for(const f of fields[name]||[]){
   const path=prefix+'.'+f
   if(f==='entity'||f in groups)body+=select(path,labels[f],o[f],dictionary(ids(f)))
   else if(['enabled','visible','active'].includes(f))body+=bool(path,labels[f],o[f])
   else body+=num(path,labels[f],o[f])
  }
  return '<div class="kitCard">'+body+(remove?btn(remove,'移除'):'')+'</div>'
 }
 function eventPanel(){
  const b=c.behaviors,e=current()
  const menu=select('eventIndex','编辑事件',eventIndex,Object.fromEntries(b.events.map((v,i)=>[i,v.id])))+btn('event+','新建事件')+btn('event-','删除事件')
  if(!e)return menu
  return menu+'<h4>当</h4>'+card(e.trigger,'trigger','trigger')+
   '<h4>满足全部条件</h4>'+e.conditions.map((v,i)=>card(v,'condition','conditions.'+i,'conditions-'+i)).join('')+btn('condition+','添加条件')+
   '<h4>按顺序执行</h4>'+e.actions.map((v,i)=>card(v,'action','actions.'+i,'actions-'+i)).join('')+btn('action+','添加动作')
 }
 function statePanel(){
  return num('time','整局时限（秒）',c.time)+'<p>修改目标时，数值等于原目标的同一计数器条件会一起更新。可在事件中单独调整。</p>'+Object.entries(groups).map(([type,group])=>'<h4>'+labels[type]+'</h4>'+
    c.behaviors[group].map((s,i)=>'<div class="kitCard"><strong>'+esc(String(label(s.id)))+' · '+esc(s.id)+'</strong>'+
    ['value','target','duration'].filter(f=>f in s).map(f=>num('state.'+group+'.'+i+'.'+f,({value:'初始值',target:'目标',duration:'时长（秒）'})[f],s[f])).join('')+btn(group+'-'+i,'移除')+'</div>').join('')+btn(group+'+','添加'+labels[type])).join('')
 }
 function properties(){
  const o=obj(), a=o.components||{}, shape=a.collider
  return select('index','场景对象',index,Object.fromEntries(c.entities.map((v,i)=>[i,(v.components?.parent?'↳ ':'')+v.id+' · '+sceneNames[v.kind]])))+
   select('parent','跟随父级平移',a.parent||'',{'':'世界坐标',...dictionary(c.entities.filter(v=>v!==o).map(v=>v.id))})+
   '<div class="kitCard">'+num('x','横向 X（分米）',o.x)+num('z','纵向 Z（分米）',o.z)+num('yaw','朝向（度）',a.yaw??0)+num('scale','缩放（%）',a.scale??100)+
   select('model','模型',o.model.id,Object.fromEntries(available.map(id=>[id,sceneNames[id]])))+num('reach','交互距离（分米）',a.reach??'')+'</div>'+
   bool('visible','开局显示',o.visible)+bool('enabled','允许交互',o.enabled)+
   '<h4>碰撞与触发</h4>'+select('shape','碰撞体',shape?.shape||'',{'':'默认',circle:'圆形',box:'矩形'})+
   (shape?'<div class="kitCard">'+(shape.shape==='circle'?num('radius','半径（分米）',shape.radius):num('halfX','半宽（分米）',shape.halfX)+num('halfZ','半深（分米）',shape.halfZ))+
    bool('solid','阻挡移动',shape.solid)+bool('opaque','遮挡视线',shape.opaque)+bool('sensor','进入时交互',a.sensor)+'</div>':'')+
   '<p>子物体坐标相对父级。交互距离留空为默认值，可填 5 至 40 分米。激活后解除阻挡和遮挡。进入触发与阻挡移动互斥。</p>'+btn('reset','移除附加组件')+(c.behaviors?btn('remove','删除物体'):'')
 }
 function render(){
  tip.textContent=''
  index=Math.min(Math.max(index,0),c.entities.length-1)
  eventIndex=Math.max(0,Math.min(eventIndex,(c.behaviors?.events.length||0)-1))
  root.querySelector('nav').innerHTML=tabs.filter(t=>c.behaviors||!['事件','状态'].includes(t)).map(t=>btn(t,t,t===tab)).join('')
  $('#kitHistory').innerHTML=btn('undo','撤销')+btn('redo','重做')
  root.querySelector('[data-kit=undo]').disabled=!history.length
  root.querySelector('[data-kit=redo]').disabled=!future.length
  if(tab==='物体')panel.innerHTML=properties()
  if(tab==='物体')panel.querySelector('[data-k=reach]').required=false
  if(tab==='状态')panel.innerHTML=statePanel()
  if(tab==='事件')panel.innerHTML=eventPanel()
  if(tab==='预制件'){
   displayedPrefabs=entries()
   panel.innerHTML='<p>将 '+esc(obj().id)+' 的模型、组件和交互事件保存在本机。放置时生成新编号，复用当前场景的计数器和变量。</p>'+
    '<label>名称<input id="kitName" maxlength="32" value="'+esc(obj().id)+'"></label>'+btn('save','保存为预制件')+displayedPrefabs.map((p,i)=>'<div class="kitCard"><strong>'+esc(p.name)+'</strong>'+btn('place-'+i,'放置副本')+btn('forget-'+i,'移除')+'</div>').join('')+
    (c.behaviors?'':'<p>请在多步关卡中放置预制件。</p>')
  }
  if(tab==='资源')panel.innerHTML='<p>按场景引用去重，应用前用 Rust 核对版本、文件内容与几何。</p>'+[...modelRefs(c).keys()].map(name=>{
   const size=assets[name]?Math.round(atob(assets[name]).length/1024)+' KiB':'缺失'
   return '<div class="kitCard"><b>'+esc(name)+'</b> '+size+' · '+esc(data.catalog?.[name]?.license||'随场景提供')+'</div>'
  }).join('')
  preview()
 }
 function step(name){
  const b=c.behaviors
  if(tabs.includes(name)){tab=name;render();return}
  if(name==='undo'||name==='redo'){
   const [from,to]=name==='undo'?[history,future]:[future,history]
   if(from.length){to.push(copy(c));c=from.pop();render()}return
  }
  const [op,n]=name.split('-'),i=Number(n)
  // Another tab can insert or remove a prefab while these buttons are visible.
  const indexed=op==='forget'||op==='place'
  const list=indexed||name==='save'?entries():null
  if(indexed&&JSON.stringify(list)!==JSON.stringify(displayedPrefabs)){
   render()
   tip.textContent='预制件列表已更新，请重新选择。'
   return
  }
  if(name==='save'||op==='forget'){
   if(name==='save'){
    const title=$('#kitName').value.trim()
    if(!valid||!title)throw Error('请先修正场景并填写预制件名称。')
    if(list.length>=20)throw Error('已保存 20 个预制件，请先移除一个。')
    const object=copy(obj())
    if(object.components)delete object.components.parent
    list.unshift({version:1,name:title,object,events:copy(b?.events.filter(v=>v.trigger.entity===object.id)||[])})
   }else list.splice(i,1)
   localStorage.setItem(key,JSON.stringify(list));render();return
  }
  changeDraft(()=>{
   if(name==='reset'){delete obj().components;return}
   if(name==='remove'){
    if(c.entities.length<=2)throw Error('至少保留两个物体。')
    c.entities.splice(index,1);return
   }
   if(op==='place'){
    if(!b)throw Error('请在多步关卡中放置预制件。')
    try{
     const p=list[i],e=copy(p.object),old=e.id
     if(typeof old!=='string'||!e.model||p.events.length>1)throw Error('数据不完整。')
     e.id=unique(ids('entity'),'item-')
     c.entities.push(e)
     for(const ev of copy(p.events)){
      if(ev.trigger?.trigger!=='interact'||ev.trigger.entity!==old)throw Error('交互对象不匹配。')
      ev.id=unique(b.events.map(t=>t.id),'use-')
      for(const row of [ev.trigger,...ev.conditions,...ev.actions])if(row.entity===old)row.entity=e.id
      b.events.push(ev)
     }
     // Try a few anchor points. Only the Rust compiler decides whether they fit.
     let issue
     for(const [x,z] of [[20,25],[0,25],[-20,25],[20,5],[-20,5],[0,-20],[40,20],[-40,-20]]){
      e.x=x;e.z=z
      issue=weft.validate(c)
      if(!issue)break
     }
     if(issue)throw Error(issue)
     const missing=verifySpatial(c)
     if(missing)throw Error(missing)
    }catch(err){throw Error('预制件未放置。'+(err instanceof TypeError?'数据损坏。':err.message))}
    index=c.entities.length-1;tab='物体';return
   }
   if(name==='event+'){
    const id=unique(b.events.map(t=>t.id),'event-')
    const entity=ids('entity').find(id=>!b.events.some(ev=>ev.trigger.entity===id))||obj().id
    eventIndex=b.events.length
    b.events.push({id,trigger:{trigger:'interact',entity},conditions:[],actions:[{action:'set_entity_active',entity,active:true}]})
   }else if(name==='event-')b.events.splice(eventIndex,1)
   else if(name==='condition+')current().conditions.push({condition:'always'})
   else if(name==='action+')current().actions.push({action:'set_entity_active',entity:obj().id,active:true})
   else if(['conditions','actions'].includes(op))current()[op].splice(i,1)
   else if(name.endsWith('+')){
    const group=name.slice(0,-1),id=unique(b[group].map(s=>s.id),group.slice(0,-1)+'-')
    b[group].push(group==='timers'?{id,duration:10}:group==='counters'?{id,value:0,target:1}:{id,value:0})
   }else if(['timers','counters','variables'].includes(op))b[op].splice(i,1)
  })
 }
 root.onclick=ev=>{
  const button=ev.target.closest('[data-kit]')
  if(button)try{step(button.dataset.kit)}catch(err){tip.textContent=err.message}
 }
 root.onchange=ev=>{
  const input=ev.target,k=input.dataset.k
  if(!k)return
  if(input.type==='number'&&!input.checkValidity()){tip.textContent='请输入整数。';valid=false;$('#kitApply').disabled=true;return}
  const v=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value
  if(k==='index'||k==='eventIndex'){if(k==='index')index=Number(v);else eventIndex=Number(v);render();return}
  changeDraft(()=>{
   if(k==='time'){c.time=v;return}
   if(k.startsWith('state.')){
    const [,g,i,f]=k.split('.'),state=c.behaviors[g][i]
    let linked=0
    if(g==='counters'&&f==='target'&&state.target!==v){
     for(const ev of c.behaviors.events)for(const cond of ev.conditions){
      if(cond.condition==='counter_at_least'&&cond.counter===state.id&&cond.value===state.target){
       cond.value=v;linked++
      }
     }
    }
    state[f]=v
    if(linked)return '已同步更新 '+linked+' 个计数条件，可一起撤销。'
    return
   }
   if(k.includes('.')){
    const path=k.split('.'),f=path.pop(),row=path.reduce((s,p)=>s[p],current())
    if(!Object.hasOwn(registry,f)){row[f]=v;return}
    const next={[f]:v}
    for(const arg of fields[v]||[]){
     if(arg==='entity'||arg in groups){
      next[arg]=ids(arg)[0]
      if(!next[arg])throw Error('请先在“状态”中添加'+labels[arg]+'。')
     }else next[arg]=['value','amount'].includes(arg)?1:true
    }
    for(const a of Object.keys(row))delete row[a]
    Object.assign(row,next);return
   }
   const e=obj()
   if(['x','z','enabled','visible'].includes(k)){e[k]=v;return}
   if(k==='model'){e.kind=v;e.model={id:v,version:1};return}
   const p=e.components??={version:1}
   if(k==='reach'&&input.value==='')delete p.reach
   else if(k==='parent'&&!v)delete p.parent
   else if(k==='shape'){
    if(!v){delete p.collider;delete p.sensor}
    else p.collider=v==='circle'?{shape:v,radius:4}:{shape:v,halfX:5,halfZ:3}
   }else if(['solid','opaque','halfX','halfZ','radius'].includes(k))p.collider[k]=v
   else p[k]=v
  })
 }
 $('#kitApply').onclick=()=>{if(valid)apply(copy(c))}
 render()
}
