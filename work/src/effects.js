// Preset starters are editable data. Rust fills optional parameters, validates
// bindings and produces every drawing command, including the preview offsets.
const effectPresets={
 burst:['星屑散开',{color:'#fff2a6',shape:'star',count:8,speedPxPerSec:160,durationMs:500}],
 ring:['光圈',{color:'#ffd45a',radiusPx:96,lineWidthPx:6,durationMs:420}],
 glow:['柔光',{color:'#9dedff',radiusPx:140,intensity:80,durationMs:650}],
 shake:['震屏',{amplitudePx:6,durationMs:240}],
 confetti:['彩纸',{colors:['#ffcd70','#96efff','#ff8fb0'],count:42,speedPxPerSec:240,durationMs:1800}]
}
const effectFields={
 delayMs:['开始时间（毫秒）',0,2999],durationMs:['时长（毫秒）',1,3000],
 count:['数量',1,64],speedPxPerSec:['速度（像素/秒）',1,600],
 radiusPx:['半径（像素）',1,480],lineWidthPx:['线宽（像素）',1,24],
 amplitudePx:['幅度（像素）',1,12],intensity:['亮度（%）',1,100]
}
const effectName=l=>l.preset==='sprite'?esc(mediaEntries().get(l.params.asset)?.name||'缺失的图集'):
 l.preset==='motif'?fxByStyle[l.params.style].name:
 l.preset==='burst'&&l.params.shape==='square'?'方块散开':effectPresets[l.preset][0]
const effectDefaults=weft.normalizeEffects({schemaVersion:1},true)

function effectPreview(root){
 let raf,players=[]
 function stop(){
  cancelAnimationFrame(raf)
  for(const p of players)p.handle?.free()
  players=[]
 }
 function draw(canvas,frame){
  const x=canvas.getContext('2d')
  x.clearRect(0,0,960,540)
  x.save()
  if(frame)x.translate(frame.offset.x,frame.offset.y)
  x.fillStyle='#c3d5ff25'
  for(let a=0;a<=960;a+=48)for(let b=30;b<=540;b+=48)x.fillRect(a-2,b-2,4,4)
  if(!frame?.layers.some(l=>l.kind==='motif'||l.kind==='sprite')){
   x.fillStyle='#f4f7ff';x.beginPath();x.arc(480,270,7,0,Math.PI*2);x.fill()
  }
  drawEffects(x,frame)
  x.restore()
 }
 function play(before,after,event){
  stop()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let previous
  function tick(now){
   try{
    const dt=previous===undefined?0:(now-previous)/1000
    previous=now
    for(const p of players){
     if(!p.handle)continue
     const frame=p.handle.frame(dt)
     draw(p.canvas,frame)
     if(!frame){p.handle.free();p.handle=null}
    }
    if(players.some(p=>p.handle))raf=requestAnimationFrame(tick)
   }catch(err){stop();error(err.message)}
  }
  try{
   root.querySelectorAll('canvas').forEach((canvas,i)=>{
    players.push({canvas,handle:weft.previewEffects(i?after:before,event,reduced)})
   })
   tick(performance.now())
  }catch(err){stop();error(err.message)}
 }
 return {play,stop}
}

