// Transient editor state. No preview, job or trial belongs in db or a public snapshot.
let live=null
const previewModes=['collect','tap','avoid']
const canPreview=c=>previewModes.includes(c?.mode)
const sameRules=(a,b)=>!diff(a,b).length
function playingPreview(){
 const board=$('#board')
 if(!board)return false
 // An already completed draft game shouldn't hold the next proposal hostage.
 return $('#playWindow').open||['loading','run','pause','cleared'].includes(board.dataset.state)||
  board.dataset.state==='over'&&board.hasAttribute('data-trial')
}
const previewBase=()=>live?.kind==='edit'?live.visible.cfg:newest(project())
const previewButton=(action,label,cls='')=>`<button type="button" data-live="${action}" class="${cls}">${label}</button>`

function previewPlan(prompt,base){
 return weft.splitPreview(prompt.normalize('NFKC'),base.target)
}
function localStudioEdit(prompt){
 const base=previewBase()
 if(!canPreview(base)){
  const result=decode(prompt,base)
  return result.error?error(result.error):change(prompt,result.cfg)
 }
 const plan=previewPlan(prompt,base)
 if(plan.error)return error(plan.error)
 const result=plan.rules?decode(plan.rules,base):{cfg:base}
 if(result.error)return error(result.error)
 if(!canPreview(result.cfg)){
  if(live||plan.tone||plan.keepTime||plan.keepTarget)return error('请先处理当前预览，再单独切换玩法。')
  return change(prompt,result.cfg)
 }
 startPreview({kind:'edit',prompt,plan,base,local:result.cfg})
}

