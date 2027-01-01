// Editor-only state. None of these objects are persisted with a revision.
let mountedRevision,drawerTrigger,returnToTools=false
const narrowStudio=matchMedia('(max-width:1100px)')
const pendingInputs=new WeakMap()
// Stack entries are stable, 1-based version numbers. The persisted list only grows.
const revisionHistory=new WeakMap()
const historyFor=p=>{
 // Publishing replaces the project object but retains its revision list.
 let state=revisionHistory.get(p.versions)
 if(!state){state={undo:[],redo:[]};revisionHistory.set(p.versions,state)}
 return state
}
function recordRevision(p,from){
 const {undo,redo}=historyFor(p)
 if(from==='undo')undo.pop()
 else if(from==='redo')redo.pop()
 else redo.length=0
 const stack=from==='undo'?redo:undo
 stack.push(p.versions.length)
 if(stack.length>64)stack.shift()
}
function travelRevision(direction){
 const p=project(),number=historyFor(p)[direction].at(-1)
 if(!number)return
 const revision=p.versions[p.versions.length-number]
 const label=direction==='undo'?'撤销':'重做'
 return change(label+'到草稿 v'+number,revision.cfg,'已恢复规则与界面。'+explain(revision.cfg),'',gameDesign(revision.ui),direction,false,revision)
}
const dirtyRules=()=>!!$('.paramReview:not([hidden])')
const dirtyDesign=()=>!!$('#designState.pending')
const studioRevision=()=>project()?.versions[0]
const staleMessage='草稿已更新，请重新打开当前草稿后再修改。'
const unsaved='仅本次会话，离开可能丢失'

function updateStorage(){
 const label=$('.saved')
 if(label){
  label.classList.toggle('failed',volatile)
  label.innerHTML=savedLabel()
 }
 $('#saveWarning')?.remove()
 if(volatile){
  const warning=document.createElement('div')
  warning.id='saveWarning'
  warning.setAttribute('role','alert')
  warning.innerHTML=unsaved+btn('retrySave','重试保存','btn')
  $('#app').append(warning)
 }
}
window.addEventListener('beforeunload',e=>{
 if(volatile){e.preventDefault();e.returnValue=true}
})

function starterShelf(){
 return `<section class="wrap starterShelf" aria-labelledby="starterTitle">
 <h2 id="starterTitle">从模板开始</h2>
 <div class="starters">${hints.slice(0,3).map((idea,i)=>{
  const c=decode(idea).cfg
  return btn('inspire',`<span class="mini" style="background-image:url(${posterFor(c)})">${badgeArt(c)}</span>
   <span><b>${modeName(c)}</b><small>${desc(c)}</small></span>${icon('right',16)}`,'starter',String(i))
 }).join('')}</div></section>`
}
function continueShelf(){
 if(!db.projects.length)return ''
 return `<section class="wrap recent"><div class="sectionHead"><h2>继续创作</h2>${btn('mine','全部作品'+icon('right',16),'more')}</div>
 ${cards(db.projects.slice(0,3),true)}</section>`
}

