// Keep a pristine scaffold so only a single published snapshot travels in a shared file.
const shell=document.documentElement.cloneNode(true)
shell.querySelector('#mediaLibrary').textContent='[]'
shell.removeAttribute('data-service')
shell.querySelector('#buildInfo')?.remove()
shell.querySelector('#offlineGames')?.remove()
shell.querySelectorAll('[data-modeling]').forEach(node=>node.remove())
function go(dest,id,back=false){
 if(dest==='catalog'&&!pcHome())dest='home'
 if(dest!=='studio'||guidedProject?.id!==id)guidedProject=null
 const previous=screen==='creation'&&dest==='home'?$('#creation').homeInput:null
 if(dest==='player'&&!lookup(id))return toast('这个版本在本机不可用。')
 if(!back&&dest==='player')historyStack.push({screen,id:screen==='studio'?pid:chosen,y:scrollY})
 else if(!back&&dest!=='player')historyStack=[]
 if(dest==='player')chosen=id
 if(dest==='studio'){pid=id;tab='chat'}
 if(dest==='discover'&&!back){filter=id==='classic'?'classic':'all';search=''}
 if(dest==='mine'&&!back)library='all'
 const created=screen==='home'&&dest==='studio'
 screen=dest;render()
 if(created)pendingIdea=null
 if(previous?.dbkey===dbkey){
  $('#idea').value=previous.idea
  if($('#mode'))$('#mode').value=previous.mode||''
  $('[data-a=aiCreate]').focus({preventScroll:true})
 }
}
function modal(title,body,cls=''){
 game?.blur()
 const d=$('#dialog');d.className=cls
 d.innerHTML=`<div class="modalHead"><h2>${title}</h2>${ib('cancel','close','关闭')}</div>${body}`
 if(!d.open)d.showModal()
}
function help(){
 modal('原型体验指南',`<div class="details"><h3>挖土引水</h3><p>试试“帮小水獭泡温泉，每关 60 秒，接满 30 滴水”。拖动挖开泥土，绕过岩石，连通水源与温泉。</p><h3>海滨羽毛球</h3><p>用“羽毛球，抢 7 分”创作。用 A、D 移动，F 发球或回球，G 扣杀。双人时右方用方向键和 K、L。</p><h3>泡泡对战</h3><p>用“泡泡对战，60 秒，每人两条命”创作，或在首页点《泡泡岛大作战》。1P 用 WASD 和空格，2P 用方向键和回车，P 暂停。手机可用方向盘和彩色泡泡键。</p><h3>从一句话开始</h3><p>选一个灵感示例，或描述场景、操作、时长和数量。创作台可继续用自然语言修改，也可直接调整参数。</p><h3>可识别的规则</h3><p>${Object.values(themes).join("、")}。飞行收集、极限躲避、点选寻宝、贪吃蛇、打砖块、翻牌配对、打地鼠、大鱼吃小鱼和剁鱼挑战。目标物包括${Object.values(items).join("、")}。</p><p>经典玩法支持 10 至 120 秒、1 至 9 条生命，收集和寻宝目标为 1 至 50 个。云港打捞可设 1 至 90 分，点按或按空格出钩，回站才计分。花圃连片可设 2 至 6 种颜色，目标 1 至 360 分。星图连线可设 1 至 16 对，同图案之间沿空格或一圈外沿连接，最多转两次弯。示例“森林里点击 8 只萤火虫，限时 30 秒”。</p> <h3>横版闯关</h3><p>输入“横版跳跃”“躲机关”或“双人闯关”，也可以在首页直接打开模板。每局可挑战 1 至 3 关，时限与生命整局共用。试试“森林双人闯关，60 秒过两关，5 条命”。</p>
 <p>单人用方向键或 A、D、W 移动和跳跃。双人共用一台设备，青色用 A、D、W，橙色用方向键。触屏可同时按住方向和跳跃键。空格暂停。</p>
<h3>互动场景</h3><p>试试“钥匙密室”或“灯塔救援”。在“编辑场景”里摆放 1 至 11 个目标和 1 个终点，设置点击行为、达标数量和限时。</p><h3>发布与二创</h3><p>先试玩当前版本，点中一个目标或操作角色移动。发布到本机发现页后，可导出游玩文件，桌面版可分享 .tbgame 游戏包。允许二创时，接收者能从发布快照建立副本。编辑不会覆盖原作。</p><p class="disclaimer">${cloud?'选择 Agent 团队并明确要求平衡难度后，才会提交描述和必要规则。整单成功按团队标价扣一次积分。失败、修改无变化和直接复制不收费。':'当前为离线模式，仅匹配部分中文关键词。通过服务版可登录并选择创作团队。'} ${projectFiles.enabled?'草稿自动保存在本机。用 Ctrl+S 将标题、版本参数和来源署名另存为 .thinkbeyond 工程，对话不会写入文件。用 Ctrl+O 打开为独立草稿，编辑后请重新保存工程。':'草稿仅保存在当前浏览器，清除数据可能导致丢失。'}</p></div>`)
}
function error(msg){
 const b=$('dialog[open] #err')||$(screen==='studio'&&tab==='params'?'#paramError':screen==='studio'&&tab==='design'?'#designError':'#err')
 if(b){b.textContent=msg;b.scrollIntoView({block:'nearest'})}else toast(msg)
}