function clearPreview(){
 if(!live)return
 live.controller.abort()
 live.panel.remove()
 live.host?.remove()
 live=null
}
function previewCurrent(s){
 return live===s&&s.panel.isConnected&&dbkey===s.key&&
  (s.kind!=='edit'||project()===s.project&&s.project.versions[0]===s.revision&&s.project.versions.length===s.version)
}
function previewChanged(s,step){
 return !sameRules(step.cfg,s.old.cfg)||step.ui.tone!==s.old.ui.tone
}
function previewValid(s,step){
 const problem=validate(step.cfg)
 if(problem)return problem
 if(!canPreview(step.cfg))return '这次生成的玩法暂不支持实时预览。'
 if(s.plan.keepTime&&step.cfg.time!==s.base.time)return '这一步改动了要求保留的时间。'
 if(s.plan.keepTarget&&step.cfg.target!==s.base.target)return '这一步改动了要求保留的目标。'
 // Instantiate the very same Rust game as a trial. Never run the trial clock here.
 const probe=weft.newGame(step.cfg,s.seed)
 try{probe.snapshot()}finally{probe.free()}
 return ''
}
function previewGroups(s){
 const {cfg,ui}=s.candidate,old=s.old.cfg
 const groups=[]
 if(ui.tone!==s.old.ui.tone)groups.push({key:'tone',label:'开场配色',from:designOptions.tone[s.old.ui.tone],to:designOptions.tone[ui.tone]})
 const fields=diff(old,cfg)
 if(fields.includes('mode')){
  // Changing mode can also change the meaning of item, target and lives.
  groups.push({key:'rules',label:'玩法与规则',from:desc(old),to:desc(cfg)})
 }else for(const key of fields){
  const value=c=>key==='target'&&c.item==='light'?c.target+' 只':pick(c,key)
  groups.push({key,label:key==='target'?'目标':labels[key],from:value(old),to:value(cfg)})
 }
 return groups
}
function selectedStep(s){
 const step=copy(s.candidate)
 for(const key of s.omit){
  if(key==='rules')step.cfg=copy(s.old.cfg)
  else if(key==='tone')step.ui.tone=s.old.ui.tone
  else step.cfg[key]=s.old.cfg[key]
 }
 return step
}
function previewBar(s){
 const gameOn=playingPreview()
 const compare=s.kind==='edit'?`<div class="liveSwitch" role="group" aria-label="预览对照">
  <button type="button" data-live="original" aria-pressed="${s.original}">原稿</button>
  <button type="button" data-live="latest" aria-pressed="${!s.original}">AI 预览</button></div>`:''
 return `<div class="bar boardBar liveBar">${compare}<span class="liveBadge">${esc(s.original?'原稿 v'+s.version:s.visible.label)}</span>
  <div class="push"></div>${previewButton(gameOn?'end':'try',gameOn?'结束试玩':icon('play',16)+'试玩这一步','liveTry')}
  ${ib('full','full','全屏试玩')}</div>`
}
function updatePreviewPanel(s){
 if(!previewCurrent(s))return
 const isEdit=s.kind==='edit',isFork=s.kind==='remix'
 const running=!isFork&&playingPreview()
 const rows=isEdit?previewGroups(s):[]
 const changed=isEdit?previewChanged(s,s.visible):!!s.visible.receipt
 const canApply=changed&&!s.busy&&!s.paused&&!s.queued&&!running&&!s.original&&!s.invalid&&!s.stale
 const focus=document.activeElement
 const key=focus?.dataset?.live||focus?.dataset?.field
 const buttons=s.busy?previewButton('stop',s.remote?'停止接收':'停止生成'):''
 const summary=s.queued?(running?'新版已就绪，结束试玩后查看':s.original?'新版已就绪，切回 AI 预览查看':'有新结果，继续预览后查看'):s.status
 const state=s.issue||s.stale?'warn':s.busy?'busy':'done'
 s.panel.innerHTML=`<div class="liveHead"><b>${icon('star',16)}${s.remote?'AI 制作进度':'本地预览'}</b>${buttons}</div>
  <div class="liveStatus ${state}" role="status" aria-live="polite"><i></i><span>${esc(s.stale||s.issue||summary)}</span></div>
  ${s.receipt?`<small class="liveCost">${esc(s.receipt)} · 已结算，放弃不退回积分</small>`:s.remote&&s.busy?'<small class="liveCost">停止接收不会撤销已提交的计费任务</small>':''}
  ${isEdit?`<p class="livePrompt">${esc(s.prompt)}</p>
  ${rows.length?`<div class="liveDiff">${rows.map(({key,label,from,to})=>`<label>
   <input type="checkbox" data-field="${key}" ${s.omit.has(key)?'':'checked'} ${s.busy||s.paused||s.queued||running||s.original?'disabled':''}>
   <span>${esc(label)}</span><span>${esc(from)} <span aria-hidden="true">→</span> <strong>${esc(to)}</strong></span></label>`).join('')}</div>`:''}
  ${s.plan.keepTime?`<small>限时保持 ${s.base.time} 秒</small>`:''}
  ${s.plan.keepTarget?`<small>目标保持 ${s.base.target}</small>`:''}`:''}
  ${isFork?'':`<div class="liveActions">
   ${s.busy||s.paused?previewButton('pause',s.paused?'继续预览':'暂停更新'):''}
   ${previewButton('discard',isEdit?'放弃全部':'关闭预览')}
   <button type="button" class="btn primary" data-live="apply" ${canApply?'':'disabled'}>${isEdit?'应用到草稿':'创建草稿'}</button>
  </div>`}`
 if(s.bar){
  s.bar.outerHTML=previewBar(s)
  s.bar=s.surface.querySelector('.liveBar')
 }
 if(key&&!focus.isConnected){
  const target=[...document.querySelectorAll('[data-live],[data-field]')].find(b=>b.dataset.live===key||b.dataset.field===key)
  target?.focus({preventScroll:true})
 }
}
function displayStep(s,step){
 const area=s.surface
 game?.destroy()
 game=null
 const stage=area.querySelector('.stageIn')
 if(s.kind==='edit'){
  stage.innerHTML=board(step.cfg,true)
  area.querySelector('.goal').outerHTML=studioGoal(step.cfg)
  $('#testCheck').textContent='预览未应用'
 }else stage.innerHTML=stageContent(step.cfg)
 mountGame(step.cfg,s.title,{...step.ui,display:'inline'},null,null,null,null,{seed:s.seed,hud:step.hud,onState:()=>{
  if(previewCurrent(s))updatePreviewPanel(s)
 }})
 s.visible=step
 if(s.kind==='create')area.hidden=false
 if(!s.bar)s.bar=area.querySelector('.boardBar')
 updatePreviewPanel(s)
}
function queueStep(s,step){
 if(!previewCurrent(s)||s.controller.signal.aborted)return
 if(s.paused||s.original||playingPreview()){
  s.queued=step
  updatePreviewPanel(s)
 }else displayStep(s,step)
}
function resumePreview(s,endTrial=false){
 if(!s.original&&!s.paused&&s.queued&&(!playingPreview()||endTrial)){
  const next=s.queued
  s.queued=null
  displayStep(s,next)
 }else updatePreviewPanel(s)
}
function endPreview(s){
 if(s.kind==='edit'){
  const value=$('#say').value||s.prompt
  clearPreview()
  render(false)
  $('#say').value=value
 }else{
  if(s.kind==='create'){game?.destroy();game=null}
  clearPreview()
 }
}
function failPreview(s,message){
 if(!previewCurrent(s))return
 s.busy=false
 // A rejected request with no sample must not block the next free edit.
 // Keep a displayed or queued step, a running trial, and any paid receipt.
 const emptyEdit=s.kind==='edit'&&s.remote&&s.candidate===s.old&&s.visible===s.old&&!playingPreview()
 if(!s.receipt&&(s.kind!=='edit'||emptyEdit)){
  endPreview(s)
  return error(message)
 }
 s.issue=message
 updatePreviewPanel(s)
}
function storageSnapshot(){
 try{return localStorage.getItem(dbkey)}catch{return undefined}
}
function applyPreview(s){
 if(!previewCurrent(s)||s.busy||s.paused||s.original||s.queued||s.invalid||s.stale||playingPreview())return
 if(s.saved===undefined||s.saved!==storageSnapshot()){
  s.stale='本机草稿已更新，请刷新后重新对比。'
  return updatePreviewPanel(s)
 }
 const {cfg,ui,receipt}=s.visible
 const problem=previewValid(s,s.visible)
 if(problem)return failPreview(s,problem)
 if(s.kind==='create'){
  if(!receipt)return
  if($('#idea').value.trim()!==s.prompt)return failPreview(s,'想法已变化，请重新提交或恢复原来的描述。')
  return makeProject(s.prompt,cfg,null,receipt,'',s)
 }
 if(!previewChanged(s,s.visible))return
 const nextText=$('#say').value
 const note=(!sameRules(s.old.cfg,cfg)?explain(cfg,s.old.cfg):'')+
  (s.old.ui.tone!==ui.tone?'开场配色改为'+designOptions.tone[ui.tone]+'。':'')
 change(s.prompt,cfg,note,receipt,ui,'chat',true,s.revision,s)
 if(!live&&nextText)$('#say').value=nextText
}
// Save a single revision atomically, so quota errors leave the draft and preview intact.
function savePreview(s,next){
 if(save(next))return true
 failPreview(s,storageIssue===changedElsewhere?storageIssue:'本机保存失败，请释放空间后重试。预览仍在。')
 return false
}
function undoPreview(){
 const p=project(),prior=p.versions[1]
 if(!prior||!p.versions[0].assistant||live)return
 const problem=validate(prior.cfg)
 if(problem)return error(problem)
 change('撤销本轮修改',prior.cfg,'已恢复上一次的规则和界面。','',prior.ui)
}