function studioBar(p){
 return `<div class="bar boardBar">
 <b>${icon('monitor',18)}游戏预览</b><small>v${p.versions.length}</small>
 <span id="testStatus" role="status"></span><div class="push"></div>
 ${btn('undo',icon('undo',16)+'<span>撤销</span>','boardAction editUndo','','撤销上一次修改 (Ctrl+Z)')}
 ${btn('redo',icon('undo',16)+'<span>重做</span>','boardAction editRedo','','重做修改 (Ctrl+Y)')}
 ${btn('testPlay',icon('play')+'试玩','btn playTest')}
 ${btn('restart',icon('reset',17)+'重开','boardAction')}
 <button data-a="replay" hidden>回放</button><button data-a="replayPause" hidden>暂停</button><button data-a="replayStep" hidden>单步</button>
 ${btn('stop','停止','stopTest')}
 ${ib('full','full','全屏试玩')}
 <button type="button" data-a="togglePanel" aria-expanded="true" aria-controls="editorTools">${icon('sliders',16)}<span>收起</span></button>
 </div>`
}
function studioGoal(c){
 return `<div class="goal"><span id="deviceSize" role="status"></span><p id="playtestInfo" hidden></p><div class="row"><strong>${desc(c)}</strong>${tag(modeName(c))}</div><p>${guide(c)} · ${c.mode==='salvage'?'Esc':'空格'}暂停</p></div>`
}
function studioStatus(c){
 return `<div class="guideCoach" hidden></div>${studioGoal(c)}
 <div class="status"><i></i><span id="testCheck"></span><span class="push"></span>
 <span id="pendingStatus" role="status"></span><span class="ratio">16 ∶ 9</span>
 ${['bubble','chop'].includes(c.mode)?'':`<select id="previewDevice" aria-label="预览设备"><option value="fit">适应窗口</option><option value="portrait">手机竖屏</option><option value="landscape">手机横屏</option></select>`}</div>`
}
function updateControls(state=$('#board')?.dataset.state||$('.studio')?.dataset.play){
 const studio=$('.studio')
 if(!studio||live?.kind==='edit')return
 const active=['run','pause','loading','cleared','replay'].includes(state)
 studio.dataset.play=state||'new'
 const primary=$('[data-a=testPlay]')
 const text=({run:'暂停',pause:'继续',loading:'加载中',cleared:'下一关'})[state]||(dirtyRules()?'应用并试玩':'试玩')
 primary.innerHTML=icon(state==='run'?'pause':'play',16)+text
 primary.disabled=state==='loading'
 $('.stopTest').disabled=!active&&state!=='over'
 $('.boardBar [data-a=restart]').disabled=state==='loading'
 $('#testStatus').textContent=({new:'预览就绪',loading:'正在加载',run:'试玩中',pause:'已暂停',over:'本局结束'})[state]||'预览就绪'
 const checked=playtested.has(studioRevision())
 updateGuideCoach(state,checked)
 $('#testCheck').textContent=checked?'当前版本已试玩':'当前版本待试玩'
 studio.classList.toggle('checked',checked)
 $('#pendingStatus').textContent=dirtyRules()?'◆ 规则有修改未应用':dirtyDesign()?'◆ 界面有修改未应用':''
 const {undo,redo}=historyFor(project())
 $('[data-a=undo]').disabled=active||!undo.length
 $('[data-a=redo]').disabled=active||!redo.length
}
function foldTools(fold,restore=false){
 const studio=$('.studio'),button=$('[data-a=togglePanel]')
 if(!button)return // The live preview replaces the studio toolbar.
 studio.classList.toggle('folded',fold)
 button.setAttribute('aria-expanded',String(!fold))
 button.querySelector('span').textContent=fold?'展开':'收起'
 for(const b of $$('.tabs button'))b.setAttribute('aria-expanded',String(!fold&&b.dataset.a===tab))
 if(restore)(narrowStudio.matches&&drawerTrigger?.isConnected?drawerTrigger:button).focus({preventScroll:true})
}
function openTools(next,trigger){
 drawerTrigger=trigger
 foldTools(false)
 showPanel(next)
 if(next==='chat'&&trigger)$('#say').focus({preventScroll:true})
}
function inlinePlay(){
 if(narrowStudio.matches&&!$('.studio.folded')){
  returnToTools=true
  foldTools(true)
 }
 game.start(true)
}
function stopTest(){
 if(editingLocked())game.test.stop()
 else game.stop()
 clearEditorErrors()
 if(returnToTools)foldTools(false)
 returnToTools=false
 $('[data-a=testPlay]').focus({preventScroll:true})
}
function playCurrent(){
 if(game.active){
  if($('.studio').dataset.play==='run')game.pause()
  else inlinePlay()
 }else if(dirtyRules()){
  openTools('params')
  applyRules(true)
 }else inlinePlay()
}
function adjustForKeyboard(){
 const studio=$('.studio'),v=window.visualViewport
 if(!studio||!v)return
 const keyboard=v.scale===1&&v.height+80<innerHeight
 studio.classList.toggle('keyboard',keyboard)
 studio.style.setProperty('--room',keyboard?v.height+'px':'100dvh')
 studio.style.top=keyboard?v.offsetTop+'px':''
}
window.visualViewport?.addEventListener('resize',adjustForKeyboard)
window.visualViewport?.addEventListener('scroll',adjustForKeyboard)
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.isComposing||$('#dialog').open||$('#playWindow').open||!e.target.closest('.assistant'))return
 e.preventDefault()
 e.stopPropagation()
 foldTools(true,true)
})
document.addEventListener('keydown',e=>{
 if(screen!=='studio'||generating||game.active||$('dialog[open]')||e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey))return
 if(e.target.isContentEditable||e.target.matches('input,textarea,select'))return
 const key=e.key.toLowerCase()
 if(key==='z'||key==='y'){
  e.preventDefault()
  if(live)return toast('请先应用或放弃这轮预览。')
  travelRevision(key==='z'&&!e.shiftKey?'undo':'redo')
 }
})
function renderDifference(before,after){
 if(isBadminton(before)||isBadminton(after)||isWater(before)||isWater(after)||isDuel(before)||isDuel(after)){
  const describe=c=>isWater(c)?themes[c.theme]+' · 第 '+c.level+' 关 · '+desc(c)+' · '+waterTerrain(c):desc(c)
  return diff(before,after).length?describe(before)+' → '+describe(after):''
 }
 if(isScene(before)||isScene(after))return diff(before,after).length?desc(before)+' → '+desc(after):''
 const format=(c,k)=>k==='target'&&usesItem(c.mode)&&!isPlatform(c.mode)?c.target+' '+targetUnit(c):pick(c,k)
 return diff(before,after).map(k=>`${labels[k]}　${format(before,k)} → ${format(after,k)}`).join('\n')
}
function reviewIdea(input,base,box){
 const q=input.value.trim()
 box.hidden=!q
 if(!q)return
 if(input.id==='say'&&effectRequest(q,base)){
  box.classList.remove('invalid')
  box.textContent='发送后预演特效，确认前不会改动草稿。'
  return
 }
 const {cfg,error:msg}=decode(q,base,'',true)
 box.classList.toggle('invalid',!!msg)
 box.textContent=msg||renderDifference(base,cfg)||'规则没有变化'
}
function reviewFork(){
 const input=$('#forkidea')
 reviewIdea(input,lookup(input.form.dataset.id).cfg,$('#forkDiff'))
}
function validateRules(){
 const form=$('#params')
 for(const node of form.querySelectorAll('[aria-invalid]'))node.removeAttribute('aria-invalid')
 const bad=form.querySelector(':invalid')
 const candidate=paramCandidate()
 const decoding=form.elements.namedItem('target')?.disabled&&candidate.mode!==newest(project()).mode
 const issue=bad?'请填写范围内的整数。':(decoding&&decode(candidate.time+'秒',newest(project()),candidate.mode).error)||validate(candidate)
 const field=bad||(issue&&form.elements.namedItem(/时间|限时|秒/.test(issue)?'time':/生命/.test(issue)?'lives':'target'))
 if(field)field.setAttribute('aria-invalid','true')
 $('#paramError').textContent=issue||''
 if(issue)field?.focus()
 return !issue
}
function applyRules(play=false){
 if(!canChange('params')||!validateRules())return
 if(change('手动调整游戏参数',paramCandidate(),'','',undefined,'params')&&play)inlinePlay()
}
function pendingReason(){
 if(studioRevision()!==mountedRevision)return staleMessage
 if(dirtyRules())return '规则有修改未应用。请先应用或放弃修改，再发布。'
 if(dirtyDesign())return '界面有修改未应用。请先应用或放弃修改，再发布。'
 return ''
}
function mountStudio(revision){
 mountedRevision=revision
 drawerTrigger=null
 returnToTools=false
 restoreInputs()
 showPanel(tab)
 foldTools(false)
 adjustForKeyboard()
 updateControls()
}
const studioActions={
 dismissCoach(){guidedProject=null;updateGuideCoach()},
 effectPresets:()=>openEffectLibrary(),
 testPlay:playCurrent,stop:stopTest,
 undo:()=>travelRevision('undo'),redo:()=>travelRevision('redo'),
 togglePanel(_,button){
  if($('.studio.folded'))openTools(tab,button)
  else foldTools(true,true)
 },
 chat(_,b){openTools('chat',b)},params(_,b){openTools('params',b)},design(_,b){openTools('design',b)},
 inspectPending(){
  $('#dialog').close()
  openTools(dirtyRules()?'params':'design')
 },
 retrySave(){save();if(!volatile)toast('已保存到本机')},
 discardDesign(){
  $('#design').outerHTML=designForm(studioRevision().ui)
  previewDesign($('#design'))
  rememberInputs()
 },
 remixResult(id){remix(lookup(id))}
}

