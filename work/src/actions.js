// Keep a pristine scaffold so only a single published snapshot travels in a shared file.
const shell=document.documentElement.cloneNode(true)
shell.removeAttribute('data-service')
shell.querySelector('#buildInfo')?.remove()
function go(dest,id,back=false){
 if(!back&&dest==='player')historyStack.push([screen,chosen,pid])
 else if(!back&&dest!=='player')historyStack=[]
 if(dest==='player')chosen=id
 if(dest==='studio'){pid=id;tab='chat'}
 if(dest==='discover'&&!back){filter=id==='classic'?'classic':'all';search=''}
 if(dest==='mine'&&!back)library='all'
 screen=dest;render()
}
function modal(title,body,cls=''){
 game?.blur()
 const d=$('#dialog');d.className=cls
 d.innerHTML=`<div class="modalHead"><h2>${title}</h2>${ib('cancel','close','关闭')}</div>${body}`
 if(!d.open)d.showModal()
}
function help(){
 modal('原型体验指南',`<div class="details"><h3>从一句话开始</h3><p>选一个灵感示例，或描述场景、操作、时长和数量。创作台可继续用自然语言修改，也可直接调整参数。</p><h3>可识别的规则</h3><p>云海、森林、霓虹城市、深海。飞行收集、极限躲避、点选寻宝、贪吃蛇、打砖块、翻牌配对、打地鼠、大鱼吃小鱼和剁鱼挑战。目标物包括星星、宝石、萤火虫和信封。</p><p>经典玩法支持 10 至 120 秒、1 至 9 条生命，收集和寻宝目标为 1 至 50 个。示例“森林里点击 8 只萤火虫，限时 30 秒”。</p> <h3>横版闯关</h3><p>输入“横版跳跃”“躲机关”或“双人闯关”，也可以在首页直接打开模板。每局可挑战 1 至 3 关，时限与生命整局共用。试试“森林双人闯关，60 秒过两关，5 条命”。</p>
 <p>单人用方向键或 A、D、W 移动和跳跃。双人共用一台设备，青色用 A、D、W，橙色用方向键。触屏可同时按住方向和跳跃键。空格暂停。</p>
<h3>互动场景</h3><p>选择本地规则和自动玩法，试试“钥匙密室”或“灯塔救援”。在“编辑场景”里摆放 1 至 11 个目标和 1 个终点，设置点击行为、达标数量和限时。</p><h3>发布与二创</h3><p>先试玩当前版本，点中一个目标或操作角色移动。发布到本机发现页后，可可导出游玩文件，桌面版可分享 .tbgame 游戏包。允许二创时，接收者能从发布快照建立副本。编辑不会覆盖原作。</p><p class="disclaimer">${cloud?'本地规则免费。选择服务端模型后发送本次描述和当前规则，成功生成按所选单价扣积分。失败、修改无变化和直接复制不收费。':'当前为离线模式，仅匹配部分中文关键词。通过服务版可登录并选择云端模型。'} ${projectFiles.enabled?'草稿自动保存在本机。用 Ctrl+S 将标题、版本参数和来源署名另存为 .thinkbeyond 工程，对话不会写入文件。用 Ctrl+O 打开为独立草稿，编辑后请重新保存工程。':'草稿仅保存在当前浏览器，清除数据可能导致丢失。'}</p></div>`)
}
function error(msg){
 const b=$('dialog[open] #err')||$(screen==='studio'&&tab==='params'?'#paramError':screen==='studio'&&tab==='design'?'#designError':'#err')
 if(b){b.textContent=msg;b.scrollIntoView({block:'nearest'})}else toast(msg)
}

