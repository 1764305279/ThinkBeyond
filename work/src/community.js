function compareRules(original,fork){
 const fields={...labels,skin:'界面',tone:'主题色',display:'显示方式',dock:'控件位置',align:'对齐',loader:'开场',allow:'二创许可'}
 const config=r=>({...r.cfg,...gameDesign(r.ui),allow:!!r.allow})
 const a=config(original),b=config(fork)
 const names={mode:modes,theme:themes,item:items,speed:speeds,...designOptions}
 function show(k,v){
  if(v===undefined)return '无'
  if(k==='allow')return v?'开放':'关闭'
  return names[k]?.[v]??(typeof v==='object'?JSON.stringify(v):String(v))
 }
 const changes=Array.from(new Set([...Object.keys(a),...Object.keys(b)])).filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]))
 return `<details class="ruleDiff"><summary>${changes.length?'对比改动 · '+changes.length:'对比版本'}</summary>
  ${changes.map(k=>`<div><b>${esc(fields[k]||k)}</b><del>${esc(show(k,a[k]))}</del>${icon('right',12)}<ins>${esc(show(k,b[k]))}</ins></div>`).join('')||'<p>玩法规则和界面设置相同</p>'}
  ${fork.sha?`<code>${esc(fork.branch)} · ${esc(fork.sha.slice(0,12))}</code>`:''}</details>`
}
function mountCommunity(r,page){
 const forks=page.querySelector('#forkList'),list=page.querySelector('#comments'),composer=page.querySelector('#commentComposer')
 const online=!!cloud&&(r===gift||[spring,fishEdition,bubbleEdition,...seeds,...arcade].includes(r))
 const shared=id=>/^shared-[a-f0-9-]{36}$/.test(id)
 const here=()=>page.isConnected
 const link=id=>'/play/'+encodeURIComponent(id)
 const emptyMessage=s=>`<p class="detailEmpty">${s}</p>`
 const actor=cloud?.user
 const localKey=dbkey+'.comments.'+r.id
 function localComments(){
  try{return JSON.parse(localStorage.getItem(localKey))||[]}catch{return []}
 }
 const localForks=allReleases().filter(x=>x.line.at(-1)?.id===r.id&&x!==r)
 function row(base,f){
  const remote=!!f.sha&&shared(f.id)
  const thumb=`<span class="poster" style="background-image:url(${posterFor(f.cfg)})">${badgeArt(f.cfg)}</span>`
  return `<article class="forkRow">${thumb}<div><h3>${esc(f.title)} <small>v${f.v}</small></h3>
   <span>${esc(f.author)}${remote?'':' · 本机'}</span><p>${esc(f.intro)}</p>${compareRules(base,f)}</div>
   ${remote?`<a class="btn" href="${link(f.id)}">查看版本 ${icon('right',14)}</a>`:btn('play','查看版本','btn',f.id)}</article>`
 }
 function renderComments(items){
  return items.map(item=>`<article class="comment">${avatar(item.id%5)}<div><div class="row"><strong>${esc(item.byline)}</strong>
   <small>${esc(new Date(item.created).toLocaleString('zh-CN',{dateStyle:'medium',timeStyle:'short'}))}</small>
   ${item.canDelete?`<button type="button" data-remove="${item.id}">删除</button>`:''}</div><p>${esc(item.body)}</p></div></article>`).join('')
 }
 const pending=new Map()
 async function load(kind,before){
  const discussion=kind==='comments',root=discussion?list:forks
  const seq=(pending.get(kind)||0)+1
  pending.set(kind,seq)
  const tail=document.createElement('div')
  if(!before)root.replaceChildren()
  root.querySelector('.pageEnd')?.remove()
  tail.className='pageEnd';tail.setAttribute('role','status')
  tail.textContent='正在读取…';root.append(tail)
  try{
   const result=online?await service('v1/'+kind+'?id='+encodeURIComponent(r.id)+(before?'&before='+before:'')):
    {items:discussion?localComments():[]}
   if(!here()||seq!==pending.get(kind))return
   const {items,next,current}=result
   let html=''
   if(!discussion&&!before){
    if(current)html+=`<p class="gitHead">${icon('branch',15)}<span>${current.parent?'二创分支':'原作'} · v${current.v}</span><code title="${esc(current.branch)}">${esc(current.sha.slice(0,12))}</code>${current.parent?`<span>源自 ${esc(current.parent.slice(0,12))}</span>`:''}</p>`
    html+=localForks.map(f=>row(r,f)).join('')
   }
   html+=discussion?renderComments(items):items.map(f=>row(current,f)).join('')
   if(!items.length&&!before&&(discussion||!localForks.length))
    html+=emptyMessage(discussion?'还没有评论，来聊聊你的玩法吧。':r.allow?'还没有二创版本。你可以保留原作署名，创建自己的分支。':'暂无二创版本')
   tail.insertAdjacentHTML('beforebegin',html)
   tail.innerHTML=next?'<button class="btn">加载更多</button>':''
   if(next)tail.querySelector('button').onclick=()=>load(kind,next)
  }catch(e){
   if(!here()||seq!==pending.get(kind))return
   tail.innerHTML=`<span>${esc(e.message)}</span> <button class="textLink">重试</button>`
   tail.querySelector('button').onclick=()=>load(kind,before)
  }
 }
 if(online&&!actor){
  composer.innerHTML=`<div class="signin">${btn('account','登录后发表评论','btn')}</div>`
 }else{
  composer.innerHTML=`<form class="commentForm">
   <textarea required name="body" rows="2" maxlength="500" aria-label="评论内容" placeholder="分享游玩感受或改进建议…"></textarea>
   <div><input required name="byline" aria-label="公开昵称" placeholder="公开昵称" maxlength="24" value="${online?'':esc(me)}">
   <span>${online?'公开显示昵称和评论':'仅保存在本机'}</span><button type="submit" class="btn primary">发表评论</button></div>
   <small role="alert"></small></form>`
  const form=composer.querySelector('form'),submit=form.querySelector('button'),hint=form.querySelector('small')
  let request=''
  form.oninput=()=>{request='';hint.textContent=''}
  form.onsubmit=async e=>{
   e.preventDefault()
   if(submit.disabled)return
   const body=form.elements.body.value.trim(),byline=form.elements.byline.value.trim()
   if(!body||!byline){hint.textContent='请填写公开昵称和评论内容。';return}
   submit.disabled=true
   try{
    if(online){
     request||=crypto.randomUUID()
     await service('v1/comments',{game:r.id,owner:actor.id,byline,body,request})
    }else{
     const item={id:Date.now(),byline,body,created:Date.now(),canDelete:true}
     localStorage.setItem(localKey,JSON.stringify([item,...localComments()]))
    }
    request='';hint.textContent=''
    if(form.elements.body.value.trim()===body)form.elements.body.value=''
    await load('comments')
   }catch(err){hint.textContent=online?err.message:'无法保存评论，请检查本机存储。'}
   finally{submit.disabled=false}
  }
 }
 list.onclick=async e=>{
  const button=e.target.closest('[data-remove]')
  if(!button||!confirm('确定删除这条评论？'))return
  const remove=Number(button.dataset.remove)
  button.disabled=true
  try{
   if(online)await service('v1/comments',{game:r.id,owner:actor.id,remove})
   else localStorage.setItem(localKey,JSON.stringify(localComments().filter(x=>x.id!==remove)))
   await load('comments')
  }catch(err){button.disabled=false;toast(err.message)}
 }
 load('forks');load('comments')
}
