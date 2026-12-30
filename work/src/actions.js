// Keep a pristine scaffold so only a single published snapshot travels in a shared file.
const shell=document.documentElement.cloneNode(true)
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
 modal('原型体验指南',`<div class="details"><h3>从一句话开始</h3><p>选一个灵感示例，或描述场景、操作、时长和数量。创作台可继续用自然语言修改，也可直接调整参数。</p><h3>可识别的规则</h3><p>云海、森林、霓虹城市、深海。飞行收集、极限躲避或点选寻宝。目标物包括星星、宝石、萤火虫和信封。</p><p>时长 10 至 120 秒，生命 1 至 9 条，目标 1 至 50 个。示例“森林里点击 8 只萤火虫，限时 30 秒”。</p><h3>发布与二创</h3><p>可提交至本机发现页，导出游玩文件供他人打开。允许二创时，接收者能从发布快照建立副本。编辑不会覆盖原作。</p><p class="disclaimer">这是离线演示。仅匹配部分中文关键词，未识别内容可能被忽略，请核对预览。没有接入大模型、线上账号、审核或服务器。草稿仅保存在当前浏览器，清除数据可能导致丢失。</p></div>`)
}
function error(msg){
 const b=$('dialog[open] #err')||$(screen==='studio'&&tab==='params'?'#paramError':'#err')
 if(b){b.textContent=msg;b.scrollIntoView({block:'nearest'})}else toast(msg)
}