function editEffects(initialPreset){
 const p=project(),base=p.versions[0],dialog=$('#dialog')
 const events=fxEvents(base.cfg)
 let event=initialPreset?.event||Object.keys(events)[0],selected=0,original,invalid=''
 try{original=weft.normalizeEffects(base.effects===undefined?{schemaVersion:1}:base.effects)}
 catch(err){invalid=err.message;original={schemaVersion:1}}
 // Hidden layers stay editable until confirmation. Never extend the Rust wire type.
 const initial=effects=>({effects,hidden:{},event,selected:0})
 let state=initial(original)
 const undo=[],redo=[]
 // A confirmed edit is one undo step on reopening, even if many layers changed.
 if(!invalid){
  for(const v of p.versions.slice(1,51)){
   if(diff(v.cfg,base.cfg).length)break
   try{
    const prior=weft.normalizeEffects(v.effects===undefined?{schemaVersion:1}:v.effects)
    if(JSON.stringify(prior)===JSON.stringify(undo[0]?.effects||original))break
    undo.unshift(initial(prior))
   }catch{break}
  }
 }
 modal('游戏特效','<div id="effectEditor"></div>','effectDialog')
 const root=$('#effectEditor'),preview=effectPreview(root)
 dialog.addEventListener('close',()=>preview.stop(),{once:true})
 const layers=()=>state.effects[event]??effectDefaults[event]
 const hidden=(id,key=event)=>state.hidden[key]?.includes(id)
 const visible=()=>layers().filter(l=>!hidden(l.id))
 function result(){
  const bindings=copy(state.effects)
  for(const [key,ids] of Object.entries(state.hidden)){
   if(ids.length)bindings[key]=(bindings[key]??effectDefaults[key]).filter(l=>!ids.includes(l.id))
  }
  return weft.normalizeEffects(bindings)
 }
 function play(solo=false){
  const list=solo?[layers()[selected]]:visible()
  root.querySelector('[data-caption]').textContent=solo?'单层 · '+effectName(list[0]):list.length?'新效果':'新效果 · 无'
  preview.play(original,{schemaVersion:1,[event]:list},event)
 }
 function remember(next,index=selected,inline=false){
  try{next.effects=weft.normalizeEffects(next.effects)}
  catch(err){error(err.message);return}
  if(JSON.stringify(next.effects)===JSON.stringify(state.effects)&&JSON.stringify(next.hidden)===JSON.stringify(state.hidden))return
  undo.push({...state,event,selected})
  if(undo.length>50)undo.shift()
  redo.length=0
  state=next;selected=index
  // A number input commits on blur, before the next button's click. Keep that
  // button in the DOM so the first click on Apply (or Undo) is never lost.
  if(inline){
   const l=layers()[selected],rail=root.querySelector('.selected .fxRail')
   rail.style.setProperty('--start',l.delayMs/30+'%')
   rail.style.setProperty('--length',l.params.durationMs/30+'%')
   const range=rail.querySelector('input')
   range.max=3000-l.params.durationMs;range.disabled=range.max==='0';range.value=l.delayMs
   root.querySelector('.fxBar small').textContent=visible().length?'自定义':'已关闭'
   root.querySelector('[data-fx=reset]').disabled=false
   root.querySelector('[data-fx=undo]').disabled=false
   root.querySelector('[data-fx=redo]').disabled=true
   play()
  }else renderEditor()
 }
 function replace(list,index=0){
  const next=copy(state)
  if(list===undefined)delete next.effects[event]
  else next.effects[event]=list
  delete next.hidden[event]
  remember(next,index)
 }
 function edit(list,index=selected,inline=false){
  const next=copy(state)
  next.effects[event]=list
  if(next.hidden[event])next.hidden[event]=next.hidden[event].filter(id=>list.some(l=>l.id===id))
  remember(next,index,inline)
 }
 function travel(from,to){
  if(!from.length)return
  to.push({...state,event,selected})
  state=from.pop();event=state.event;selected=state.selected
  renderEditor()
 }
 function checkBase(){
  if(project()!==p||p.versions[0]!==base){
   error('草稿已经变化，请关闭面板后重新编辑。')
   return false
  }
  return true
 }
 function apply(){
  if(!checkBase())return
  const bindings=result()
  if(!invalid&&JSON.stringify(bindings)===JSON.stringify(original))return error('还没有更改特效。')
  const keys=Object.keys(events).filter(key=>JSON.stringify(original[key])!==JSON.stringify(bindings[key]))
  const summary=keys.map(key=>events[key]+' · '+(bindings[key]===undefined?'默认':bindings[key].length?bindings[key].length+' 层':'关闭'))
  const effects=Object.keys(bindings).length===1?undefined:bindings
  change('调整游戏特效',base.cfg,(summary.join('，')||'已重置特效')+'。游戏规则保持不变。','',base.ui,'effects',false,{effects})
 }
 let name='',chosenCombo=''
 const library=()=>Array.isArray(db.effectLibrary)?db.effectLibrary.filter(c=>typeof c?.name==='string'&&Array.isArray(c.layers)):[]
 function saveCombo(){
  const title=name.trim()
  if(!title||title.length>24)return error('请输入 1 到 24 个字符的组合名称。')
  if(!visible().length)return error('请至少保留一个可见图层。')
  if(library().some(c=>c.name===title))return error('已有同名组合，请换一个名字。')
  const item={name:title,layers:result()[event]??copy(effectDefaults[event])}
  const entries=[item,...library()]
  if(!save({...db,effectLibrary:entries}))return error(storageIssue)
  chosenCombo='0';name=''
  renderEditor()
  root.querySelector('[role=status]').textContent='组合已另存到本机。'
 }
 function reuse(){
  const item=library()[chosenCombo]
  if(!item||!Array.isArray(item.layers)||!item.layers.length)return error('请先选择一个可用的组合。')
  replace(copy(item.layers))
 }
 const button=(action,text,disabled=false,title='')=>`<button type="button" data-fx="${action}" ${disabled?'disabled':''} ${title?`aria-label="${title}" title="${title}"`:''}>${text}</button>`
 function track(l,i){
  const off=hidden(l.id),duration=l.params.durationMs
  return `<div class="fxTrack ${i===selected?'selected':''} ${off?'muted':''}" data-index="${i}">
   <button type="button" data-fx="select" aria-pressed="${i===selected}"><i style="background:${l.params.color||l.params.colors?.[0]||'#afbdff'}"></i>${effectName(l)}</button>
   <div class="fxRail" style="--start:${l.delayMs/30}%;--length:${duration/30}%">
    <input type="range" min="0" max="${3000-duration}" value="${l.delayMs}" aria-label="第 ${i+1} 层开始时间（毫秒）" data-delay ${duration===3000?'disabled':''}>
   </div>
   ${button('solo',icon('play',14),false,'单层预览第 '+(i+1)+' 层')}
   ${button('hide',off?'显示':'隐藏',false,(off?'显示':'隐藏')+'第 '+(i+1)+' 层')}
  </div>`
 }
 function controls(layer){
  if(!layer)return '<p class="fxEmpty">选择下方预设，添加第一层。</p>'
  const fields={delayMs:layer.delayMs,...layer.params}
  const html=Object.entries(fields).map(([key,value])=>{
   if(key==='colors')return `<div class="fxPalette"><span>彩纸配色</span>${value.map((c,i)=>`<input type="color" data-color="${i}" aria-label="彩纸颜色 ${i+1}" value="${c}">`).join('')}
    ${button('moreColor','＋',value.length===6,'增加颜色')}${button('lessColor','−',value.length===1,'减少颜色')}</div>`
   if(key==='shape')return `<label>形状<select name="shape">${options({star:'星形',square:'方块'},value)}</select></label>`
   if(key==='style'||key==='asset'||key==='frames')return ''
   if(key==='color'||key==='accent')return `<label>${key==='accent'?'辅色':'颜色'}<input type="color" name="${key}" value="${value}"></label>`
   const [label,min,max]=effectFields[key]
   return `<label>${label}<input type="number" required name="${key}" min="${min}" max="${max}" value="${value}"></label>`
  }).join('')
  return `<div class="fxLayerHead"><b>${selected+1} · ${effectName(layer)}</b>
   ${button('up','上移',!selected)}${button('down','下移',selected===layers().length-1)}${button('remove','删除')}</div>
   <div class="fxFields">${html}</div>`
 }
 function renderEditor(solo=false){
  const list=layers()
  selected=Math.max(0,Math.min(selected,list.length-1))
  const inherited=state.effects[event]===undefined
  const status=inherited&&!state.hidden[event]?.length?'继承默认':visible().length?'自定义':'已关闭'
  const blocked=Object.values(state.hidden).some(ids=>ids.length)
  const presets=Object.keys(effectPresets).filter(k=>k==='shake'?event==='damage':k!=='confetti'||event==='win')
  const previousFocus=root.contains(document.activeElement)?document.activeElement:null
  root.innerHTML=`<div class="fxBar">
   <select id="fxEvent" aria-label="触发事件">${options(events,event)}</select>
   <small>${status}</small><span class="push"></span>
   ${button('undo',icon('undo',16)+'撤销',!undo.length)}${button('redo','重做',!redo.length)}
  </div>
  ${invalid?`<p class="error">原特效无法读取。${esc(invalid)} 当前使用默认预览，应用会替换本版全部特效，旧版仍可恢复。</p>`:''}
  <div class="fxBody">
   <section>
    <div class="fxPair"><figure><canvas width="960" height="540" aria-label="原效果预览"></canvas><figcaption>原效果</figcaption></figure>
    <figure><canvas width="960" height="540" aria-label="新效果预览"></canvas><figcaption data-caption></figcaption></figure></div>
    <div class="fxBar">${button('play',icon('play',14)+'组合预览')}<span class="push"></span>
     ${button('reset','恢复默认',inherited&&!state.hidden[event]?.length)}${button('off','关闭特效',!inherited&&!list.length)}</div>
    <div class="fxRuler"><b>时间轴 ${list.length}/4</b><div><span>0</span><span>1</span><span>2</span><span>3 秒</span></div></div>
    ${list.map(track).join('')}
    <div class="fxAdd">${button('browse','特效预设库与动作库')}${presets.map(k=>button('add-'+k,'＋ '+effectPresets[k][0],list.length>=4||(k==='shake'&&list.some(l=>l.preset===k)))).join('')}</div>
    <small data-time>拖动圆点调整开始时间。每层须在 3000 毫秒内结束。</small>
   </section>
   <section>${controls(list[selected])}
    <div class="fxLibrary">
     <b>本机组合</b>
     <div><input id="fxName" aria-label="组合名称" placeholder="组合名称" maxlength="24" value="${esc(name)}">${button('save','另存组合',!visible().length)}</div>
     ${library().length?`<div><select id="fxLibrary" aria-label="已存组合"><option value="">选择组合</option>${library().map((c,i)=>opt(i,esc(c.name),chosenCombo)).join('')}</select>${button('reuse','复用组合')}</div>`:''}
     <small role="status">复用会替换当前事件的图层，原组合保持不变。</small>
    </div>
   </section>
  </div>
  <div class="error" id="err" role="alert"></div>
  <div class="fxFoot"><small>${blocked?'应用或另存时仅保留可见层。全部隐藏将关闭对应事件。':'只改特效，游戏规则不变。'}${matchMedia('(prefers-reduced-motion: reduce)').matches?' 已减少动态效果。':''}</small>
  ${btn('cancel','取消','btn')}<button type="button" class="btn primary" data-fx="apply">应用到草稿</button></div>`
  if(previousFocus){
   const target=previousFocus.hasAttribute('data-delay')?root.querySelector('.selected [data-delay]'):
    previousFocus.dataset.fx==='browse'?root.querySelector('[data-fx=browse]'):
    previousFocus.name?root.querySelector('[name="'+previousFocus.name+'"]'):
    previousFocus.id?root.querySelector('#'+previousFocus.id):null
   target?.focus({preventScroll:true})
  }
  play(solo)
 }
 root.oninput=e=>{
  const field=e.target
  field.setCustomValidity('')
  root.querySelector('#err').textContent=''
  if(field.id==='fxName')name=field.value
  if(field.id==='fxLibrary')chosenCombo=field.value
  if(field.hasAttribute('data-delay')){
   const row=field.closest('[data-index]')
   row.querySelector('.fxRail').style.setProperty('--start',field.valueAsNumber/30+'%')
   root.querySelector('[data-time]').textContent='第 '+(+row.dataset.index+1)+' 层 · '+field.value+' 毫秒后开始'
  }
 }
 root.onchange=e=>{
  const field=e.target
  if(field.id==='fxEvent'){event=field.value;selected=0;renderEditor();return}
  if(field.id==='fxName'||field.id==='fxLibrary')return
  const list=copy(layers()),index=field.hasAttribute('data-delay')?+field.closest('[data-index]').dataset.index:selected
  const layer=list[index],key=field.name
  if(!field.validity.valid){
   error('第 '+(index+1)+' 层，请输入 '+field.min+' 至 '+field.max+' 的整数。')
   return
  }
  if(field.hasAttribute('data-delay')||key==='delayMs')layer.delayMs=field.valueAsNumber
  else if(field.hasAttribute('data-color'))layer.params.colors[field.dataset.color]=field.value
  else layer.params[key]=field.type==='number'?field.valueAsNumber:field.value
  try{weft.normalizeEffects({...state.effects,[event]:list})}
  catch(err){field.setCustomValidity(err.message);error(err.message);return}
  edit(list,index,field.type==='number')
 }
 root.onclick=e=>{
  const b=e.target.closest('button[data-fx]')
  if(!b||b.disabled)return
  const action=b.dataset.fx
  if(action==='undo')return travel(undo,redo)
  if(action==='redo')return travel(redo,undo)
  if(action==='reset')return replace(undefined)
  if(action==='off')return replace([])
  const bad=root.querySelector(':invalid')
  if(bad){bad.reportValidity();return}
  if(action==='apply')return apply()
  if(action==='browse')return browseEffects(layers()[selected]?.params.style||layers()[selected]?.params.asset,item=>replace([copy(item.layer)]))
  if(action==='play')return play()
  if(action==='save')return saveCombo()
  if(action==='reuse')return reuse()
  const row=b.closest('[data-index]')
  if(row)selected=+row.dataset.index
  const list=copy(layers()),layer=list[selected]
  if(action==='select')return renderEditor()
  if(action==='solo')return renderEditor(true)
  if(action==='hide'){
   const next=copy(state),ids=next.hidden[event]||[]
   next.hidden[event]=ids.includes(layer.id)?ids.filter(id=>id!==layer.id):[...ids,layer.id]
   return remember(next)
  }
  if(action.startsWith('add-')){
   const preset=action.slice(4)
   list.push({preset,id:uid(),version:1,delayMs:0,params:copy(effectPresets[preset][1])})
   return edit(list,list.length-1)
  }
  if(action==='remove'){list.splice(selected,1);return edit(list)}
  if(action==='up'||action==='down'){
   const dest=selected+(action==='up'?-1:1)
   list.splice(selected,1);list.splice(dest,0,layer)
   return edit(list,dest)
  }
  if(action==='moreColor')layer.params.colors.push('#ffffff')
  if(action==='lessColor')layer.params.colors.pop()
  edit(list)
 }
 renderEditor()
 if(initialPreset)replace(initialPreset.layers)
}