async function startPreview({kind,prompt,base,plan,local,remote,source}){
 const edit=kind==='edit',home=kind==='create'
 if(live?.busy&&live.remote)return
 const prior=live
 const p=edit?project():null,revision=p?.versions[0]
 const old={cfg:edit?revision.cfg:base,ui:gameDesign(revision?.ui),label:'原稿'}
 const ui=gameDesign(edit&&prior?prior.visible.ui:old.ui)
 if(plan.tone)ui.tone=plan.tone==='original'?old.ui.tone:plan.tone
 const appearance={cfg:base,ui,label:'配色预览 · 未应用'}
 const finalStep=cfg=>({cfg,ui,label:'未应用',hud:true})
 if(!remote&&sameRules(base,local)&&ui.tone===(prior?.visible.ui.tone??old.ui.tone))return error('这组设置已在使用中。')
 if(prior){
  if(home&&prior.host){game?.destroy();game=null}
  clearPreview()
 }
 const panel=document.createElement('section')
 panel.className='livePanel'
 panel.setAttribute('aria-label','制作进度')
 const initial=edit&&prior?prior.visible:old
 const s=live={kind,prompt,plan,base,old,remote,project:p,revision,version:p?.versions.length,
  key:dbkey,saved:prior?prior.saved:storedDrafts,controller:new AbortController(),seed:prior?.seed??Math.floor(Math.random()*0x100000000),
  title:p?.title||'新游戏',panel,visible:initial,candidate:initial,omit:new Set(),
  busy:true,original:false,paused:false,status:remote?'正在提交生成请求…':'正在核对规则…',receipt:''}
 if(edit){
  $('#chatPanel .chatBox').before(panel)
  s.surface=$('.preview')
  s.bar=s.surface.querySelector('.boardBar')
  $('#say').value=''
 }else if(home){
  s.host=document.createElement('div')
  s.host.className='liveHome'
  s.host.append(panel)
  s.host.insertAdjacentHTML('beforeend','<section class="preview" hidden><div class="boardBar"></div><div class="stageIn"></div></section>')
  s.surface=s.host.querySelector('.preview')
  $('.composer').after(s.host)
 }else $('#fork').insertBefore(panel,$('#fork .error'))
 $('#err').textContent=''
 updatePreviewPanel(s)
 const signal=s.controller.signal
 try{
  // A preview event is a complete validated snapshot, never a partial model response.
  const toneChanged=edit&&s.visible.ui.tone!==ui.tone
  if(toneChanged){
   const issue=previewValid(s,appearance)
   if(issue)return failPreview(s,issue)
   s.candidate=appearance
   queueStep(s,appearance)
  }
  let cfg=local
  if(remote){
   if(!toneChanged&&kind!=='remix'){
    const sample=decode(plan.rules,base,remote.forced).cfg
    if(canPreview(sample)&&(home||!sameRules(base,sample))){
     const step={...finalStep(sample),label:'本地试样'}
     if(!previewValid(s,step)){
      s.candidate=step
      queueStep(s,step)
     }
    }
   }
   const result=await remote.run(signal,status=>{
    if(!previewCurrent(s)||signal.aborted)return
    s.status=status
    updatePreviewPanel(s)
   })
   if(!previewCurrent(s)||signal.aborted)return
   cfg=result.cfg
   s.receipt=result.receipt
   if(kind==='remix')return makeProject(prompt,cfg,source,s.receipt)
  }
  const next=finalStep(cfg)
  const problem=previewValid(s,next)
  if(problem)return failPreview(s,problem)
  if(toneChanged&&!sameRules(base,cfg)&&!remote){
   // Give the independent intro edit a paint before switching to the game view.
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  }
  if(home||cfg.theme!==s.visible.cfg.theme){
   const image=new Image()
   image.src=art[cfg.theme]
   await image.decode()
  }
  if(!previewCurrent(s)||signal.aborted)return
  s.busy=false
  // Billing can finish before rendering. Only the checked result carries its receipt into a draft.
  next.receipt=s.receipt
  s.candidate=next
  s.status=home?'规则已校验，可以试玩后创建草稿。':previewChanged(s,next)?'已通过校验，勾选想保留的改动。':'与原稿一致，没有需要保存的改动。'
  if((edit||!s.surface.hidden)&&sameRules(s.visible.cfg,cfg)&&s.visible.ui.tone===ui.tone&&!s.queued&&!s.original){
   s.visible=next
   updatePreviewPanel(s)
  }else queueStep(s,next)
 }catch(e){
  if(!signal.aborted)failPreview(s,remote&&e.userMessage?e.userMessage:'未能载入这一步，请重试。原稿未修改。')
 }
}

