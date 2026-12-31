// Keep a pristine scaffold so only a single published snapshot travels in a shared file.
const shell=document.documentElement.cloneNode(true)
shell.removeAttribute('data-service')
function go(dest,id,back=false){
 if(!back&&dest==='player')historyStack.push([screen,chosen,pid])
 else if(!back&&dest!=='player')historyStack=[]
 if(dest==='player')chosen=id
 if(dest==='studio'){pid=id;tab='chat'}
 if(dest==='discover'&&!back){filter='all';search=''}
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
 modal('原型体验指南',`<div class="details"><h3>从一句话开始</h3><p>选一个灵感示例，或描述场景、操作、时长和数量。创作台可继续用自然语言修改，也可直接调整参数。</p><h3>可识别的规则</h3><p>云海、森林、霓虹城市、深海。飞行收集、极限躲避或点选寻宝。目标物包括星星、宝石、萤火虫和信封。</p><p>经典玩法支持 10 至 120 秒、1 至 9 条生命，收集和寻宝目标为 1 至 50 个。示例“森林里点击 8 只萤火虫，限时 30 秒”。</p><h3>双人对战</h3><p>在首页点《霓虹对决》开始同屏对战。要调整规则，可选择本地规则，输入“${duelExample}”。时长可设为 10 至 120 秒，每人生命值可设为 10 至 300 点。</p><h3>互动场景</h3><p>选择本地规则和自动玩法，试试“钥匙密室”或“灯塔救援”。在“编辑场景”里摆放 1 至 11 个目标和 1 个终点，设置点击行为、达标数量和限时。</p><h3>3D 游戏开发</h3><p>在首页选择 3D 游戏开发，点钥匙密室或灯塔救援。进入“编辑关卡”可移动对象、修改目标、撤销操作。试玩时用 WASD 移动，拖动画面转向，面向物件按 E 交互。触屏使用左侧摇杆和右侧按键。</p><h3>发布与二创</h3><p>先试玩当前版本，点中一个目标或操作角色移动。发布到本机发现页后，可导出游玩文件供他人打开。允许二创时，接收者能从发布快照建立副本。编辑不会覆盖原作。</p><p class="disclaimer">${cloud?'本地规则免费。选择服务端模型后发送本次描述和当前规则，成功生成按所选单价扣积分。失败、修改无变化和直接复制不收费。':'当前为离线模式，仅匹配部分中文关键词。通过服务版可登录并选择云端模型。'} ${projectFiles.enabled?'草稿自动保存在本机。用 Ctrl+S 将标题、版本参数和来源署名另存为 .thinkbeyond 工程，对话不会写入文件。用 Ctrl+O 打开为独立草稿，编辑后请重新保存工程。':'草稿仅保存在当前浏览器，清除数据可能导致丢失。'}</p></div>`)
}
function error(msg){const b=$('dialog[open] #err')||$('#err');if(b){b.textContent=msg;b.scrollIntoView({block:'nearest'})}else toast(msg)}
function makeProject(q,c,r=null,receipt=''){
 const problem=spatialProblem(c)
 if(problem)return error(problem)
 const line=r?[...copy(r.line),{id:r.id,title:r.title,v:r.v,author:r.author}]:[]
 let title=names[c.theme]
 if(r)title=r.title.slice(0,16)+' · 新篇'
 else if(isSpatial(c))title=place(c).title
 else if(isDuel(c))title=duelSeed.title
 else if(isScene(c))title=sceneExit(c).kind==='boat'?'灯塔救援':'钥匙密室'
 const p={id:uid(),title,avatar:0,line,versions:[{cfg:copy(c),q,note:(r?'已创建独立副本。':'已生成可玩草稿。')+explain(c,r&&diff(r.cfg,c).length?r.cfg:null)}]}
 p.versions[0].ui=gameDesign(r?.ui)
 if(receipt)p.versions[0].receipt=receipt
 db.projects.unshift(p)
 if(r)countUp(r,'forks')
 save();go('studio',p.id)
}
function change(q,c,note,receipt='',design=project().versions[0].ui){
 const problem=spatialProblem(c)
 if(problem)return error(problem)
 const p=project(),old=newest(p)
 const ui=gameDesign(design),prior=gameDesign(p.versions[0].ui)
 if(!diff(old,c).length&&Object.keys(ui).every(k=>ui[k]===prior[k]))return error('这组设置已在使用中。')
 p.versions.unshift({q,cfg:copy(c),ui,note:note||explain(c,old),receipt})
 db.projects=[p,...db.projects.filter(t=>t!==p)]
 save();render(false)
}
function fillIdea(text){
 chooseDimension(false)
 $('#idea').value=text
 $('#mode').value=''
 $('#err').textContent=''
 $('#idea').focus()
}
function applyPrompt(create){
 const t=$(create?'#idea':'#say')
 const q=t.value.trim()||(create&&$('#mode').value==='duel'?duelExample:'')
 if(!q){t.focus();return error(create?'写下游戏想法，或点选一个灵感示例。':'请描述想修改的内容。')}
 submitIdea(q,create?'create':'edit')
}
function remix(r){
 if(!r?.allow)return toast('此作品仅开放游玩。')
 const hints=isSpatial(r.cfg)?spatialEdits(r.cfg):isDuel(r.cfg)?duelEdits:isScene(r.cfg)?sceneEdits:['深海收集 8 颗宝石','改成 30 秒躲避挑战','森林里点击 12 只萤火虫']
 modal('二创这个版本',`<form id="fork" data-id="${r.id}"><div class="sourceCard"><div class="mini" style="background-image:url(${gameArt(r.cfg)})"></div><div><b>${esc(r.title)} · v${r.v}</b><p>${esc(r.author)} · ${modeName(r.cfg)}</p></div></div>
 <label>你想怎么改？<textarea id="forkidea" maxlength="240" rows="3" placeholder="比如，${hints[0]}。留空可直接复制。"></textarea></label>
 <div class="suggest">${chips(hints,'forkHint')}</div>${modelBar('remix')}<div id="err" class="error" role="alert"></div>
 <p class="disclaimer">将新建独立草稿，保留来源和作者署名。原作内容不会改变。</p><button class="btn primary wide" type="submit">${icon('branch')}创建二创副本</button></form>`)
}
function publish(){
 const p=project(),r=current(p),c=newest(p)
 if(!playtested.has(p.versions[0])){
  const instruction=isSpatial(c)?'用 WASD 或触屏摇杆移动角色':isDuel(c)?'用键盘或触屏按键操作任一角色':isScene(c)||c.mode==='tap'?'点中一个可收集或点亮的目标':'拖动画面或按方向键移动角色'
  return modal('先试玩当前版本',`<p>发布前请先${instruction}。修改或重新打开页面后需要再次试玩。</p>${btn('tryRevision',icon('play')+'开始试玩','btn primary wide')}`)
 }
 modal('发布游戏',`<form id="publishForm">
 <div class="sourceCard"><div class="mini" style="background-image:url(${gameArt(c)})">${badgeArt(c)}</div><div><b>${modeName(c)} · 发布版 v${(r?.v||0)+1}</b><p>${desc(c)}</p></div></div>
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
 const problem=validate(cfg)||spatialProblem(cfg)
 if(problem)return error(problem)
 const v=(current(p)?.v||0)+1
 const r={id:uid(),pid:p.id,v,rev:p.versions.length,author:me,avatar:0,title,intro,cfg:copy(cfg),allow:o.has('allow'),line:copy(p.line),plays:0,forks:0}
 r.ui=gameDesign(p.versions[0].ui)
 p.title=title;db.releases.unshift(r);save()
 modal('已发布到本机发现页',`<div class="sourceCard"><div class="mini" style="background-image:url(${gameArt(cfg)})">${badgeArt(cfg)}</div><div><b>${esc(title)} · v${v}</b><p>${r.allow?'允许二创':'仅游玩'} · ${esc(me)}</p></div></div>
 <p class="disclaimer">作品已保存为独立快照。导出单文件后，他人可离线游玩${r.allow?'并二创':''}。文件不含你的对话和草稿。</p>${btn('play',icon('play',16)+'查看游戏','btn wide primary',r.id)}${btn('export',icon('download',16)+'导出游玩页','btn wide',r.id)}`)
}
function exportGame(r){
 const documentCopy=shell.cloneNode(true)
 documentCopy.querySelectorAll('[data-spatial]').forEach(node=>{
  if(r.cfg.mode!=='scene3d'||node.dataset.spatial!==r.cfg.pack)node.remove()
 })
 documentCopy.querySelector('#gift').textContent=JSON.stringify(r).replace(/</g,'\\u003c')
 documentCopy.querySelector('title').textContent=r.title+' · ThinkBeyond'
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
 ...serviceActions,
 ...projectFiles.actions,
 home(){go('home')},discover(){go('discover')},mine(){go('mine')},help,
 back(){if(!historyStack.length)return go('discover');const [dest,id,p]=historyStack.pop();go(dest,dest==='studio'?p:id,true)},
 filter(id){filter=id;render(false)},library(id){library=id;render(false)},clear(){go('discover')},
 dimension(id){chooseDimension(id==='space')},
 quest(id){
  if(!packNode(id))return
  const q=places[id].prompt
  const {cfg,error:msg}=weft.decodeSpatial(q)
  if(msg)return error(msg)
  makeProject(q,cfg)
 },
 inspire(i){fillIdea(hints[i])},
 sceneHint(i){fillIdea(sceneExamples[i])},
 duelHint(){fillIdea(duelExample)},
 spatialEdit(){
  const p=project(),revision=p.versions[0]
  if(!isSpatial(revision.cfg))return
  openSpatialEditor(revision.cfg,cfg=>{
   if(project()!==p||p.versions[0]!==revision)return error('草稿已更新，请重新打开关卡。')
   if(!diff(revision.cfg,cfg).length){$('#dialog').close();return}
   change('编辑 3D 关卡布局与通关规则',cfg)
  })
 },
 sceneEdit(){
  const p=project(),revision=p.versions[0]
  if(!isScene(revision.cfg))return
  openSceneEditor(revision.cfg,cfg=>{
   if(project()!==p||p.versions[0]!==revision)return error('草稿已更新，请重新打开编辑器。')
   if(!diff(revision.cfg,cfg).length){$('#dialog').close();return}
   change('编辑场景与通关规则',cfg)
  })
 },
 tryRevision(){$('#dialog').close();game.start()},
 random(){actions.inspire(dice++%4)},create(){applyPrompt(true)},send(){applyPrompt(false)},
 play(id){go('player',id)},open(id){go('studio',id)},remix(id){remix(lookup(id))},
 forkHint(id,b){$('#forkidea').value=b.innerText;$('#forkidea').focus();$('#err').textContent=''},
 run(){game.start()},pause(){game.pause()},restart(){game.restart()},
 full(){game.expand()},exitGame(){game.exit()},settings(){game.settings()},
 design(){if(tab!=='design'){tab='design';render(false)}},
 resetDesign(){
  $('#design').outerHTML=designForm(designDefaults)
  previewDesign($('#design'))
 },
 previewIntro(){game.previewIntro()},
 source(){modal('二创来源',lineage(project())+'<p>副本保留所有上游版本的署名。导出时只附带来源信息。</p>')},
 chat(){if(tab!=='chat'){tab='chat';render(false)}},params(){if(tab!=='params'){tab='params';render(false)}},
 suggest(id,b){$('#say').value=b.innerText;$('#say').focus();$('#err').textContent=''},
 history:versions,restore(i){const p=project(),v=p.versions[i];$('#dialog').close();tab='chat';change('恢复到草稿 v'+(p.versions.length-i),v.cfg,'已恢复规则与界面。'+explain(v.cfg),'',gameDesign(v.ui))},
 publish,export(id){exportGame(lookup(id))},
 rename(){modal('重命名草稿',`<form id="rename"><label>游戏名称<input name="title" value="${esc(project().title)}" maxlength="24" required></label><div id="err" class="error"></div><button class="btn primary wide">保存名称</button></form>`)},
 cancel(){$('#dialog').close()}
}
document.addEventListener('click',e=>{
 if(generating)return
 const b=e.target.closest('[data-a]')
 if(b&&Object.hasOwn(actions,b.dataset.a))actions[b.dataset.a](b.dataset.id,b)
 if(e.target===$('#dialog')){let r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}
})
document.addEventListener('input',e=>{
 if(e.target.id==='mode'){
  const value=e.target.value
  chooseDimension(value==='scene3d')
  e.target.value=value
 }
 if(e.target.id==='search'){search=e.target.value;$('#results').innerHTML=results()}
 if(e.target.id==='say')game?.blur()
 if(e.target.form?.id==='design')previewDesign(e.target.form)
 const n=e.target.closest('form,#app')?.querySelector('#err');if(n)n.textContent=''
 if(e.target.name==='mode'&&e.target.form){for(let k of ['item','target'])e.target.form.elements[k].disabled=e.target.value==='avoid'}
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
   change('调整游戏界面',newest(project()),'已应用'+designOptions.skin[ui.skin]+'风格，操作按钮位于'+designOptions.dock[ui.dock]+'。','',ui)
 }
 if(f.id==='rename'){
   const s=o.get('title').trim();if(!s)return error('名称不能为空。')
   project().title=s;save();render(false)
 }
 if(f.id==='fork'){
   const r=lookup(f.dataset.id);if(!r?.allow)return
   const q=$('#forkidea').value.trim()
   if(!q)makeProject(`基于《${r.title}》创建副本`,r.cfg,r)
   else submitIdea(q,'remix',r)
 }
 if(f.id==='params'){
   const c={...newest(project())}
   for(const [k,v] of o)c[k]=typeof c[k]==='number'?+v:v
   const problem=validate(c)
   if(problem)return error(problem)
   change('手动调整游戏参数',c)
 }
})
startEditor()
