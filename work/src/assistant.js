// The preview belongs to the exact editor and revision that issued the request.
// Keep callbacks and proposal IDs in memory, outside projects and published files.
function coverageText(report){
 if(!report)return ''
 const {covered,ignored,unsupported}=report
 return ['已覆盖 '+(covered.map(k=>labels[k]||k).join('、')||'无'),
  '已忽略 '+(ignored.join('、')||'无'),'不支持 '+(unsupported.join('、')||'无')].join('。')+'。'
}
function describeOperations(old,preview){
 const next=preview.cfg
 return preview.operations.map(op=>{
  if(op.op==='startScene')return ['玩法',modeName(old),desc(next)]
  if(op.id){
   const before=old.entities.find(e=>e.id===op.id),after=next.entities.find(e=>e.id===op.id)
   const name='对象 '+(old.entities.indexOf(before)+1)
   const value=e=>op.op==='moveEntity'?'('+e.x+', '+e.y+')':sceneLabels(old)[e.kind]
   return [name,value(before),value(after)]
  }
  const key={setTime:'time',setMode:'mode',setTheme:'theme',setItem:'item',setSpeed:'speed',setTarget:'target',setLives:'lives'}[op.op]
  const value=c=>isScene(c)?({time:c.time+' 秒',theme:themes[c.theme],target:sceneGoal(c).value+' 个'})[key]:pick(c,key)
  return [labels[key],value(old),value(next)]
 })
}
function operationList(rows){
 return '<ul class="assistantDiff">'+rows.map(([what,from,to])=>
  `<li><b>${esc(what)}</b><span>${esc(from)}</span> → <strong>${esc(to)}</strong></li>`).join('')+'</ul>'
}
function analyzeIdea(prompt,base,forced){
 if(isScene(base)||sceneIntent(prompt,base)||/3d|三维/i.test(prompt.normalize('NFKC'))){
  const result=decode(prompt,base,forced)
  result.coverage={covered:result.error?[]:[desc(result.cfg)],ignored:[],unsupported:result.error?[prompt]:[]}
  return result
 }
 return weft.analyzeEdit(prompt,base,forced)
}

function localIdea(prompt,kind,source,base,forced){
 if(kind==='edit'&&effectRequest(prompt,base))return openEffectLibrary(prompt)
 // A color edit or follow-up belongs to the current interactive comparison.
 if(kind==='edit'&&canPreview(base)&&(live?.kind==='edit'||previewPlan(prompt,base).tone)){
  if(canChange('chat'))return localStudioEdit(prompt)
  return
 }
 const result=analyzeIdea(prompt,base,forced)
 const report=coverageText(result.coverage)
 if(result.error)return error(result.error+' '+report)
 if(kind==='edit')return canChange('chat')&&previewAssistant(editOrigin(prompt),result.cfg,report)
 const create=()=>makeProject(prompt,result.cfg,source,'',report)
 // A new independent draft has no prior edit to undo. Still ask before
 // accepting an incomplete template match.
 if(!result.coverage.ignored.length&&!result.coverage.unsupported.length)return create()
 modal('核对创作要求',`<p>${esc(report)}</p><p>${esc(desc(result.cfg))}</p>
  ${btn('cancel','取消','btn')} <button type="button" class="btn primary" id="acceptIdea">仅用已覆盖部分创建</button>`)
 $('#acceptIdea').onclick=create
}

function editOrigin(prompt){
 const p=project(),revision=p.versions[0],input=$('#say'),key=dbkey
 const context={baseRevision:p.versions.length,old:copy(revision.cfg)}
 const current=()=>key===dbkey&&screen==='studio'&&input?.isConnected&&input.value.trim()===prompt&&
  project()===p&&p.versions[0]===revision&&p.versions.length===context.baseRevision
 return {prompt,context,current}
}
function previewAssistant(origin,candidate,report,receipt=''){
 const {context,prompt,current}=origin
 const stale='草稿或输入已更新，预演已失效。请重新发送。'
 if(!current())return toast(stale)
 const preview=weft.previewEdit(context,candidate)
 if(preview.error)return error(preview.error+' '+report)
 const rows=describeOperations(context.old,preview)
 const id=preview.requestId
 modal('预演修改',`<div class="assistantPreview">
  <small>草稿 v${preview.baseRevision} · 尚未写入</small>
  <p>${esc(prompt)}</p>${operationList(rows)}
  <p>${esc(report)}</p>
  ${receipt?'<small>'+esc(receipt)+' · 取消修改不撤回已完成的生成任务</small>':''}
  <div class="error" role="alert" id="err"></div>
  <div class="row">${btn('cancel','取消','btn')}<div class="push"></div>${btn('confirmAssistant','确认应用','btn primary')}</div></div>`)
 const dialog=$('#dialog'),confirm=dialog.querySelector('[data-a=confirmAssistant]')
 dialog.addEventListener('close',()=>weft.cancelEdit(id),{once:true})
 confirm.onclick=()=>{
  if(!dialog.open||!confirm.isConnected||confirm.disabled)return
  confirm.disabled=true
  if(!current()){weft.cancelEdit(id);return error(stale)}
  const result=weft.applyEdit(id,{baseRevision:project().versions.length,old:newest(project())})
  if(result.error)return error(result.error)
  change(prompt,result.cfg,explain(result.cfg,context.old)+' '+report,receipt,undefined,'chat',true)
 }
}
function undoAssistant(id){
 const p=project()
 if(!p||String(p.versions.length)!==id||!p.versions[0].assistant||!p.versions[1])return error('草稿已更新，请查看版本记录。')
 const previous=p.versions[1],problem=validate(previous.cfg)
 if(problem)return error(problem)
 change('撤销助手修改',previous.cfg,'已恢复到草稿 v'+(p.versions.length-1)+' 的规则与界面。','',previous.ui,'chat',false,previous)
}