// Keep unsent form values out of the project, release snapshots and local storage.
const pendingInputs=new WeakMap()
function showPanel(next){
 game.blur()
 tab=next
 $('#chatPanel').hidden=next!=='chat'
 $('#params').hidden=next!=='params'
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
 return c
}
function rememberInputs(){
 const form=$('#params'),old=newest(project()),fields=form.elements
 for(const k of ['item','target'])fields.namedItem(k).disabled=fields.mode.value==='avoid'
 const values=Object.fromEntries(Object.keys(labels).map(k=>[k,fields.namedItem(k).value]))
 const dirty=Object.keys(values).some(k=>values[k]!==String(old[k]))
 const text=$('#say').value
 if(text||dirty)pendingInputs.set(old,{text,values})
 else pendingInputs.delete(old)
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
 rememberInputs()
}
function canChange(from){
 if(game.active){
  game.blur()
  error('请先停止试玩，再应用修改。当前进度已暂停。')
  return false
 }
 if(from!=='params'&&!$('.paramReview').hidden){
  error('参数还未应用。请先到「参数调节」应用或放弃修改。')
  return false
 }
 return true
}
function makeProject(q,c,r=null){
 const line=r?[...copy(r.line),{id:r.id,title:r.title,v:r.v,author:r.author}]:[]
 const title=r?(r.title.slice(0,16)+' · 新篇'):names[c.theme]
 const p={id:uid(),title,avatar:0,line,versions:[{cfg:copy(c),q,note:(r?'已创建独立副本。':'已生成可玩草稿。')+explain(c,r&&diff(r.cfg,c).length?r.cfg:null)}]}
 db.projects.unshift(p)
 if(r)countUp(r,'forks')
 save();go('studio',p.id)
}
function change(q,c,note,from='chat'){
 if(!canChange(from))return
 const p=project(),old=newest(p)
 if(!diff(old,c).length)return error('当前版本已经是这组参数。可以更换场景、玩法或目标。')
 const text=$('#say').value
 pendingInputs.delete(old)
 p.versions.unshift({q,cfg:copy(c),note:note||explain(c,old)})
 if(from!=='chat'&&text)pendingInputs.set(newest(p),{text})
 db.projects=[p,...db.projects.filter(t=>t!==p)]
 save();render(false)
}
function applyPrompt(create){
 const t=$(create?'#idea':'#say')
 const q=t.value.trim()
 if(!q){t.focus();return error(create?'写下游戏想法，或点选一个灵感示例。':'请描述想修改的内容。')}
 const {cfg,error:msg}=decode(q,create?defaults:newest(project()),create?$('#mode').value:'')
 if(msg){t.focus();return error(msg)}
 if(create)makeProject(q,cfg)
 else change(q,cfg)
}
function remix(r){
 if(!r?.allow)return toast('此作品仅开放游玩。')
 modal('二创这个版本',`<form id="fork" data-id="${r.id}"><div class="sourceCard"><div class="mini" style="background-image:url(${art[r.cfg.theme]})"></div><div><b>${esc(r.title)} · v${r.v}</b><p>${esc(r.author)} · ${modes[r.cfg.mode]}</p></div></div>
 <label>你想怎么改？<textarea id="forkidea" maxlength="240" rows="3" placeholder="比如，换成森林，点击 12 只萤火虫。留空可直接复制。"></textarea></label>
 <div class="suggest">${chips(['深海收集 8 颗宝石','改成 30 秒躲避挑战','森林里点击 12 只萤火虫'],'forkHint')}</div><div id="err" class="error" role="alert"></div>
 <p class="disclaimer">将新建独立草稿，保留来源和作者署名。原作内容不会改变。</p><button class="btn primary wide" type="submit">${icon('branch')}创建二创副本</button></form>`)
}
function publish(){
 const p=project(),r=current(p),c=newest(p)
 modal('发布游戏',`<form id="publishForm">
 <div class="sourceCard"><div class="mini" style="background-image:url(${art[c.theme]})">${badgeArt(c)}</div><div><b>${modes[c.mode]} · 发布版 v${(r?.v||0)+1}</b><p>${desc(c)}</p></div></div>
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
 const problem=validate(cfg)
 if(problem)return error(problem)
 const v=(current(p)?.v||0)+1
 const r={id:uid(),pid:p.id,v,rev:p.versions.length,author:me,avatar:0,title,intro,cfg:copy(cfg),allow:o.has('allow'),line:copy(p.line),plays:0,forks:0}
 p.title=title;db.releases.unshift(r);save()
 modal('已发布到本机发现页',`<div class="sourceCard"><div class="mini" style="background-image:url(${art[cfg.theme]})">${badgeArt(cfg)}</div><div><b>${esc(title)} · v${v}</b><p>${r.allow?'允许二创':'仅游玩'} · ${esc(me)}</p></div></div>
 <p class="disclaimer">作品已保存为独立快照。导出单文件后，他人可离线游玩${r.allow?'并二创':''}。文件不含你的对话和草稿。</p>${btn('play',icon('play',16)+'查看游戏','btn wide primary',r.id)}${btn('export',icon('download',16)+'导出游玩页','btn wide',r.id)}`)
}
function exportGame(r){
 const documentCopy=shell.cloneNode(true)
 documentCopy.querySelector('#gift').textContent=JSON.stringify(r).replace(/</g,'\\u003c')
 documentCopy.querySelector('title').textContent=r.title+' · 思无界 ThinkBeyond'
 const blob=new Blob(['<!DOCTYPE html>\n'+documentCopy.outerHTML],{type:'text/html;charset=utf-8'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download='ThinkBeyond-'+r.title.replace(/[\\/:*?"<>|]/g,'_')+'-v'+r.v+'.html'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function versions(){
 const p=project()
 modal('版本记录',`<p>恢复会新增一个草稿版本，已发布的游戏保持不变。</p><div class="listing">${p.versions.map((v,i)=>`<div class="ver"><div><b>v${p.versions.length-i} · ${themes[v.cfg.theme]} · ${modes[v.cfg.mode]}</b><p>${esc(v.q)}</p></div>${!i?tag('当前版本'):btn('restore','恢复','btn',String(i))}</div>`).join('')}</div>`)
}
const actions={
 home(){go('home')},discover(){go('discover')},mine(){go('mine')},help,
 back(){if(!historyStack.length)return go('discover');const [dest,id,p]=historyStack.pop();go(dest,dest==='studio'?p:id,true)},
 filter(id){filter=id;render(false)},library(id){library=id;render(false)},clear(){go('discover')},
 inspire(i){$('#idea').value=hints[i];$('#mode').value='';$('#err').textContent='';$('#idea').focus()},
 random(){actions.inspire(dice++%4)},create(){applyPrompt(true)},send(){applyPrompt(false)},
 play(id){go('player',id)},open(id){go('studio',id)},remix(id){remix(lookup(id))},
 forkHint(id,b){$('#forkidea').value=b.innerText;$('#forkidea').focus();$('#err').textContent=''},
 run(){game.start()},pause(){game.pause()},restart(){game.restart()},
 stop(){game.stop();$('#paramError').textContent='';$('#err').textContent=''},
 async full(){try{if(document.fullscreenElement)return await document.exitFullscreen();await $('#board').requestFullscreen()}catch{toast('当前窗口不支持全屏，请使用浏览器放大。')}},
 source(){modal('二创来源',lineage(project())+'<p>副本保留所有上游版本的署名。导出时只附带来源信息。</p>')},
 chat(){showPanel('chat')},params(){showPanel('params')},
 discardParams(){
  $('#params').reset();$('#paramError').textContent='';$('#err').textContent=''
  rememberInputs();$('#params').elements.theme.focus()
 },
 suggest(id){$('#say').value=examples[id];$('#say').focus();$('#err').textContent='';rememberInputs()},
 history:versions,restore(i){const p=project(),c=p.versions[i].cfg;$('#dialog').close();showPanel('chat');change('恢复到草稿 v'+(p.versions.length-i),c,'已恢复设置。'+explain(c),'restore')},
 publish,export(id){exportGame(lookup(id))},
 rename(){modal('重命名草稿',`<form id="rename"><label>游戏名称<input name="title" value="${esc(project().title)}" maxlength="24" required></label><div id="err" class="error"></div><button class="btn primary wide">保存名称</button></form>`)},
 cancel(){$('#dialog').close()}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]')
 if(b&&Object.hasOwn(actions,b.dataset.a))actions[b.dataset.a](b.dataset.id,b)
 if(e.target===$('#dialog')){let r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}
})
document.addEventListener('focusin',e=>{if(e.target.closest('.assistant'))game?.blur()})
document.addEventListener('input',e=>{
 if(e.target.id==='search'){search=e.target.value;$('#results').innerHTML=results()}
 if(e.target.closest('.assistant')){
  game?.blur()
  $('#paramError').textContent='';$('#err').textContent=''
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
 let f=e.target,o=new FormData(f)
 if(f.id==='publishForm')submitRelease(f)
 if(f.id==='rename'){
   const s=o.get('title').trim();if(!s)return error('名称不能为空。')
   project().title=s;save();$('.projectName strong').textContent=s;$('#dialog').close()
 }
 if(f.id==='fork'){
   const r=lookup(f.dataset.id);if(!r?.allow)return
   const q=$('#forkidea').value.trim()
   const {cfg,error:msg}=q?decode(q,r.cfg):{cfg:r.cfg}
   if(msg)return error(msg)
   makeProject(q||`基于《${r.title}》创建副本`,cfg,r)
 }
 if(f.id==='params'){
   const c=paramCandidate()
   const problem=validate(c)
   if(problem)return error(problem)
   change('手动调整游戏参数',c,null,'params')
 }
})
render()
