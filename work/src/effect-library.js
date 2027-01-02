// The same Rust proposal API is used by the desktop tools. Only the confirmed
// flat bindings enter a revision. All comparison state stays in this dialog.
function effectRequest(text,cfg){
 if(!supportsEffects(cfg))return false
 if(/特效|光圈|星星减半|星屑减半|一圈金光|震屏|彩纸/.test(text))return true
 return weft.effectCatalog(cfg).some(p=>text.includes(p.name))
}

function openEffectLibrary(prompt=''){
 if(live)return error('请先处理当前预览，再搭配特效。')
 if(!canChange('chat'))return
 const p=project(),version=p.versions.length,revision=p.versions[0],cfg=revision.cfg
 const input=$('#say'),key=dbkey,stored=storageSnapshot()
 const source=revision.effects||{schemaVersion:1}
 let entries,original
 try{
  entries=weft.effectCatalog(cfg)
  original=weft.normalizeEffects(source)
 }catch(problem){return error(problem.message)}
 const labels={pickup:cfg.mode==='tap'?'点中目标':'拾取',damage:'受伤',win:'胜利',loss:'失败'}
 const recipes=entries.filter(p=>!p.group)
 const events=[...new Set(recipes.map(e=>e.event))]
 let event=events[0],candidate=original,changes=[]
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 modal('预设特效',`<div id="presetStudio">
  <div class="presetLead"><span>草稿 v${version} · 只调整反馈，玩法和目标不变</span>
   <button type="button" class="btn" data-preset-fill>补齐特效</button></div>
  <div class="presetEvents" role="group" aria-label="触发事件"></div>
  <div class="presetGrid">
   <section class="presetStage" aria-label="预演">
    <div class="fxPair">${['原效果','新效果'].map(label=>`<figure><canvas width="560" height="315" aria-label="${label}"></canvas><figcaption>${label}</figcaption></figure>`).join('')}</div>
    <div class="presetPlayback"><span data-preset-focus></span><button type="button" data-preset-play>重播</button></div>
    <form class="presetAsk">
     <label for="presetIdea">用中文调整预览</label>
     <div><input id="presetIdea" maxlength="240" autocomplete="off" placeholder="例如，星星减半，光圈保留"><button class="btn" type="submit">预演</button></div>
    </form>
   </section>
   <section class="presetChoices" aria-label="选择特效">
    <button type="button" data-preset-browse>${icon('star',16)}特效预设库 · ${fxCatalog.length} 款${icon('right',16)}</button>
    <div class="presetList" role="group" aria-label="选择特效组合"></div>
   </section>
  </div>
  <div class="presetMessage" role="status" aria-live="polite"></div>
  <div class="error" role="alert"></div>
  <div class="presetFooter"><button type="button" class="btn" data-preset-reset>还原本次预览</button>
   <span class="push"></span>${btn('cancel','取消','btn')}<button type="button" class="btn primary" data-preset-apply>应用到草稿</button>
  </div></div>`,'presetDialog')
 const root=$('#presetStudio'),dialog=$('#dialog'),find=s=>root.querySelector(s)
 const apply=find('[data-preset-apply]'),issue=find('.error'),message=find('.presetMessage'),ask=find('#presetIdea')
 const frames=[...root.querySelectorAll('canvas')]
 let stop=()=>{}
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const entryFor=(obj,e)=>entries.find(p=>(p.group||p.event===e)&&equal(p.layers,obj[e]))
 const name=(obj,e)=>entryFor(obj,e)?.name??(obj[e]===undefined?'默认':obj[e].length?'自定义':'已关闭')
 const summary=()=>changes.map(e=>labels[e]+' · '+name(candidate,e)).join('，')
 function play(){
  stop()
  const players=[]
  let animation
  stop=()=>{
   cancelAnimationFrame(animation)
   for(const player of players.splice(0))player.free()
  }
  function draw(canvas,frame){
   const ctx=canvas.getContext('2d'),scale=canvas.width/(event==='pickup'||event==='damage'?460:960)
   ctx.clearRect(0,0,canvas.width,canvas.height)
   ctx.save()
   ctx.translate(canvas.width/2,canvas.height/2)
   ctx.scale(scale,scale)
   ctx.translate(-480+(frame?.offset.x||0),-270+(frame?.offset.y||0))
   // A stationary reference makes screen shake visible without moving the UI.
   ctx.strokeStyle='#536485'
   ctx.lineWidth=2
   ctx.beginPath()
   ctx.arc(480,270,24,0,Math.PI*2)
   ctx.stroke()
   if(frame)drawEffects(ctx,frame)
   ctx.restore()
  }
  try{
   for(const effects of [original,candidate])players.push(weft.previewEffects(effects,event,reduced.matches))
   let last,elapsed=0
   const still=[]
   function tick(now){
    if(!root.isConnected||!dialog.open)return stop()
    const dt=last===undefined ? .04 : Math.min(.06,(now-last)/1000)
    last=now
    elapsed+=dt
    let active=false
    players.forEach((player,i)=>{
     const frame=player.frame(dt)
     if(frame)active=true
     if(frame&&elapsed<=.22)still[i]=frame
     draw(frames[i],frame)
    })
    if(active&&!reduced.matches&&elapsed<3.1)animation=requestAnimationFrame(tick)
    else{
     frames.forEach((canvas,i)=>draw(canvas,still[i]))
     stop()
    }
   }
   tick(performance.now())
  }catch(problem){stop();issue.textContent=problem.message}
 }
 function renderLibrary(note=''){
  issue.textContent=''
  changes=events.filter(e=>!equal(candidate[e],original[e]))
  const current=entryFor(candidate,event)
  find('.presetEvents').innerHTML=events.map(e=>`<button type="button" data-preset-event="${e}" aria-pressed="${event===e}"><b>${labels[e]}</b><span>${name(candidate,e)}</span></button>`).join('')
  find('[data-preset-browse]').setAttribute('aria-pressed',String(!!current?.group))
  find('.presetList').innerHTML=recipes.filter(p=>p.event===event).map(p=>{
   const colors=p.layers.flatMap(l=>l.params.colors||l.params.color||[])
   return `<button type="button" data-preset-id="${p.id}" aria-pressed="${current===p}">
    <span class="presetSwatch" aria-hidden="true">${colors.slice(0,3).map(color=>`<i style="background:${color}"></i>`).join('')}</span>
    <span><b>${p.name}</b>${p.recommended?'<small>推荐</small>':''}<span>${p.description}</span></span></button>`
  }).join('')
  const layers=candidate[event]||[]
  const count=layers.find(l=>l.params.shape==='star')?.params.count
  find('[data-preset-focus]').textContent=(reduced.matches?'已减少动态效果 · ':'')+name(candidate,event)+(count?' · '+count+' 颗星':'')
  message.textContent=note||(changes.length?'待应用  '+summary():'可按主题补齐未设置的事件，保留已有组合和关闭项。')
  apply.disabled=!changes.length
  find('[data-preset-reset]').disabled=!changes.length
  play()
 }
 function propose(op){
  try{
   const result=weft.planEffects(cfg,candidate,version,{schemaVersion:1,baseRevision:version,operations:[op]})
   candidate=result.effects
   if(result.changed.length&&!result.changed.includes(event))event=result.changed[0]
   renderLibrary(result.changed.length?'':'当前搭配无需更改。')
   return true
  }catch(problem){issue.textContent=problem.message;apply.disabled=true;return false}
 }
 find('.presetEvents').onclick=e=>{
  const b=e.target.closest('[data-preset-event]')
  if(!b)return
  event=b.dataset.presetEvent
  renderLibrary()
  find('[data-preset-event="'+event+'"]').focus({preventScroll:true})
 }
 find('[data-preset-browse]').onclick=()=>{
  const params=candidate[event]?.[0]?.params
  browseEffects(params?.asset||params?.style,item=>{
   if(item.media){
    const {anchor}=recipes.find(p=>p.event===event)
    return propose({op:'setBinding',event,anchor,layers:[item.layer]})
   }
   return propose({op:'usePreset',event,id:item.id,version:item.version})
  },'vector',null,labels[event])
 }
 find('.presetList').onclick=e=>{
  const b=e.target.closest('[data-preset-id]')
  if(!b)return
  const id=b.dataset.presetId
  const entry=entries.find(p=>p.id===id)
  propose({op:'usePreset',id,event,version:entry.version})
  find('[data-preset-id="'+id+'"]')?.focus({preventScroll:true})
 }
 find('[data-preset-fill]').onclick=()=>propose({op:'complete'})
 find('[data-preset-reset]').onclick=()=>{candidate=original;renderLibrary()}
 find('[data-preset-play]').onclick=play
 find('.presetAsk').onsubmit=e=>{
  e.preventDefault()
  if(propose({op:'describe',event,text:ask.value.trim()}))ask.value=''
 }
 apply.onclick=()=>{
  if(!dialog.open||!root.isConnected||apply.disabled)return
  if(key!==dbkey||screen!=='studio'||project()!==p||studioRevision()!==revision||
     p.versions.length!==version||storageSnapshot()!==stored||prompt&&input.value.trim()!==prompt){
   apply.disabled=true
   issue.textContent='草稿或输入已经变化，请重新打开预设特效。'
   return
  }
  if(!canChange('chat'))return
  const pending=prompt?'':input.value
  const effects=weft.normalizeEffects(candidate)
  apply.disabled=true
  stop()
  change(prompt||'搭配预设特效',cfg,'已调整'+summary()+'。规则和目标保持不变。','',revision.ui,'chat',true,{...revision,effects})
  if(pending&&$('#say')){$('#say').value=pending;$('#say').dispatchEvent(new Event('input',{bubbles:true}))}
 }
 dialog.addEventListener('close',()=>{stop();reduced.removeEventListener('change',play)},{once:true})
 reduced.addEventListener('change',play)
 renderLibrary()
 if(prompt&&!propose({op:'describe',text:prompt}))ask.value=prompt
}