document.addEventListener('change',event=>{
 const s=live,key=event.target.dataset.field
 if(!s||!key||!s.panel.contains(event.target)||s.busy||s.queued||s.paused||s.original||playingPreview())return
 if(event.target.checked)s.omit.delete(key)
 else s.omit.add(key)
 const step=selectedStep(s)
 s.invalid=previewValid(s,step)
 s.issue=s.invalid
 if(s.invalid)return updatePreviewPanel(s)
 displayStep(s,step)
})
document.addEventListener('click',event=>{
 const action=event.target.closest('[data-live]')?.dataset.live,s=live
 if(!action||!s||!previewCurrent(s))return
 if(action==='discard')return endPreview(s)
 if(action==='apply')return applyPreview(s)
 if(action==='stop'){
  s.controller.abort()
  s.busy=false
  s.status=s.remote?'已停止接收，计费结果请查生成记录。':'已停止，当前预览仍可保留。'
  if(s.kind!=='edit')return endPreview(s)
  return updatePreviewPanel(s)
 }
 if(action==='pause'){
  s.paused=!s.paused
  return resumePreview(s)
 }
 if(action==='try')return game.start()
 if(action==='end'){
  if(s.queued&&!s.paused&&!s.original)return resumePreview(s,true)
  return displayStep(s,s.visible)
 }
 if(action==='original'||action==='latest'){
  if(playingPreview())return toast('请先结束这一步的试玩。')
  if(action==='original'&&!s.original){
   s.compared=s.visible
   s.original=true
   return displayStep(s,s.old)
  }
  if(action==='latest'&&s.original){
   s.original=false
   if(s.queued&&!s.paused)return resumePreview(s)
   displayStep(s,s.compared)
  }
 }
})