function showPanel(next){
 game.blur()
 tab=next
 $('#chatPanel').hidden=next!=='chat'
 if($('#params'))$('#params').hidden=next!=='params'
 $('#design').hidden=next!=='design'
 for(const b of document.querySelectorAll('.assistant .tabs button')){
  const selected=b.dataset.a===next
  b.classList.toggle('sel',selected)
  b.setAttribute('aria-pressed',String(selected))
 }
 const log=$('.chatlog')
 if(next==='chat'&&!log.dataset.opened){log.scrollTop=log.scrollHeight;log.dataset.opened='true'}
}
function paramCandidate(){
 const c={...newest(project())}
 const form=$('#params')
 for(const [k,v] of new FormData(form))c[k]=typeof c[k]==='number'?+v:v
 if(newest(project()).mode==='garden'&&!usesLives(c.mode)&&c.mode!=='garden')c.lives=defaults.lives
 if(form.elements.namedItem('target')?.disabled&&c.mode!==newest(project()).mode){
  const result=decode(c.time+'秒',newest(project()),c.mode)
  if(result.cfg)c.target=result.cfg.target
 }
 return c
}
function rememberInputs(){
 const form=$('#params'),old=newest(project()),text=$('#say').value
 const values=form?Object.fromEntries([...form.querySelectorAll('[name]')].map(field=>[field.name,field.value])):{}
 const dirty=form&&(!!form.querySelector(':invalid')||diff(old,paramCandidate()).length>0)
 const design=dirtyDesign()?readDesign($('#design')):null
 if(text||dirty||design)pendingInputs.set(old,{text,values,design})
 else pendingInputs.delete(old)
 reviewIdea($('#say'),old,$('#chatDiff'))
 if(!form){updateControls();return}
 $('.paramReview').hidden=!dirty
 $('.tabs [data-a="params"]').classList.toggle('pending',dirty)
 if(dirty){
  $('#paramDiff').textContent=form.querySelector(':invalid')?'还有数字需要填写或修正':renderDifference(old,paramCandidate())
 }
 updateControls()
}
function restoreInputs(){
 const pending=pendingInputs.get(newest(project()))
 if(pending){
  $('#say').value=pending.text
  if(pending.design){
   $('#design').outerHTML=designForm(pending.design)
   previewDesign($('#design'))
  }
  for(const [key,value] of Object.entries(pending.values||{}))$('#params').elements.namedItem(key).value=value
 }
 if($('#params'))syncMode($('#params').elements.mode,false)
 rememberInputs()
}
function canChange(from){
 if(studioRevision()!==mountedRevision){error(staleMessage);return false}
 if(game.active){
  game.blur()
  error('请先停止试玩，再应用修改。当前进度已暂停。')
  return false
 }
 if(from!=='design'&&dirtyDesign()){
  error('界面还未应用。请先到「界面」应用或放弃修改。')
  return false
 }
 if(from!=='params'&&dirtyRules()){
  error('参数还未应用。请先到「规则」应用或放弃修改。')
  return false
 }
 return true
}
function syncMode(select,switched=true){
  if(!select)return
  const fields=select.form.elements
  const {target,time}=fields
  const mode=select.value,stages=isPlatform(mode)
  // Keep stage, collection and strike goals separate while changing the selector.
  const unit=m=>isPlatform(m)?'stages':m==='chop'?'strikes':boardPreview(m)?m:'quantity'
  const last=target.dataset.unit||unit(newest(project()).mode)
  if(switched&&unit(mode)!==last){
   target.dataset[last]=target.value
   target.dataset.unit=unit(mode)
   const previous=target.dataset[unit(mode)]
   // Ask the same rules as the chat editor for an initial goal at this time limit.
   const initial=()=>decode(time.value+'秒',newest(project()),mode).cfg?.target
   target.value=previous??initial()??(stages?1:defaults.target)
  }
  target.dataset.unit=unit(mode)
  target.max=targetMax(mode)
  target.disabled=['avoid','bubble'].includes(mode)
  const life=fields.namedItem('lives'),garden=mode==='garden'
  const wasGarden=life.dataset.kind?life.dataset.kind==='colors':newest(project()).mode==='garden'
  if(wasGarden!==garden){
   life.dataset[wasGarden?'colors':'health']=life.value
   life.dataset.kind=garden?'colors':'health'
   life.value=garden?(life.dataset.colors??arcadeInfo.garden.cfg.lives):(life.dataset.health??defaults.lives)
  }
  life.min=garden?2:1
  life.max=garden?6:9
  life.disabled=!garden&&!usesLives(mode)
  fields.namedItem('speed').disabled=garden||mode==='link'
  $('#linkNote').hidden=mode!=='link'
  select.form.querySelector('[data-label="lives"]').textContent=lifeLabel(mode)
  $('#gardenNote').hidden=!garden
  fields.namedItem('item').disabled=!usesItem(mode)
  $('#targetLabel').textContent=stages?'关数':mode==='chop'?'命中刀数':targetLabel(mode)+(mode==='tap'||mode==='collect'?'（'+targetUnit({mode,item:fields.namedItem('item').value}).slice(0,1)+'）':'')
  $('#stageNote').hidden=!stages
  select.form.querySelector('[data-label="speed"]').textContent=speedLabel(mode)
  $('#bubbleNote').hidden=mode!=='bubble'
  $('#chopNote').hidden=mode!=='chop'
}