function makeProject(q,c,r=null,receipt='',report='',preview=null,initialEffects){
 const problem=verifySpatial(c)
 if(problem)return error(problem)
 const line=r?[...copy(r.line),{id:r.id,title:r.title,v:r.v,author:r.author}]:[]
 const title=r?(r.title.slice(0,16).replace(/[\uD800-\uDBFF]$/,'')+' · 新篇'):isForestDuo(c)?duoRelease.title:isWater(c)?waterTitle:isBadminton(c)?badmintonSeed.title:isDuel(c)?duelSeed.title:isScene(c)?sceneTitle(c):c.mode==='bubble'?bubbleTitle:c.mode==='chop'?fishTitle:(adventures[c.mode]?.title||arcadeInfo[c.mode]?.title||inspirations.find(example=>example.prompt===q)?.title||names[c.theme])
 const p={id:uid(),title,avatar:0,line,versions:[{...copy({cfg:c,effects:r?.effects}),q,note:(r?'已创建独立副本。':'已生成可玩草稿。')+explain(c,r&&diff(r.cfg,c).length?r.cfg:null)}]}
 p.versions[0].ui=gameDesign(r?.ui??(!isForestDuo(c)&&isPlatform(c.mode)?platformDesign:undefined))
 if(receipt)p.versions[0].receipt=receipt
 if(report)p.versions[0].note+=' '+report
 if(initialEffects){
  p.versions[0].effects=initialEffects
  if(!save({...db,projects:[p,...db.projects]}))return false
  go('studio',p.id)
  return true
 }
 if(preview){
  if(!savePreview(preview,{...db,projects:[p,...db.projects]}))return
  return go('studio',p.id)
 }
 db.projects.unshift(p)
 if(r)countUp(r,'forks')
 save();go('studio',p.id)
}
function change(q,c,note,receipt='',design=project().versions[0].ui,from='chat',assistant=false,settings=project().versions[0],preview=null){
 if(editingLocked())return toast('请先停止试玩再编辑草稿。')
 if(!canChange(from))return
 const problem=verifySpatial(c)
 if(problem)return error(problem)
 const p=project(),old=newest(p)
 const ui=gameDesign(design),prior=gameDesign(p.versions[0].ui)
 if(!diff(old,c).length&&JSON.stringify(settings.effects)===JSON.stringify(p.versions[0].effects)&&Object.keys(ui).every(k=>ui[k]===prior[k]))return error('这组设置已在使用中。')
 const text=$('#say').value
 const revision={q,...copy({cfg:c,effects:settings.effects}),ui,note:note||explain(c,old),receipt}
 if(assistant)revision.assistant=true
 if(preview){
  const next={...p,versions:[revision,...p.versions]}
  if(!savePreview(preview,{...db,projects:[next,...db.projects.filter(t=>t!==p)]}))return
  // A saved preview replaces the versions array. Carry its undo stack over only on success.
  pendingInputs.delete(old)
  recordRevision(p,from)
  revisionHistory.set(next.versions,historyFor(p))
  return render(false)
 }
 pendingInputs.delete(old)
 recordRevision(p,from)
 p.versions.unshift(revision)
 if(tab==='params'&&isScene(c))tab='chat'
 if(from!=='chat'&&text)pendingInputs.set(newest(p),{text})
 db.projects=[p,...db.projects.filter(t=>t!==p)]
 save();render(false)
 return true
}
function submitIdea(prompt,kind,source=null){
 const base=source?source.cfg:kind==='create'?defaults:newest(project())
 const forced=kind==='create'?($('#mode')?.value||''):''
 requestGame({kind,prompt,base,forced,source},(cfg,receipt,text=prompt,report='')=>{
  if(kind==='edit')change(text,cfg,'',receipt)
  else makeProject(text,cfg,source,receipt,report)
 })
}
function localGame({prompt,base,forced,guided,kind,source},apply){
 if(kind==='edit'&&canPreview(base)&&(live?.kind==='edit'||previewPlan(prompt,base).tone)){
  return canChange('chat')&&localStudioEdit(prompt)
 }
 if(!guided&&!duoIntent(prompt,base)&&!badmintonIntent(prompt,base,forced)&&!duelIntent(prompt,base,forced)&&!weft.decodeWater(prompt,base,forced))return localIdea(prompt,kind,source,base,forced)
 if(guided&&!prompt)return apply(base,'',prompt)
 // Parse the supplement on its own so a valid preset cannot mask an unknown request.
 const {cfg,error:problem}=decode(prompt,base,guided?'':forced)
 if(problem)return error(problem)
 if(guided&&(cfg.mode!==base.mode||cfg.theme!==base.theme||cfg.item!==base.item)){
  return error('补充想法与所选分类或风格冲突。请调整选项，或只补充时长、数量等规则。')
 }
 if(guided&&cfg.mode==='avoid'&&cfg.target!==base.target){
  return error('生存玩法没有收集目标，请调整时长、生命数或速度。')
 }
 apply(cfg,'',prompt)
}
// Recommendations are example prompts, not additional GameSpec fields. Only
// matches from the creator's words and selections count as explicit answers.
const guideExamples={
 tap:'森林，点击 8 只萤火虫，30 秒',
 collect:'云海，收集 10 颗星星，45 秒',
 avoid:'霓虹城市，躲避尖刺，坚持 30 秒'
}
function guideBase(mode,original){
 const {cfg,options,sources}=weft.analyzeCreation(guideExamples[mode],mode)
 for(const key in sources)sources[key]=original?'inherited':'recommended'
 return {cfg:original?copy(original):cfg,sources,options}
}
function guideSet(candidate,key,value){
 const cfg={...candidate.cfg,[key]:value}
 const options=key==='mode'?weft.analyzeCreation('',value).options:candidate.options
 return {cfg,options,sources:{...candidate.sources,[key]:'explicit'}}
}
function guideMerge(previous,heard){
 const mode=heard.sources.mode==='explicit'?heard.cfg.mode:previous?.cfg.mode||'tap'
 const result=guideBase(mode)
 for(const key in result.sources){
  const from=heard.sources[key]==='explicit'?heard:previous?.sources[key]==='explicit'?previous:null
  if(from){
   result.cfg[key]=from.cfg[key]
   result.sources[key]='explicit'
  }
 }
 if(result.sources.item==='recommended'&&result.cfg.theme==='wood'&&mode==='collect')result.cfg.item='light'
 // An explicit short timer may need Rust's smaller recommended count.
 if(result.sources.target==='recommended'&&validate(result.cfg)){
  const fit=weft.analyzeCreation(result.cfg.time+' 秒',mode)
  if(fit.cfg)result.cfg.target=fit.cfg.target
 }
 return result
}
function guideQuestion(candidate){
 const {sources,options}=candidate
 if(sources.mode==='recommended')return 'mode'
 const goal=options.fields.includes('target')?'target':'time'
 return sources[goal]==='recommended'?goal:'review'
}
function guideText(text){
 // Expand the short button wording into the verb understood by the parser.
 return text.normalize('NFKC').replace(/点(?=\s*(?:\d|[一二两三四五六七八九十]|萤火虫|星星|宝石|信封))/g,'点击')
}
function guideRead(text,selected){
 const q=guideText(text)
 const result=weft.analyzeCreation(q,selected)
 if(!result.error)return result
 // A rejected analysis intentionally returns no fields. Ask Rust twice with
 // one relaxed value to recover the two requested values for a preview.
 if(result.error.includes('时间太短')){
  const timed=weft.analyzeCreation(q+'，目标改为 1 个',selected)
  const counted=weft.analyzeCreation(q+'，限时 120 秒',selected)
  if(timed.cfg&&counted.cfg&&timed.sources.time==='explicit'&&counted.sources.target==='explicit'){
   return guideSet(timed,'target',counted.cfg.target)
  }
 }
 return result
}
function guideStart(direct=false){
 const q=$('#idea').value.trim(),selected=$('#mode')?.value||''
 if(direct&&q){
  const legacy=decode(q,defaults,selected)
  if(legacy.cfg&&!guidedModes.includes(legacy.cfg.mode))return false
  if(duoIntent(q,defaults)||sceneIntent(q,defaults)||badmintonIntent(q,defaults,selected)||duelIntent(q,defaults,selected)||
   /3d|三维/i.test(q.normalize('NFKC'))||weft.decodeWater(q,defaults,selected))return false
 }
 const heard=q||selected?guideRead(q,selected):null
 if(direct&&heard?.error?.includes('引导创作目前支持'))return false
 if(direct&&heard?.cfg){
  const candidate=guideMerge(null,heard)
  if(guideQuestion(candidate)==='review'&&!validate(candidate.cfg)){
   const analysis=analyzeIdea(guideText(q),defaults,selected)
   if(analysis.coverage?.ignored.length||analysis.coverage?.unsupported.length)return false
   makeProject(q,candidate.cfg,null,'',coverageText(analysis.coverage))
   return true
  }
 }
 openGuide(null,{q,selected,heard})
 return true
}
function openGuide(draft,{q='',selected='',heard,patch}={}){
 if(editingLocked()||generating||draft&&!canChange('guide'))return
 const revision=draft?.versions[0],base=revision&&copy(revision.cfg)
 if(base&&!guidedModes.includes(base.mode))return
 const dialog=$('#dialog'),stack=[]
 const stored=()=>{
  try{return volatile?null:localStorage.getItem(dbkey)}catch{return null}
 }
 modal(base?'改一项再玩':'带我做一局','<form id="guided" aria-labelledby="guideQuestion"></form>','guidedDialog')
 const form=$('#guided')
 let view,committed=false,thinking
 dialog.addEventListener('close',()=>thinking?.abort(),{once:true})
 function active(){return !committed&&dialog.open&&form.isConnected&&!editingLocked()&&!generating}
 function show(next,remember=true){
  thinking?.abort()
  if(remember&&view){
   const answer=$('#guideAnswer')
   if(answer)view.input=answer.value
   stack.push(view)
  }
  view=next
  view.idea=q
  form.dataset.step=view.step
  form.innerHTML=guidePanel(view,base,stack.length>0)
  dialog.scrollTop=0
  $('#guideQuestion').focus({preventScroll:true})
  if(!base&&view.words&&view.choices.length&&!view.advice&&['mode','target','time','fix'].includes(view.step)){
   thinking=new AbortController()
   suggestGuideChoice(form,view,thinking.signal)
  }
 }
 function warn(message){
  $('#guideError').textContent=message
  $('#guideError').scrollIntoView({block:'nearest'})
 }
 function offer(id,label,go,detail=''){return {id:String(id),label,go,detail}}
 function preview(candidate,step='review',notice='',words=''){
  const problem=validate(candidate.cfg)
  if(problem)return repair(candidate,problem)
  const choices=[],c=candidate.cfg
  if(base&&step==='review'&&!diff(base,c).length){
   step='adjust'
   notice=notice||'原稿已在使用这组设置。'
  }
  if(step==='mode'){
   for(const mode of ['tap','collect','avoid'].filter(m=>candidate.options.modes.includes(m))){
    const next=guideMerge(candidate,weft.analyzeCreation('',mode))
    const name=items[next.cfg.item]
    const label={tap:'看到'+name+'就点亮它',collect:'飞过去收集'+name,avoid:'躲开红色尖刺'}[mode]
    // The option names a scene and, for the two collection modes, an item.
    // Accepting it is distinct from skipping to the recommendations.
    next.sources.theme='explicit'
    if(next.options.fields.includes('item'))next.sources.item='explicit'
    choices.push(offer(mode,label,()=>preview(next,guideQuestion(next),'',words),guideActionHint(next.cfg)))
   }
  }else if(step==='time'||step==='target'){
   const values=step==='time'?[30,45,60]:[...new Set([c.target,8,12])]
   for(const value of values){
    const next=guideSet(candidate,step,value)
    if(!validate(next.cfg))choices.push(offer(value,guideValue(next.cfg,step),()=>preview(next),guideGoalHint(c,step,value,values)))
   }
  }else if(step==='adjust'||step==='difficulty'){
   const suggest=(key,value)=>{
    const next=guideSet(candidate,key,value)
    if(value!==undefined&&value!==c[key]&&!validate(next.cfg))choices.push(offer(key,
     guideValue(c,key)+' 改为 '+guideValue(next.cfg,key),()=>preview(next),guideChangeHint(key)))
   }
   if(step==='difficulty'){
    suggest('time',[30,45,60,90,120].find(t=>t>c.time))
    suggest('target',[12,8,5,3,1].find(n=>n<c.target))
   }else{
    if(candidate.options.fields.includes('target')&&(c.time<120||c.target>1)){
     choices.push(offer('late','来不及',()=>preview(candidate,'difficulty'),'多给一点时间，或少找一些'))
    }
    if(c.speed>1)suggest('speed',c.speed-1)
    else suggest('lives',c.lives+1)
   }
  }
  show({candidate,step,choices,notice,words})
 }
 function edit(field){
  const {candidate}=view
  const options={mode:candidate.options.modes,theme:Object.keys(themes),item:Object.keys(items),speed:[1,2,3]}
  const choices=(options[field]||[]).map(value=>{
   const next=guideSet(candidate,field,value)
   return offer(value,guideValue(next.cfg,field),()=>preview(next),value===candidate.cfg[field]?'当前选择':'')
  })
  show({candidate,step:'edit',field,choices})
  $('#guideAnswer')?.select()
 }
 function repair(candidate,problem,raw='',prior,forced){
  const choices=[],limit=problem.match(/降至\s*(\d+)\s*个以内/)
  if(limit){
   const fewer=guideSet(candidate,'target',Number(limit[1]))
   const longer=[30,45,60,90,120].map(t=>guideSet(candidate,'time',t)).find(n=>!validate(n.cfg))
   for(const next of [fewer,longer]){
    if(next&&!validate(next.cfg))choices.push(offer(next===fewer?'target':'time',desc(next.cfg),()=>preview(next,guideQuestion(next))))
   }
  }
  if(!raw&&!choices.length&&view)return warn(problem)
  show({candidate,step:'fix',problem,raw,choices,prior,forced})
 }
 function read(raw,prior,forced='',answer=guideRead(raw,forced)){
  if(answer.cfg){
   const next=guideMerge(prior,answer)
   const problem=validate(next.cfg)
   if(problem)return repair(next,problem,raw,prior,forced)
   return preview(next,guideQuestion(next),'',raw)
  }
  const choices=[]
  let problem=answer.error
  const cleaned=raw.replace(/两个人|双人|两人|二人|2人|多人|联网|联机|在线/g,'').trim()
  if(cleaned!==raw){
   const local=guideRead(cleaned,forced)
   if(local.cfg){
    const next=guideMerge(prior,local)
    problem='暂不支持双人或联网。可以保留'+Object.keys(next.sources).filter(k=>next.sources[k]==='explicit').map(k=>guideValue(next.cfg,k)).join('、')+'。'
    choices.push(offer('single','先做单人版',()=>read(cleaned,prior,forced,local)))
   }
  }else if(forced&&/不一致|极限躲避/.test(problem)){
   const written=guideRead(raw)
   if(written.cfg){
    const other=guideMerge(prior,written)
    other.sources.mode='explicit'
    const manual=guideSet(other,'mode',forced)
    for(const next of [manual,other]){
     choices.push(offer(next.cfg.mode,modes[next.cfg.mode],()=>preview(next,guideQuestion(next)),
      next.cfg.mode==='avoid'?'只躲尖刺，不计收集数量':desc(next.cfg)))
    }
   }
  }
  if(!choices.length){
   for(const mode of ['tap','collect','avoid']){
    const example=guideExamples[mode]
    choices.push(offer(mode,example,()=>read(example,null),'改用这个示例'))
   }
  }
  show({step:'fix',candidate:prior||guideBase('tap'),problem,raw,choices,prior,forced,words:raw})
 }
 function confirm(){
  const {candidate,step}=view
  if(step!=='review'||!active())return
  const {cfg}=candidate
  const problem=validate(cfg)
  if(problem)return repair(candidate,problem)
  // Another tab may have advanced this draft while the card was open.
  const current=stored()
  if(!volatile&&current!==storedDrafts){
   let latest
   const previousIssue=storageIssue
   try{
    latest=readLibrary(current)
    if(storageIssue||draft&&!latest.projects.some(p=>p.id===draft.id))return warn(changedElsewhere)
   }catch{return warn(unreadable)}finally{storageIssue=previousIssue}
   db=latest
   storedDrafts=current
  }
  if(draft){
   const p=project(),changes=diff(base,cfg)
   if(!changes.length)return warn('还没有修改规则。')
   if(p?.id!==draft.id)return warn('原稿已切换，请关闭后重试。')
   if(p.versions[0]!==revision||diff(base,newest(p)).length){
    render(false)
    if(!guidedModes.includes(newest(p).mode))return toast('原稿玩法已变化，已刷新创作台。')
    return openGuide(p,{patch:Object.fromEntries(changes.map(k=>[k,cfg[k]]))})
   }
  }
  if(draft&&!canChange('guide'))return warn(pendingReason()||'请先停止试玩。')
  committed=true
  if(draft)change('调整'+diff(base,cfg).map(k=>labels[k]).join('、'),cfg,'','',undefined,'guide')
  else{
   makeProject(q||'带我做一局 · '+desc(cfg),cfg)
   if(!dialog.open)guidedProject=project()
  }
  if(!dialog.open)game.start()
 }
 form.onclick=e=>{
  const button=e.target.closest('[data-a]')
  if(!button||!active())return
  const {a,id}=button.dataset
  if(a==='guidePick')view.choices.find(choice=>choice.id===id)?.go()
  if(a==='guideField')edit(id)
  if(a==='guideBack'&&stack.length)show(stack.pop(),false)
  if(a==='guideSkip')return view.suggestion?view.suggestion.go():preview(view.candidate)
  if(a==='guideConfirm')confirm()
 }
 form.onsubmit=e=>{
  e.preventDefault()
  if(!active())return
  const {step,candidate,field}=view
  let raw=$('#guideAnswer')?.value.trim()
  if(!raw)return warn('请输入一个答案，或选择上面的选项。')
  if(step==='edit')return preview(guideSet(candidate,field,Number(raw)))
  if(step==='fix')return read(raw,view.prior,/改成|换成|改为/.test(raw)?'':view.forced)
  if(/^[0-9０-９一二三四五六七八九十两]+$/.test(raw)){
   if(step==='time')raw+=' 秒'
   if(step==='target')raw+=' 个'
  }
  const forced=step==='mode'||/改成|换成|改为/.test(raw)?'':candidate.cfg.mode
  read(raw,candidate,forced)
 }
 if(base){
  let candidate=guideBase(base.mode,base)
  if(patch){
   for(const [key,value] of Object.entries(patch))candidate=guideSet(candidate,key,value)
   preview(candidate,'review','原稿已更新。已按最新版本刷新差异，请重新确认。')
  }else preview(candidate,'adjust')
 }else if(heard)read(q,null,selected,heard)
 else preview(guideBase('tap'),'mode')
}
$('#dialog').addEventListener('close',e=>{
 if(!e.target.open)$('#guided')?.remove()
})
function applyPrompt(create){
 if(create&&screen==='creation')return $('#creation').requestSubmit()
 if(!create&&editingLocked())return error('请先停止试玩，再应用修改。')
 const t=$(create?'#idea':'#say')
 const q=t.value.trim()
 if(create&&!cloud&&guideStart(true))return
 if(!q){t.focus();return error(create?'写下游戏想法，或点选一个灵感示例。':'请描述想修改的内容。')}
 if(!create&&live?.remote)return error('请先应用或放弃这轮预览。')
 if(!create&&!cloud&&canPreview(previewBase())){
  const plan=previewPlan(q,previewBase())
  if(live||plan.tone||plan.keepTime||plan.keepTarget)return canChange('chat')&&localStudioEdit(q)
 }
 submitIdea(q,create?'create':'edit')
}
function remix(r){
 if(!r?.allow)return toast('此作品仅开放游玩。')
 const platform=isPlatform(r.cfg.mode)
 const edits=isForestDuo(r.cfg)?duoEdits(r.cfg):isWater(r.cfg)?waterEdits:isBadminton(r.cfg)?badmintonEdits(r.cfg):isDuel(r.cfg)?duelEdits:r.cfg.mode==='bubble'?bubbleEdits:r.cfg.mode==='chop'?fishEdits:isScene(r.cfg)?sceneEdits(r.cfg):platform?['只玩一关','换成霓虹城市','速度慢一点']:arcadeInfo[r.cfg.mode]?.hints||['深海收集 8 颗宝石','改成 30 秒躲避挑战','森林里点击 12 只萤火虫']
 modal('二创这个版本',`<form id="fork" data-id="${esc(r.id)}"><div class="sourceCard"><div class="mini" style="background-image:url(${posterFor(r.cfg)})">${badgeArt(r.cfg)}</div><div><b>${esc(r.title)} · v${r.v}</b><p>${esc(r.author)} · ${modeName(r.cfg)}</p></div></div>
 <label>你想怎么改？<textarea id="forkidea" maxlength="240" rows="3" placeholder="比如，${isForestDuo(r.cfg)?edits.slice(0,2).join('，'):isWater(r.cfg)?waterEdits[0]:isBadminton(r.cfg)?edits.join("，"):isScene(r.cfg)?'限时 60 秒，目标改为 1 个':platform?'只玩一关，给我 5 条命':arcadeInfo[r.cfg.mode]?.hints[0]||'换成森林，点击 12 只萤火虫'}。留空可直接复制。"></textarea></label>
 <p id="forkDiff" class="changePreview" role="status" hidden></p>
 <div class="suggest">${chips(edits,'forkHint')}</div>${modelBar('remix')}<div id="err" class="error" role="alert"></div>
 <p class="disclaimer">将新建独立草稿，保留来源和作者署名。原作内容不会改变。</p><button class="btn primary wide" type="submit">${icon('branch')}创建二创副本</button></form>`)
}
function publish(){
 if(editingLocked())game.test.stop()
 const p=project(),r=current(p),c=newest(p)
 const pending=pendingReason()
 if(pending)return modal('发布前请检查修改',`<p>${pending}</p>`+(pending===staleMessage?'':btn('inspectPending','查看修改','btn primary wide')))
 if(!playtested.has(p.versions[0])){
  return modal('先试玩当前版本',`<p>发布前请先${isWater(c)?'在泥土上拖动，挖出一条水道':isBadminton(c)?'按击球键发球':isForestDuo(c)||isDuel(c)?'用键盘或触屏按键操作任一角色':c.mode==='chop'?'在砧板上落一刀':c.mode==='bubble'?'开始对战并移动或放泡泡':isSpatial(c)?'靠近目标并按 E 或点交互，完成一次拾取或点亮':arcadeInfo[c.mode]?guide(c):isScene(c)||c.mode==='tap'?'点中一个目标':isPlatform(c.mode)?'用方向键或屏幕按键移动或跳跃':'拖动画面或按方向键移动角色'}。修改或重新打开页面后需要再次试玩。</p>${btn('tryRevision',icon('play')+'开始试玩','btn primary wide')}`)
 }
 modal('发布游戏',`<form id="publishForm">
 <div class="sourceCard"><div class="mini" style="background-image:url(${posterFor(c)})">${badgeArt(c)}</div><div><b>${modeName(c)} · 发布版 v${(r?.v||0)+1}</b><p>${desc(c)}</p></div></div>
 <p class="publishCheck">试玩已通过 · 署名 ${esc(me)} · 仅发布到本机</p>
 <label>游戏名称<input name="title" value="${esc(p.title)}" maxlength="24" required></label>
 <label>玩法简介<textarea name="intro" maxlength="160" rows="2" required>${esc(r&&r.rev===p.versions.length?r.intro:desc(c)+'。'+guide(c)+'。')}</textarea></label>
 <label class="checkRow"><input type="checkbox" name="allow" ${r?.allow?'checked':''}><span><b>允许其他玩家二创</b><small>副本保留来源和署名。离线许可表达作者意愿，无法限制文件复制。</small></span></label>
 ${lineage(p)}<label class="checkRow"><input type="checkbox" name="confirm" required><span>我已试玩并确认有权发布本版本的内容。</span></label>
 <div id="err" class="error" role="alert"></div>
 <button class="btn primary wide" type="submit">${icon('publish',17)}发布到本机发现页</button><small class="footnote">离线模拟发布 · 仅在本机可见</small>
 </form>`)
 $('#publishForm').revision=p.versions[0]
}
function submitRelease(f,exportOnly=false){
 if(editingLocked())return
 const p=project(),cfg=newest(p),o=new FormData(f),title=o.get('title').trim(),intro=o.get('intro').trim()
 if(f.revision!==p.versions[0])return error(staleMessage)
 const pending=pendingReason()
 if(pending)return error(pending)
 if(!title||!intro)return error('请输入有效的名称和简介。')
 if(!playtested.has(p.versions[0]))return error('当前版本还未试玩，请先操作游戏再发布。')
 const problem=validate(cfg)||verifySpatial(cfg)
 if(problem)return error(problem)
 const v=(current(p)?.v||0)+1
 let effects
 if(supportsEffects(cfg))try{
  const {effects:bindings={schemaVersion:1}}=p.versions[0]
  effects=weft.normalizeEffects(bindings,true)
  mediaSelection(effects)
 }catch(err){return error('特效无法发布，请检查特效设置。'+err.message)}
 const r={id:uid(),pid:p.id,v,rev:p.versions.length,author:me,avatar:0,title,intro,cfg:copy(cfg),...(effects===undefined?{}:{effects}),allow:o.has('allow'),line:copy(p.line),plays:0,forks:0}
 r.ui=gameDesign(p.versions[0].ui)
 if(exportOnly)return exportGame(r)
 const projects=db.projects.map(item=>item===p?{...p,title}:item)
 if(!save({...db,projects,releases:[r,...db.releases]})){
  if(!f.elements.exportOnly){
   const label=projectFiles.enabled?'仅导出游戏包':'仅导出游玩页'
   f.insertAdjacentHTML('beforeend',`<button class="btn wide" name="exportOnly">${icon('download',16)}${label}</button>`)
  }
  return error('未发布。'+storageIssue+' 可以重试，或仅导出当前版本。')
 }
 $('.projectName strong').textContent=title
 modal('已发布到本机发现页',`<div class="sourceCard"><div class="mini" style="background-image:url(${posterFor(cfg)})">${badgeArt(cfg)}</div><div><b>${esc(title)} · v${v}</b><p>${r.allow?'允许二创':'仅游玩'} · ${esc(me)}</p></div></div>
 <p class="disclaimer">作品已保存为独立快照。${projectFiles.enabled?'把 .tbgame 游戏包发给朋友，在思无界中导入即可游玩':'导出单文件后，他人可离线游玩'}${r.allow?'并二创':''}。文件不含你的对话和草稿。</p>
 ${cloud?btn('review',icon('cloud')+'提交在线审核','btn wide primary',r.id)+'<small class="footnote">审核通过后可获得在线分享链接</small>':''}
 ${btn('play',icon('play',16)+'查看游戏',cloud?'btn wide':'btn wide primary',r.id)}${btn('export',icon('download',16)+(projectFiles.enabled?'分享游戏包':'导出游玩页'),'btn wide',r.id)}`)
}
// Project only public fields. Other spec versions go through strict Rust validation.
function publicRelease({id,pid,v,rev,author,avatar,title,intro,cfg,ui,effects,allow,line,plays,forks}){
 const {theme,mode,time,target,lives,speed,item}=cfg
 const structured=isScene(cfg)||isDuel(cfg)||isWater(cfg)||isBadminton(cfg)||
  (mode==='duo'&&('version' in cfg||'level' in cfg))
 return {id,pid,v,rev,author,avatar,title,intro,
  cfg:structured?cfg:{theme,mode,time,target,lives,speed,item},
  ui:ui===undefined?undefined:gameDesign(ui),
  effects:effects==null?effects:weft.normalizeEffects(effects),allow,
  line:line.map(({id,title,v,author})=>({id,title,v,author})),plays,forks}
}
function exportGame(source){
 let r
 let selected
 try{
  r=publicRelease(source)
  selected=isSpatial(r.cfg)?spatialMedia(r.cfg):mediaSelection(r.effects)
 }catch(err){return toast(err.message)}
 const problem=validate(r.cfg)||verifySpatial(r.cfg)
 if(problem)return toast(problem)
 if(projectFiles.enabled)return projectFiles.share(r)
 const documentCopy=shell.cloneNode(true)
 documentCopy.querySelector('#mediaLibrary').textContent=JSON.stringify(selected).replace(/</g,'\\u003c')
 documentCopy.querySelector('#kitData')?.remove()
 const assets=isSpatial(r.cfg)?spatialAssets():{}
 documentCopy.querySelector('#models').textContent=JSON.stringify(Object.fromEntries(
   [...modelRefs(r.cfg).keys()].map(name=>[name,assets[name]])))
 documentCopy.querySelector('#gift').textContent=JSON.stringify(r).replace(/</g,'\\u003c')
 documentCopy.querySelector('title').textContent=r.title+' · 思无界 ThinkBeyond'
 const blob=new Blob(['<!DOCTYPE html>\n'+documentCopy.outerHTML],{type:'text/html;charset=utf-8'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download='ThinkBeyond-'+r.title.replace(/[\\/:*?"<>|]/g,'_')+'-v'+r.v+'.html'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function versions(){
 const p=project()
 modal('版本记录',`<p>恢复会新增一个草稿版本，已发布的游戏保持不变。</p><div class="listing">${p.versions.map((v,i)=>`<div class="ver"><div><b>v${p.versions.length-i} · ${themeName(v.cfg)} · ${modeName(v.cfg)}</b><p>${esc(v.q)}</p></div>${!i?tag('当前版本'):btn('restore','恢复','btn',String(i))}</div>`).join('')}</div>`)
}
const actions={
 undoAssistant,
 ...serviceActions,
 undoPreview,
 ...projectFiles.actions,
 aiCreate(){
  const homeInput={dbkey,idea:$('#idea').value,mode:$('#mode')?.value}
  go('creation')
  $('#creation').homeInput=homeInput
  $('#idea').value=homeInput.idea
 },
 ...desktopUpdates.actions,
 home(id,b){if(b?.closest('.workspaceSwitch'))return switchWorkspace('home');go('home')},
 modeling(){if(screen!=='modeling'&&!gift&&$('#modelScript'))go('modeling')},
 catalog(){switchWorkspace('catalog')},friendGame(id){go('player',id)},ideas:showIdeas,
 discover(){go('discover')},classics(){go('discover','classic')},mine(){go('mine')},help,
 back(){
  const previous=historyStack.pop()
  if(!previous)return go('discover')
  go(previous.screen,previous.id,true)
  scrollTo(0,previous.y)
 },
 favorite:toggleFavorite,
 another(){
  if(['discover','mine'].includes(historyStack.at(-1)?.screen))actions.back()
  else go('discover')
 },
 filter(id){filter=id;render(false)},library(id){library=id;render(false)},clear(){go('discover')},
 duelHint(){$('#idea').value=duelExample;$('#err').textContent='';$('#idea').focus()},
 inspire(i){for(const b of $$('.starter'))b.classList.toggle('selected',b.dataset.id===String(i));$('#idea').value=hints[i];$('#err').textContent='';$('#idea').focus()},
 waterHint(){$('#idea').value=waterIdea;$('#err').textContent='';$('#idea').focus()},
 duoHint(){$('#idea').value=duoRelease.title;$('#err').textContent='';$('#idea').focus()},
 badmintonHint(){$('#idea').value=badmintonExample;$('#err').textContent='';$('#idea').focus()},
 template(mode){
  if(mode==='bubble')return makeProject('泡泡对战，90 秒，每人三条命',bubbleEdition.cfg)
  if(mode==='chop')return makeProject('剁鱼，30 秒命中 12 刀',fishEdition.cfg)
  makeProject(adventures[mode].prompt,arcade.find(r=>r.id===mode).cfg)
 },
 kitStart(){
  const cfg=JSON.parse($('#kitData')?.textContent||'{}').example
  if(cfg)makeProject('海岛逃生',cfg)
 },
 sceneHint(i){$('#idea').value=sceneExamples[i];$('#err').textContent='';$('#idea').focus()},
 sceneEdit(){
  const p=project(),revision=p.versions[0]
  if(!isScene(revision.cfg))return
  const openEditor=revision.cfg.behaviors&&isSpatial(revision.cfg)?openWorkshop:isSpatial(revision.cfg)?openSpatialEditor:openSceneEditor
  openEditor(revision.cfg,cfg=>{
   if(project()!==p||p.versions[0]!==revision)return error('草稿已更新，请重新打开编辑器。')
   if(!diff(revision.cfg,cfg).length){$('#dialog').close();return}
   change('编辑场景与通关规则',cfg,'','',revision.ui,'scene')
  })
 },
 tryRevision(){$('#dialog').close();game.start()},
 guided(){guideStart()},adjust(){openGuide(project())},
 random(){actions.inspire(dice++%hints.length)},create(){applyPrompt(true)},send(){applyPrompt(false)},
 play(id){go('player',id)},open(id){go('studio',id)},remix(id){remix(lookup(id))},
 forkHint(id,b){$('#forkidea').value=b.innerText;$('#forkidea').focus();$('#fork #err').textContent='';reviewFork()},
 replay(){game.test?.replay()},
 replayPause(){game.test?.toggle()},replayStep(){game.test?.step()},
 run(){game.start()},pause(){game.pause()},restart(){game.restart()},retry(){game.restart()},
 full(){game.expand()},exitGame(){game.exit()},settings(){game.settings()},
 ...studioActions,
 resetDesign(){
  $('#design').outerHTML=designForm(designDefaults)
  previewDesign($('#design'));rememberInputs()
 },
 previewIntro(){
  if(game.active)return error('请先停止试玩，再预览开场。')
  game.previewIntro()
 },
 source(){modal('二创来源',lineage(project())+'<p>副本保留所有上游版本的署名。导出时只附带来源信息。</p>')},
 discardParams(){
  $('#params').outerHTML=params(newest(project()))
  syncMode($('#params').elements.mode,false);clearEditorErrors()
  rememberInputs();$('#params [name]').focus()
 },
 suggest(id,b){$('#say').value=b.innerText;$('#say').focus();$('#err').textContent='';rememberInputs()},
 effects:editEffects,
 spatialEffects(){if(canChange('effects'))browseEffects('',null,'spatial',project())},
 fxBrowse(id){browseEffects(id)},
 mediaBrowse(id){browseEffects('',null,id)},
 history:versions,restore(i){const p=project(),v=p.versions[i];$('#dialog').close();showPanel('chat');change('恢复到草稿 v'+(p.versions.length-i),v.cfg,'已恢复规则与界面。'+explain(v.cfg),'',gameDesign(v.ui),'restore',false,v)},
 publish,export(id){exportGame(lookup(id))},
 rename(){modal('重命名草稿',`<form id="rename"><label>游戏名称<input name="title" value="${esc(project().title)}" maxlength="24" required></label><div id="err" class="error"></div><button class="btn primary wide">保存名称</button></form>`)},
 cancel(){$('#dialog').close()}
}
function positionModels(){
 const popup=$('.modelPopup:not([hidden])')
 if(!popup)return
 const {top,bottom}=popup.parentElement.getBoundingClientRect()
 const above=top-20,below=innerHeight-bottom-20
 popup.classList.toggle('above',below<Math.min(360,popup.scrollHeight)&&above>below)
 popup.style.maxHeight=Math.max(120,Math.min(420,popup.classList.contains('above')?above:below))+'px'
}
function toggleModels(open,restore=false){
 const popup=$('.modelPopup'),trigger=$('.modelTrigger')
 if(!popup)return
 popup.hidden=!open
 trigger.setAttribute('aria-expanded',String(open))
 if(open){
  const search=popup.querySelector('input')
  if(search)search.value=''
  for(const item of $$('.modelPopup :is([data-model],[data-team])'))item.hidden=false
  positionModels()
  const initial=search||popup.querySelector('[aria-checked=true]')||popup.querySelector('[data-model],[data-team]')
  initial.focus()
 }else if(restore)trigger.focus()
}
window.addEventListener('resize',positionModels)
for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
 if(!e.target.closest('.modelBar.home')&&$('.modelPopup:not([hidden])'))toggleModels(false)
})
document.addEventListener('keydown',e=>{
 if(e.isComposing||!e.target.closest('.modelBar.home'))return
 const open=$('.modelTrigger')?.getAttribute('aria-expanded')==='true'
 if(e.key==='Escape'&&open){e.preventDefault();toggleModels(false,true);return}
 const input=e.target.matches('input')
 if(!['ArrowDown','ArrowUp'].includes(e.key)&&(input||!open||!['Home','End'].includes(e.key)))return
 e.preventDefault()
 if(!open){toggleModels(true);return}
 const items=$$('.modelPopup [role=menu] button:not(:disabled):not([hidden])')
 const i=items.indexOf(e.target)
 if(i===0&&e.key==='ArrowUp'&&$('.modelPopup input'))return $('.modelPopup input').focus()
 const next={Home:0,End:-1,ArrowUp:i<1?-1:i-1,ArrowDown:(i+1)%items.length}
 items.at(next[e.key])?.focus()
})
document.addEventListener('click',e=>{
 if(generating)return
 if(e.target.closest('.modelGuide'))toggleModels(false,true)
 if(e.target.closest('.modelTrigger'))return toggleModels($('.modelPopup').hidden)
 const item=e.target.closest('.modelPopup [role=menu] button')
 if(item){
  toggleModels(false,true)
  if(item.hasAttribute('data-team')||item.hasAttribute('data-model')){
   if(item.hasAttribute('data-team'))serviceActions.chooseTeam?.(item.dataset.team)
   else serviceActions.chooseModel?.(item.dataset.model)
   $('.modelTrigger').focus()
   return
  }
 }
 const b=e.target.closest('[data-a]')
 if(live?.kind==='edit'&&b&&['publish','history','params','design','rename'].includes(b.dataset.a)){
  return toast('请先应用或放弃这轮预览。')
 }
 if(b&&editingLocked()&&((b.closest('.assistant')&&!['chat','params','design'].includes(b.dataset.a))||['history','rename','restore','sceneEdit','send'].includes(b.dataset.a))){
  if(b.dataset.a==='send')error('请先停止试玩，再应用修改。')
  return
 }
 if(b&&Object.hasOwn(actions,b.dataset.a))actions[b.dataset.a](b.dataset.id,b)
 if(e.target===$('#dialog')){let r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}
})
function clearEditorErrors(){
 for(const field of $$('#params [aria-invalid]'))field.removeAttribute('aria-invalid')
 for(const box of $$('.assistant .error'))box.textContent=''
}
document.addEventListener('focusin',e=>{if(e.target.closest('.assistant'))game?.blur()})
document.addEventListener('input',e=>{
 if(e.target.matches('.modelPopup input')){
  const q=e.target.value.trim().toLowerCase()
  for(const item of $$('.modelPopup :is([data-model],[data-team])'))item.hidden=!item.querySelector('.modelInfo').textContent.toLowerCase().includes(q)
  positionModels()
 }
 if(e.target.id==='forkidea')reviewFork()
 if(e.target.id==='search'){search=e.target.value;$('#results').innerHTML=results()}
 if(editingLocked()&&e.target.closest('.assistant'))return
 if(e.target.closest('.assistant')){
  game?.blur()
  clearEditorErrors()
  if(e.target.form?.id==='design')previewDesign(e.target.form)
  if(e.target.name==='mode')syncMode(e.target)
  if(e.target.name==='item')syncMode(e.target.form.elements.mode,false)
  rememberInputs()
  return
 }
 const n=e.target.closest('form,#app')?.querySelector('#err');if(n)n.textContent=''
})
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.key!=='Enter'||e.shiftKey)return
 if(['idea','say'].includes(e.target.id)){e.preventDefault();applyPrompt(e.target.id==='idea')}
})
document.addEventListener('submit',e=>{
 e.preventDefault()
 if(generating)return
 let f=e.target
 if(editingLocked()&&['params','design','rename','publishForm'].includes(f.id))return error('请先停止试玩，再应用修改。')
 const o=new FormData(f)
 if(f.id==='accountForm')return authenticate(f)
 if(f.id==='creation')return createSelection(f)
 if(f.id==='publishForm')submitRelease(f,e.submitter?.name==='exportOnly')
 if(f.id==='design'){
   const ui=readDesign(f)
   change('调整游戏界面',newest(project()),'已应用'+designOptions.skin[ui.skin]+'风格，操作按钮位于'+designOptions.dock[ui.dock]+'。','',ui,'design')
 }
 if(f.id==='rename'){
   const s=o.get('title').trim();if(!s)return error('名称不能为空。')
   project().title=s;save();$('.projectName strong').textContent=s;$('#dialog').close()
 }
 if(f.id==='fork'){
   if(live?.kind==='remix')return
   const r=lookup(f.dataset.id);if(!r?.allow)return
   const q=$('#forkidea').value.trim()
   if(!q)makeProject(`基于《${r.title}》创建副本`,r.cfg,r)
   else submitIdea(q,'remix',r)
 }
 if(f.id==='params')applyRules()
})
startEditor()