// Keep unsent form values out of the project, release snapshots and local storage.
const pendingInputs=new WeakMap()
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
 for(const [k,v] of new FormData($('#params')))c[k]=typeof defaults[k]==='number'?+v:v
 if(c.mode==='avoid'&&isPlatform(newest(project()).mode))c.target=defaults.target
 return c
}
function rememberInputs(){
 const form=$('#params'),old=newest(project()),text=$('#say').value
 const values=form?Object.fromEntries(Object.keys(labels).map(k=>[k,form.elements.namedItem(k).value])):{}
 const dirty=form&&diff(old,paramCandidate()).length>0
 if(text||dirty)pendingInputs.set(old,{text,values})
 else pendingInputs.delete(old)
 if(!form)return
 $('.paramReview').hidden=!dirty
 $('.tabs [data-a="params"]').classList.toggle('pending',dirty)
 if(dirty){
  const c=paramCandidate()
  const changes=diff(old,c).map(k=>labels[k]+' '+pick(old,k)+' → '+(values[k]?pick(c,k):'待填写'))
  $('#paramDiff').textContent=changes.join('\n')||'躲避玩法不使用收集目标。'
 }
}
function restoreInputs(){
 const pending=pendingInputs.get(newest(project()))
 if(pending){
  $('#say').value=pending.text
  for(const [key,value] of Object.entries(pending.values||{}))$('#params').elements.namedItem(key).value=value
 }
 if($('#params'))syncMode($('#params').elements.mode,false)
 rememberInputs()
}
function canChange(from){
 if(game.active){
  game.blur()
  error('请先停止试玩，再应用修改。当前进度已暂停。')
  return false
 }
 if(from!=='params'&&$('.paramReview')&&!$('.paramReview').hidden){
  error('参数还未应用。请先到「参数调节」应用或放弃修改。')
  return false
 }
 return true
}
function syncMode(select,switched=true){
  const fields=select.form.elements
  const {target,time}=fields
  const mode=select.value,stages=isPlatform(mode)
  // Keep stage, collection and strike goals separate while changing the selector.
  const unit=m=>isPlatform(m)?'stages':m==='chop'?'strikes':'quantity'
  const last=target.dataset.unit||unit(newest(project()).mode)
  if(switched&&unit(mode)!==last){
   target.dataset[last]=target.value
   target.dataset.unit=unit(mode)
   const previous=target.dataset[unit(mode)]
   // Ask the same rules as the chat editor for an initial goal at this time limit.
   const initial=()=>decode(time.value+'秒',newest(project()),mode).cfg?.target
   target.value=previous??initial()??(stages?1:defaults.target)
  }
  target.max=stages?'3':'50'
  target.disabled=mode==='avoid'
  fields.namedItem('lives').disabled=mode==='chop'
  fields.namedItem('item').disabled=!usesItem(mode)
  $('#targetLabel').textContent=stages?'关数':mode==='chop'?'命中刀数':targetLabel(mode)
  $('#stageNote').hidden=!stages
  select.form.querySelector('[data-label="speed"]').textContent=speedLabel(mode)
  $('#chopNote').hidden=mode!=='chop'
}
function makeProject(q,c,r=null,receipt=''){
 const problem=verifySpatial(c)
 if(problem)return error(problem)
 const line=r?[...copy(r.line),{id:r.id,title:r.title,v:r.v,author:r.author}]:[]
 const title=r?(r.title.slice(0,16)+' · 新篇'):isScene(c)?(isSpatial(c)?'3D ':'')+(sceneExit(c).kind==='boat'?'灯塔救援':'钥匙密室'):c.mode==='chop'?fishTitle:(adventures[c.mode]?.title||arcadeInfo[c.mode]?.title||names[c.theme])
 const p={id:uid(),title,avatar:0,line,versions:[{cfg:copy(c),q,note:(r?'已创建独立副本。':'已生成可玩草稿。')+explain(c,r&&diff(r.cfg,c).length?r.cfg:null)}]}
 p.versions[0].ui=gameDesign(r?.ui??(isPlatform(c.mode)?platformDesign:undefined))
 if(receipt)p.versions[0].receipt=receipt
 db.projects.unshift(p)
 if(r)countUp(r,'forks')
 save();go('studio',p.id)
}
function change(q,c,note,receipt='',design=project().versions[0].ui,from='chat'){
 if(!canChange(from))return
 const problem=verifySpatial(c)
 if(problem)return error(problem)
 const p=project(),old=newest(p)
 const ui=gameDesign(design),prior=gameDesign(p.versions[0].ui)
 if(!diff(old,c).length&&Object.keys(ui).every(k=>ui[k]===prior[k]))return error('这组设置已在使用中。')
 const text=$('#say').value
 pendingInputs.delete(old)
 p.versions.unshift({q,cfg:copy(c),ui,note:note||explain(c,old),receipt})
 if(from!=='chat'&&text)pendingInputs.set(newest(p),{text})
 db.projects=[p,...db.projects.filter(t=>t!==p)]
 save();render(false)
}
function applyPrompt(create){
 const t=$(create?'#idea':'#say')
 const q=t.value.trim()
 if(create&&!q&&(isPlatform($('#mode').value)||$('#mode').value==='chop'))return actions.template($('#mode').value)
 if(!q){t.focus();return error(create?'写下游戏想法，或点选一个灵感示例。':'请描述想修改的内容。')}
 submitIdea(q,create?'create':'edit')
}
function remix(r){
 if(!r?.allow)return toast('此作品仅开放游玩。')
 const platform=isPlatform(r.cfg.mode)
 const edits=r.cfg.mode==='chop'?fishEdits:isScene(r.cfg)?sceneEdits:platform?['只玩一关','换成霓虹城市','速度慢一点']:arcadeInfo[r.cfg.mode]?.hints||['深海收集 8 颗宝石','改成 30 秒躲避挑战','森林里点击 12 只萤火虫']
 modal('二创这个版本',`<form id="fork" data-id="${r.id}"><div class="sourceCard"><div class="mini" style="background-image:url(${posterFor(r.cfg)})">${badgeArt(r.cfg)}</div><div><b>${esc(r.title)} · v${r.v}</b><p>${esc(r.author)} · ${modeName(r.cfg)}</p></div></div>
 <label>你想怎么改？<textarea id="forkidea" maxlength="240" rows="3" placeholder="比如，${isScene(r.cfg)?'限时 60 秒，目标改为 1 个':platform?'只玩一关，给我 5 条命':arcadeInfo[r.cfg.mode]?.hints[0]||'换成森林，点击 12 只萤火虫'}。留空可直接复制。"></textarea></label>
 <div class="suggest">${chips(edits,'forkHint')}</div>${modelBar('remix')}<div id="err" class="error" role="alert"></div>
 <p class="disclaimer">将新建独立草稿，保留来源和作者署名。原作内容不会改变。</p><button class="btn primary wide" type="submit">${icon('branch')}创建二创副本</button></form>`)
}
function publish(){
 const p=project(),r=current(p),c=newest(p)
 if(!playtested.has(p.versions[0])){
  return modal('先试玩当前版本',`<p>发布前请先${isSpatial(c)?'靠近目标并按 E 或点交互，完成一次拾取或点亮':arcadeInfo[c.mode]?guide(c):isScene(c)||c.mode==='tap'?'点中一个可收集或点亮的目标':isPlatform(c.mode)?'用方向键或屏幕按键移动或跳跃':'拖动画面或按方向键移动角色'}。修改或重新打开页面后需要再次试玩。</p>${btn('tryRevision',icon('play')+'开始试玩','btn primary wide')}`)
 }
 modal('发布游戏',`<form id="publishForm">
 <div class="sourceCard"><div class="mini" style="background-image:url(${posterFor(c)})">${badgeArt(c)}</div><div><b>${modeName(c)} · 发布版 v${(r?.v||0)+1}</b><p>${desc(c)}</p></div></div>
 <label>游戏名称<input name="title" value="${esc(p.title)}" maxlength="24" required></label>
 <label>玩法简介<textarea name="intro" maxlength="160" rows="2" required>${esc(r&&r.rev===p.versions.length?r.intro:desc(c)+'。'+guide(c)+'。')}</textarea></label>
 <label class="checkRow"><input type="checkbox" name="allow" ${r?.allow?'checked':''}><span><b>允许其他玩家二创</b><small>仅当前发布版本生效，副本自动保留来源。</small></span></label>
 ${lineage(p)}<label class="checkRow"><input type="checkbox" name="confirm" required><span>我已试玩并确认有权发布本版本的内容。</span></label>
 <div id="err" class="error" role="alert"></div>
 <button class="btn primary wide" type="submit">${icon('publish',17)}提交到发现页</button><small class="footnote">离线模拟发布 · 仅在本机可见</small>
 </form>`)
}
function submitRelease(f){
 const p=project(),cfg=newest(p),o=new FormData(f),title=o.get('title').trim(),intro=o.get('intro').trim()
 if(!title||!intro)return error('请输入有效的名称和简介。')
 if(!playtested.has(p.versions[0]))return error('当前版本还未试玩，请先操作游戏再发布。')
 const problem=validate(cfg)||verifySpatial(cfg)
 if(problem)return error(problem)
 const v=(current(p)?.v||0)+1
 const r={id:uid(),pid:p.id,v,rev:p.versions.length,author:me,avatar:0,title,intro,cfg:copy(cfg),allow:o.has('allow'),line:copy(p.line),plays:0,forks:0}
 r.ui=gameDesign(p.versions[0].ui)
 p.title=title;db.releases.unshift(r);save()
 modal('已发布到本机发现页',`<div class="sourceCard"><div class="mini" style="background-image:url(${posterFor(cfg)})">${badgeArt(cfg)}</div><div><b>${esc(title)} · v${v}</b><p>${r.allow?'允许二创':'仅游玩'} · ${esc(me)}</p></div></div>
 <p class="disclaimer">作品已保存为独立快照。${projectFiles.enabled?'把 .tbgame 游戏包发给朋友，在思无界中导入即可游玩':'导出单文件后，他人可离线游玩'}${r.allow?'并二创':''}。文件不含你的对话和草稿。</p>
 ${cloud?btn('review',icon('cloud')+'提交在线审核','btn wide primary',r.id)+'<small class="footnote">审核通过后可获得在线分享链接</small>':''}
 ${btn('play',icon('play',16)+'查看游戏',cloud?'btn wide':'btn wide primary',r.id)}${btn('export',icon('download',16)+(projectFiles.enabled?'分享游戏包':'导出游玩页'),'btn wide',r.id)}`)
}
function exportGame(r){
 if(projectFiles.enabled)return projectFiles.share(r)
 const problem=verifySpatial(r.cfg)
 if(problem)return toast(problem)
 const documentCopy=shell.cloneNode(true)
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
 modal('版本记录',`<p>恢复会新增一个草稿版本，已发布的游戏保持不变。</p><div class="listing">${p.versions.map((v,i)=>`<div class="ver"><div><b>v${p.versions.length-i} · ${themes[v.cfg.theme]} · ${modeName(v.cfg)}</b><p>${esc(v.q)}</p></div>${!i?tag('当前版本'):btn('restore','恢复','btn',String(i))}</div>`).join('')}</div>`)
}
const actions={
 ...serviceActions,
 ...projectFiles.actions,
 ...desktopUpdates.actions,
 home(){go('home')},discover(){go('discover')},classics(){go('discover','classic')},mine(){go('mine')},help,
 back(){if(!historyStack.length)return go('discover');const [dest,id,p]=historyStack.pop();go(dest,dest==='studio'?p:id,true)},
 filter(id){filter=id;render(false)},library(id){library=id;render(false)},clear(){go('discover')},
 inspire(i){$('#idea').value=hints[i];$('#mode').value='';$('#err').textContent='';$('#idea').focus()},
 template(mode){
  if(mode==='chop')return makeProject('剁鱼，30 秒命中 12 刀',fishEdition.cfg)
  makeProject(adventures[mode].prompt,arcade.find(r=>r.id===mode).cfg)
 },
 sceneHint(i){$('#idea').value=sceneExamples[i];$('#mode').value='';$('#err').textContent='';$('#idea').focus()},
 sceneEdit(){
  const p=project(),revision=p.versions[0]
  if(!isScene(revision.cfg))return
  const openEditor=isSpatial(revision.cfg)?openSpatialEditor:openSceneEditor
  openEditor(revision.cfg,cfg=>{
   if(project()!==p||p.versions[0]!==revision)return error('草稿已更新，请重新打开编辑器。')
   if(!diff(revision.cfg,cfg).length){$('#dialog').close();return}
   change('编辑场景与通关规则',cfg,'','',revision.ui,'scene')
  })
 },
 tryRevision(){$('#dialog').close();game.start()},
 random(){actions.inspire(dice++%4)},create(){applyPrompt(true)},send(){applyPrompt(false)},
 play(id){go('player',id)},open(id){go('studio',id)},remix(id){remix(lookup(id))},
 forkHint(id,b){$('#forkidea').value=b.innerText;$('#forkidea').focus();$('#err').textContent=''},
 run(){game.start()},pause(){game.pause()},restart(){game.restart()},
 full(){game.expand()},exitGame(){game.exit()},settings(){game.settings()},
 design(){showPanel('design')},
 stop(){game.stop();clearEditorErrors()},
 resetDesign(){
  $('#design').outerHTML=designForm(designDefaults)
  previewDesign($('#design'))
 },
 previewIntro(){game.previewIntro()},
 source(){modal('二创来源',lineage(project())+'<p>副本保留所有上游版本的署名。导出时只附带来源信息。</p>')},
 chat(){showPanel('chat')},params(){showPanel('params')},
 discardParams(){
  $('#params').reset();delete $('#params').elements.target.dataset.unit;syncMode($('#params').elements.mode,false);$('#paramError').textContent='';$('#err').textContent=''
  rememberInputs();$('#params').elements.theme.focus()
 },
 suggest(id,b){$('#say').value=b.innerText;$('#say').focus();$('#err').textContent='';rememberInputs()},
 history:versions,restore(i){const p=project(),v=p.versions[i];$('#dialog').close();showPanel('chat');change('恢复到草稿 v'+(p.versions.length-i),v.cfg,'已恢复规则与界面。'+explain(v.cfg),'',gameDesign(v.ui),'restore')},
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
  for(const item of $$('[data-model]'))item.hidden=false
  positionModels()
  const initial=search||popup.querySelector('[aria-checked=true]')
  initial.focus()
 }else if(restore)trigger.focus()
}
window.addEventListener('resize',positionModels)
for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
 if(!e.target.closest('.modelBar.home')&&$('.modelPopup:not([hidden])'))toggleModels(false)
})
document.addEventListener('keydown',e=>{
 if(e.isComposing||!e.target.closest('.modelBar.home'))return
 const open=$('.modelTrigger').getAttribute('aria-expanded')==='true'
 if(e.key==='Escape'&&open){e.preventDefault();toggleModels(false,true);return}
 const input=e.target.matches('input')
 if(!['ArrowDown','ArrowUp'].includes(e.key)&&(input||!open||!['Home','End'].includes(e.key)))return
 e.preventDefault()
 if(!open){toggleModels(true);return}
 const items=$$('#homeModels button:not(:disabled):not([hidden])')
 const i=items.indexOf(e.target)
 if(i===0&&e.key==='ArrowUp'&&$('.modelPopup input'))return $('.modelPopup input').focus()
 const next={Home:0,End:-1,ArrowUp:i<1?-1:i-1,ArrowDown:(i+1)%items.length}
 items.at(next[e.key]).focus()
})
document.addEventListener('click',e=>{
 if(generating)return
 if(e.target.closest('.modelTrigger'))return toggleModels($('.modelPopup').hidden)
 const item=e.target.closest('#homeModels button')
 if(item){
  toggleModels(false,true)
  if(item.hasAttribute('data-model')){
   serviceActions.chooseModel?.(item.dataset.model)
   $('.modelTrigger').focus()
   return
  }
 }
 const b=e.target.closest('[data-a]')
 if(b&&Object.hasOwn(actions,b.dataset.a))actions[b.dataset.a](b.dataset.id,b)
 if(e.target===$('#dialog')){let r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}
})
function clearEditorErrors(){
 for(const box of $$('.assistant .error'))box.textContent=''
}
document.addEventListener('focusin',e=>{if(e.target.closest('.assistant'))game?.blur()})
document.addEventListener('input',e=>{
 if(e.target.matches('.modelPopup input')){
  const q=e.target.value.trim().toLowerCase()
  for(const item of $$('[data-model]'))item.hidden=!item.querySelector('.modelInfo').textContent.toLowerCase().includes(q)
  positionModels()
 }
 if(e.target.id==='search'){search=e.target.value;$('#results').innerHTML=results()}
 if(e.target.closest('.assistant')){
  game?.blur()
  clearEditorErrors()
  if(e.target.form?.id==='design')previewDesign(e.target.form)
  if(e.target.name==='mode')syncMode(e.target)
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
 let f=e.target,o=new FormData(f)
 if(f.id==='accountForm')return authenticate(f)
 if(f.id==='publishForm')submitRelease(f)
 if(f.id==='design'){
   const ui=readDesign(f)
   change('调整游戏界面',newest(project()),'已应用'+designOptions.skin[ui.skin]+'风格，操作按钮位于'+designOptions.dock[ui.dock]+'。','',ui,'design')
 }
 if(f.id==='rename'){
   const s=o.get('title').trim();if(!s)return error('名称不能为空。')
   project().title=s;save();$('.projectName strong').textContent=s;$('#dialog').close()
 }
 if(f.id==='fork'){
   const r=lookup(f.dataset.id);if(!r?.allow)return
   const q=$('#forkidea').value.trim()
   if(!q)makeProject(`基于《${r.title}》创建副本`,r.cfg,r)
   else submitIdea(q,'remix',r)
 }
 if(f.id==='params'){
   const c=paramCandidate()
   const problem=validate(c)
   if(problem)return error(problem)
   change('手动调整游戏参数',c,'','',undefined,'params')
 }
})
startEditor()
