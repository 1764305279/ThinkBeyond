// The server marks its own copy of the HTML. Offline releases and exported
// snapshots never discover services, sign in or make requests on their own.
let cloud=null, selectedModel='', generating=false, loginContext=null
const activeModel=()=>teamMode()?cloud.teams.find(t=>'team:'+t.id===selectedModel):cloud?.models.find(m=>String(m.id)===selectedModel)
const selectionReady=m=>!!m&&(teamMode()||m.ready)&&cloud.online
const available=()=>cloud?.user ? cloud.user.balance-cloud.user.held : 0
const receiptText=r=>`${r.name} · ${r.price} 积分 · #${r.id}`
const quoteText=m=>`${m.priceCap?'最多 ':''}${m.price} 积分/${m.team?'单':'次'}`
async function service(path,body,signal) {
 let res
 try {
  res=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal}:{signal})
  const data=await res.json()
  if(!res.ok)throw Object.assign(new Error(data.error),{code:data.code,status:res.status})
  return data
 }catch(e){
  if(e.status)throw e
  throw new Error('无法确认服务状态，请检查连接。已提交的任务可在生成记录中查看。')
 }
}
function useAccount(next) {
 const changed=cloud?.user?.id!==next.user?.id
 // Keep model IDs unchanged for older catalogs. Teams have their own ID space.
 const teams=(next.compute?next.teams||[]:[]).map(t=>({...t,id:'team:'+t.id,team:t.id,ready:true,
  provider:'创作团队 · '+t.members.join(' → ')}))
 cloud={...next,models:[...(next.models||[]),...teams]}
 if(!selectionReady(activeModel()))selectedModel=''
 if(!changed)return
 dbkey=next.user ? guestKey+'.account.'+next.user.id : guestKey
 // Public release bylines must never expose an account's login name.
 me='星野'
 loadDrafts()
}
async function startEditor() {
 if(document.documentElement.dataset.service==='yes'){
  try{useAccount(await service('catalog'))}
  catch{toast('暂时无法连接，仍可使用本地规则。')}
 }
 render()
}
function accountTools() {
 const download=!gift&&document.documentElement.dataset.service==='yes'?'<a class="downloadLink" href="/download" target="_blank" rel="noopener" aria-label="下载客户端"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg><span>下载</span></a>':''
 if(!cloud)return download+btn('help','<i></i>本机离线','demo')+ib('help','help','创作说明')+btn('mine',avatar(),'user','','查看我的作品')
 const admin=cloud.user?.role==='admin'?'<a class="adminLink" href="/admin">管理后台</a>':''
 const account=cloud.user ? `${avatar()}<span>${available()} 积分</span>` : cloud.demo?'登录体验':'登录'
 return download+admin+ib('help','help','创作说明')+btn('account',account,'accountBtn','',cloud.user?'账号与积分':'登录账号')
}
function modelBar(place) {
 const m=activeModel()
 if(place==='home')return homeModelPicker('modelsInfo',m,available())
 if(teamMode())return teamBar(place,m)
 const options=(cloud?.models||[]).map(row=>{
  const disabled=!row.ready||!cloud.online
  return `<option value="${esc(row.id)}" ${row.id===m?.id?'selected':''} ${disabled?'disabled':''}>${row.team?'团队 · ':''}${esc(row.name)} · ${quoteText(row)}${disabled?cloud.online?'（待配置）':'（暂停）':''}</option>`
 }).join('')
 const hint=!cloud?'了解云端模型':!cloud.online?'服务暂停':m && !cloud.user?'登录使用':cloud.user?`余额 ${available()}`:cloud.demo?'模拟体验':'模型说明'
 const note=m?`<div class="modelNote">${quoteText(m)}${m.priceCap?'，按上限预留，成功后按用量结算':''} · ${esc(m.provider)} · ${esc(m.description)}${cloud.user && available()<m.price?' · <b>积分不足</b>':''}</div>`:''
 return `<div class="modelBar ${place}">
  <div class="modelLine"><label class="modelPick">${icon('star',15)}<select class="modelSelector" aria-label="选择创作模型">
  <option value="">本地规则 · 免费</option>${options}</select>${icon('down',12)}</label>
  ${place==='remix' && (cloud?.user||!m)?`<span class="modelHint">${esc(hint)}</span>`:btn(!cloud||!cloud.online||(!m&&!cloud.user)?'modelsInfo':'account',esc(hint),'modelHint')}</div>
  ${note}<span class="generationState" role="status"></span></div>`
}
function teamBar(place,team){
 const options=cloud.teams.map(row=>`<option value="team:${row.id}" ${row===team?'selected':''}>${esc(row.name)} · ${row.price} 积分/次</option>`).join('')
 return `<div class="modelBar ${place}"><div class="modelLine"><label class="modelPick">${icon('star',15)}
  <select class="modelSelector" aria-label="选择创作团队"><option value="">不使用团队</option>${options}</select>${icon('down',12)}</label>
  ${btn('account',cloud.user?'余额 '+available():'登录使用','modelHint')}</div>
  <span class="generationState" role="status"></span></div>`
}
function refreshBars() {
 for(const b of $$('.modelBar'))b.outerHTML=b.classList.contains('home')?modelBar('home'):modelBar(b.classList[1])
 const tools=$('.tools')
 if(tools)tools.innerHTML=accountTools()
}
document.addEventListener('change',e=>{
 if(!e.target.matches('.modelSelector'))return
 selectedModel=e.target.value
 refreshBars()
 $('dialog[open] .modelSelector, #app .modelSelector')?.focus()
})
function cloudLimits(){
 const limits=cloud.user&&cloud.minute?'每分钟 '+cloud.minute+' 次，描述最多 '+cloud.chars+' 字。':''
 const blocked=cloud.restriction||(!cloud.online?'云端生成已暂停。':cloud.user&&!cloud.models.length?'暂无已授权的上架模型。':'')
 return `<p>每日上限 ${cloud.daily} 次，包含失败请求。北京时间零点重置。${limits}</p>${blocked?'<p>'+esc(blocked)+'</p>':''}`
}
function modelsInfo() {
 if(!cloud)return modal('使用云端模型',`<div class="details"><p>当前是离线版，本地规则免费使用。云端模型、账号和积分由思无界服务端管理。</p>
 <h3>在本机体验</h3><p>在项目目录运行 <code>pnpm demo</code>，然后打开演示创作台。模拟使用本地规则，无真实费用。</p>
 <a class="btn wide" href="http://127.0.0.1:4174/">打开演示创作台</a><p>已运行 <code>pnpm start</code> 时，可进入服务版选择已配置的模型。两个版本的草稿分开保存。</p>
 <a class="btn wide primary" href="http://127.0.0.1:4173/">打开服务版</a></div>`)
 modal('模型与计费',`<div class="details"><p>本地能完成的规则始终免费。选择模型后，只有明确要求综合调节难度时才提交本轮游戏描述和必要规则，例如“森林寻宝，帮新手平衡难度”。云端生成成功后按次结算。直接复制、手动调参、游玩、失败和无效修改均不扣分。</p>
 ${cloud.demo?'<p class="disclaimer">本机演示采用相同的本地解析器模拟两个价格档位，无真实模型调用。</p>':''}
 ${cloud.models.some(m=>m.priceCap)?'<p>标注「最多」的团队按上限预留积分，成功后按实际用量结算，剩余积分自动释放。</p>':''}
 ${cloud.models.map(m=>`<h3>${esc(m.name)} · ${quoteText(m)}</h3><p>${esc(m.provider)} · ${esc(m.description)}${m.ready?'':' · 待管理员配置渠道'}</p>`).join('')}
 ${cloudLimits()}
 ${btn('account',cloud.user?'我的账号':'登录账号','btn wide primary')}</div>`)
}
function captureContext() {
 const fork=$('#fork')
 return {idea:$('#idea')?.value,say:$('#say')?.value,
  draft:screen==='studio'?project():null, fork:fork?lookup(fork.dataset.id):null, text:$('#forkidea')?.value}
}
let nextCodeAt=0, codeTimer
function updateCodeButton() {
 clearTimeout(codeTimer)
 const button=$('dialog[open] #sendCode')
 if(!button)return
 const wait=Math.max(0,Math.ceil((nextCodeAt-Date.now())/1000))
 button.disabled=wait>0
 button.textContent=wait?`${wait} 秒后重发`:nextCodeAt?'重新发送':'获取验证码'
 if(wait)codeTimer=setTimeout(updateCodeButton,1000)
}
async function sendCode(_,button) {
 const form=button.form, email=form.elements.email
 if(!email.reportValidity()||button.disabled)return
 const address=email.value.trim()
 const state=form.querySelector('[role=status]')
 state.textContent=''
 form.querySelector('#err').textContent=''
 button.disabled=true
 button.textContent='发送中…'
 email.readOnly=true
 try{
  const result=await service('register-code',{email:address})
  nextCodeAt=Date.now()+result.retryAfter*1000
  if(!form.isConnected)return
  state.textContent='邮件已发送，验证码 10 分钟内有效。若邮箱已注册，请直接登录。'
  form.elements.code.focus()
 }catch(e){
  if(form.isConnected)error(e.message)
 }finally{
  email.readOnly=false
  updateCodeButton()
 }
}
function login(register=false) {
 const {setup,emailRegistration,mailReady}=cloud
 const signup=cloud.registration&&!cloud.demo&&!setup&&(!emailRegistration||mailReady)
 const previous=$('dialog[open] #accountForm')?.elements
 const value=previous?.email?.value||previous?.namedItem('name')?.value||''
 const emailSignup=register&&emailRegistration
 const password=`<label for="accountPassword">${register?'设置密码':'密码'}</label>
   <div class="credential"><input id="accountPassword" name="password" type="password" required minlength="10" maxlength="128"
     autocomplete="${register?'new':'current'}-password" placeholder="${register?'10 至 128 个字符':'输入密码'}">
     <button type="button" data-a="showPassword" aria-controls="accountPassword" aria-pressed="false">显示</button></div>`
 modal(register?(emailSignup?'使用邮箱注册':'注册创作者'):'登录思无界',`<form id="accountForm" data-action="${register?'register':cloud.demo?'demo':'login'}">
 ${cloud.demo?'<p class="disclaimer">本机演示使用模拟模型和独立积分。重启后重置，不会调用付费服务。</p>':
 setup?'<p class="disclaimer">请先在本机后台初始化管理员账号。</p><a class="btn wide primary" href="/admin">进入管理后台</a>':
 emailSignup?`<label>邮箱<input name="email" type="email" maxlength="254" required autocomplete="email" placeholder="you@example.com" autocapitalize="none" spellcheck="false"></label>
 <label for="accountCode">邮箱验证码</label>
 <div class="codeRow"><input id="accountCode" name="code" required pattern="[0-9]{6}" maxlength="6" inputmode="numeric" autocomplete="one-time-code" placeholder="6 位数字">
 <button type="button" class="btn" id="sendCode" data-a="sendCode">获取验证码</button></div>
 <p role="status"></p>${password}
 <label>确认密码<input name="confirm" type="password" required maxlength="128" autocomplete="new-password" placeholder="再次输入密码"></label>`:
 `<label>${emailRegistration?'邮箱或原账号':'账号'}<input name="name" required minlength="2" maxlength="${emailRegistration?254:24}" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="${emailRegistration?'注册邮箱或已有账号名':'输入账号'}"></label>${password}`}
 ${register&&cloud.gift?`<p class="accountGift">注册后赠送 ${cloud.gift} 积分。</p>`:''}
 ${loginContext?.draft?'<p class="disclaimer">登录后将当前访客草稿复制到此账号的本机作品，原草稿保留。</p>':''}
 <div class="error" id="err" role="alert"></div>
 ${setup?'':`<button class="btn wide primary" type="submit">${cloud.demo?'使用演示账号进入':register?'注册并登录':'登录'}</button>`}
 ${signup?`<div class="authSwitch">${register?'已有账号？':'还没有账号？'}${btn(register?'login':'register',register?'去登录':emailRegistration?'邮箱注册':'注册创作者账号','textLink')}</div>`:
 emailRegistration&&!setup?`<p class="authSwitch">${cloud.registration?'暂未配置发件邮箱，请联系管理员开通注册。':'暂未开放新用户注册。'}</p>`:''}</form>`,'accountSheet')
 const form=$('#accountForm')
 if(!cloud.demo&&!setup){
  const identifier=form.elements.namedItem(emailSignup?'email':'name')
  if(!emailSignup||value.includes('@'))identifier.value=value
  identifier.focus()
  if(emailSignup)updateCodeButton()
 }
}
async function authenticate(f) {
 if(f.inert)return
 const body=Object.fromEntries(new FormData(f))
 if('confirm' in body){
  if(body.confirm!==body.password){error('两次输入的密码不一致，请重新确认。');f.elements.confirm.focus();return}
  delete body.confirm
 }
 const submit=f.querySelector('button[type=submit]')
 const label=submit.textContent
 submit.textContent=f.dataset.action==='register'?'正在注册…':'正在登录…'
 f.inert=true
 try{
  const next=await service(f.dataset.action,body)
  const ctx=loginContext
  loginContext=null
  useAccount(next)
  if(screen==='creation'){
   // Keep both radio groups and the creator's text in place for price confirmation.
   $('#dialog').close()
   refreshBars()
  }else if(ctx?.draft){
   const p=copy(ctx.draft)
   p.id=uid()
   db.projects.unshift(p)
   if(ctx.release)db.releases.unshift({...copy(ctx.release),pid:p.id})
   save()
   go('studio',p.id)
   if(ctx.release)return review(ctx.release.id)
   if(ctx.say)$('#say').value=ctx.say
  }else if(ctx?.report){
   go('player',ctx.report)
   game?.exit()
   return report(ctx.report)
  }else if(ctx?.reviews){
   go('mine')
   return reviews()
  }else{
   go('home')
   $('#idea').value=ctx?.idea||''
   if($('#mode'))$('#mode').value=ctx?.mode||''
   if(ctx?.fork && lookup(ctx.fork.id)?.allow){
    remix(lookup(ctx.fork.id))
    $('#forkidea').value=ctx.text
   }
  }
  toast('已登录，提交前请核对模型和价格。')
 }catch(e){error(e.message)}
 finally{f.inert=false;submit.textContent=label}
}

const recordDate=t=>new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
async function accountPage(type='history',page=1) {
 if(!cloud.user){loginContext=captureContext();return login()}
 try {
  const fresh=await service('catalog')
  if(fresh.user?.id!==cloud.user.id)throw new Error('登录状态已变化，请刷新页面。')
  useAccount(fresh)
  refreshBars()
  const {rows,total,size}=await service(type+'?size=6&page='+page)
  const history=type==='history'
  const renderRow=r=> {
   const label=history?`#${r.id} · ${esc(r.name)}`:esc(r.note)
   const detail=history?(r.status==='success'?`成功 · ${r.price} 积分`:r.status==='pending'?'生成中':'失败 · 未扣费'):
    `${r.delta>0?'+':''}${r.delta} · 余额 ${r.balance}`
   return `<div class="ver"><div><b>${label}</b><p>${recordDate(r.created)} · ${detail}</p></div>
    ${history&&r.status==='success'&&r.kind!=='probe'?btn('recover','另存草稿','btn',r.id):''}</div>`
  }
  modal('账号与积分',`<div class="wallet"><b>${esc(cloud.user.email||cloud.user.name)}</b> · 可用 ${available()} 积分 · 预留 ${cloud.user.held}
   <p>积分由管理员发放。成功记录可免费另存为本机草稿。</p>${cloudLimits()}</div>
   <div class="filters">${btn('historyList','生成记录',history?'on':'','1')}${btn('ledgerList','积分流水',history?'':'on','1')}</div>
   <div class="listing">${rows.map(renderRow).join('')||'<p>暂无记录</p>'}</div>
   <div class="accountLinks">${page>1?btn(type+'List','上一页','textLink',page-1):''}${total>page*size?btn(type+'List','下一页','textLink',page+1):''}
    <div class="push"></div>${cloud.user.role==='admin'?'<a href="/admin">管理后台</a>':''}${btn('logout','退出登录','textLink')}</div>`)
 }catch(e){toast(e.message)}
}
const reviewNames={pending:'待审核',approved:'已通过',rejected:'已退回',removed:'已下架',withdrawn:'已撤回'}
function reviewForm(title,content,label,send){
 modal(title,`<form id="reviewForm">${content}<div class="error" id="err" role="alert"></div>
  <button type="submit" class="btn primary wide">${label}</button></form>`,'reviewSheet')
 const form=$('#reviewForm')
 form.onsubmit=async e=>{
  e.preventDefault()
  if(form.inert)return
  form.inert=true
  try{
   const message=await send(Object.fromEntries(new FormData(form)))
   if(!form.isConnected||!$('#dialog').open)return
   if(message){$('#dialog').close();toast(message)}
   else await reviews()
  }catch(e){if(form.isConnected)error(e.message)}
  finally{form.inert=false}
 }
}
function review(id){
 const r=db.releases.find(item=>item.id===id)
 if(!r)return toast('找不到本机发布版本。')
 if(!cloud.user){
  loginContext={draft:db.projects.find(p=>p.id===r.pid),release:r}
  return login()
 }
 if(!cloud.demo&&cloud.user.role==='admin')return modal('请使用创作者账号', '<p>管理员负责审核。请用独立的创作者账号创作和送审。</p>')
 const {v,title,intro,allow,cfg,ui}=r
 const owner=cloud.user.id
 reviewForm('提交在线审核',`<div class="sourceCard"><div class="mini" style="background-image:url(${art[cfg.theme]})">${badgeArt(cfg)}</div>
  <div><b>${esc(title)} · v${v}</b><p>${esc(desc(cfg))} · ${allow?'允许二创':'仅游玩'}</p></div></div>
  <p>${esc(intro)}</p>${lineage(r)}
  <label>公开署名<input name="author" maxlength="24" required value="${esc(r.author)}"></label>
  <label class="listingChoice"><input type="checkbox" name="listed">公开上架到思无界</label>
  <p class="disclaimer">勾选后，审核通过即展示在平台首页和发现游戏。同一项目的公开版本将合并展示，默认打开版本号最高的一版。不勾选则仅通过链接分享，拿到链接的人都能玩。更改范围需另发版本。</p>
  <p class="disclaimer">只上传这一版的名称、简介、署名、规则、界面、二创许可、展示范围和来源。公开上架时还会提交项目编号用于归组。草稿和对话保留在本机。</p>
  ${btn('reviews','查看审核记录','textLink')}`,'确认送审',async({author,listed})=>{
   await service('reviews',{owner,release:{id,v,title,intro,author,allow,cfg,ui,listed:listed==='on',
     ...(listed==='on'&&/^[a-zA-Z0-9_-]{6,80}$/.test(r.pid)?{workKey:r.pid}:{}),source:r.line.at(-1)?.id}})
  })
}
let reviewRequest=0
async function reviews(page=1){
 if(!cloud.user){loginContext={reviews:true};return login()}
 const request=++reviewRequest, owner=cloud.user.id
 modal('审核记录','<p role="status">正在读取审核结果…</p>','reviewSheet')
 const loading=$('#dialog [role=status]')
 try{
  const data=await service('reviews?size=6&page='+(Number(page)||1))
  if(request!==reviewRequest||!loading.isConnected||!$('#dialog').open||cloud.user?.id!==owner)return
  const rows=data.rows.map(r=>{
   const local=db.releases.find(item=>item.id===r.release)
   const edit=local&&['rejected','removed','withdrawn'].includes(r.status)
   return `<section class="reviewRow"><div class="row"><b>${esc(r.title)} · v${r.v}</b><span class="reviewState ${r.status}">${reviewNames[r.status]}</span></div>
    <small>#${r.id} · ${recordDate(r.created)} 送审 · ${r.listed?'公开上架':'仅链接分享'}</small>
    ${r.reason?'<p class="reason">'+esc(r.reason)+'</p>':''}
    ${edit?'<p>修改草稿后请重新试玩、发布并送审新版本。</p>':''}
    <div class="accountLinks">
    ${r.url?`<a class="btn" target="_blank" rel="noopener" href="${esc(r.url)}">打开分享页</a>${btn('copyLink','复制链接','btn',r.url)}`:''}
    ${edit?btn('open','编辑草稿','btn',local.pid):''}
    ${['pending','approved'].includes(r.status)?btn('withdraw','撤回','textLink',r.id+'-'+r.status):''}
    </div></section>`
  }).join('')
  modal('审核记录',`<p class="disclaimer">在线分享仅限通过审核的版本。本机发布记录和导出文件不受影响。</p>
   ${rows||'<p>还没有送审作品。在「发布记录」打开版本，选择「提交在线审核」。</p>'}
   <div class="accountLinks">${btn('reviews','刷新','textLink',data.page)}<div class="push"></div>
    ${data.page>1?btn('reviews','上一页','textLink',data.page-1):''}
    ${data.total>data.page*data.size?btn('reviews','下一页','textLink',data.page+1):''}</div>`,'reviewSheet')
 }catch(e){if(loading.isConnected)loading.textContent=e.message}
}
async function copyLink(path){
 const url=new URL(path,location.origin).href
 try{await navigator.clipboard.writeText(url);toast('已复制分享链接。')}
 catch{modal('复制分享链接',`<label>请手动复制<input readonly value="${esc(url)}"></label>`);$('#dialog input').select()}
}
function withdraw(key){
 const [id,status]=key.split('-'),owner=cloud.user.id
 reviewForm('撤回版本 #'+id,'<p>撤回后将停止审核或关闭在线链接。本机版本仍保留，再次送审需要发布新版本。</p>','确认撤回',
  async()=>{await service('reviews/withdraw',{owner,id:+id,status})})
}
function report(id){
 if(!cloud.user){loginContext={report:id};return login()}
 const owner=cloud.user.id
 reviewForm('举报这个版本',`<p>${esc(gift.title)} · v${gift.v}</p>
  <label>问题说明<textarea name="reason" rows="4" required minlength="2" maxlength="240" placeholder="请说明问题出现的位置和具体内容"></textarea></label>
  <p class="disclaimer">仅管理员可查看说明。请勿填写个人联系方式。</p>`,'提交举报',async({reason})=>{
   const result=await service('reviews/report',{owner,id,reason})
   return result.duplicate?'你已举报过此版本。':'已提交举报，感谢反馈。'
  })
}
function platformShelf(homePage){
 const action=homePage?btn('discover','查看全部'+icon('right',17),'more'):'<button type="button" class="more" data-refresh>刷新</button>'
 const choices={...modes,scene:'互动场景',scene3d:'3D 场景'}
 return `<section class="platformShelf ${homePage?'wrap featured':''}" aria-labelledby="platformHeading">
  <div class="sectionHead"><h2 id="platformHeading">${homePage?'最新上架':'平台游戏'}</h2>${action}</div>
  ${homePage?'':`<form class="workSearch" role="search" aria-label="搜索平台作品">
   <label>${icon('search',17)}<input type="search" name="q" maxlength="64" aria-label="搜索平台作品、简介或署名" placeholder="搜索作品、简介或署名"></label>
   <select name="mode" aria-label="玩法"><option value="">全部玩法</option>${Object.entries(choices).map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join('')}</select>
   <select name="remix" aria-label="二创许可"><option value="">全部许可</option><option value="1">可二创</option><option value="0">仅游玩</option></select>
   <button class="btn primary" type="submit">搜索</button><button class="textLink" type="reset">清空</button>
  </form>`}
  <div class="cards"></div><div class="shelfNotice" role="status">正在加载平台游戏…</div></section>`
}
function platformCard(item,homePage){
 const {releaseId,title,author,intro,v,allow,mode,workId,versionCount}=item
 if(!/^shared-[a-f0-9-]{36}$/.test(releaseId))throw new Error('无效的分享编号')
 const label=mode==='scene'?'互动场景':mode==='scene3d'?'3D 场景':Object.hasOwn(modes,mode)?modes[mode]:'游戏'
 const theme=mode==='tap'?'wood':mode==='avoid'?'neon':mode==='water'?'sea':'sky'
 const card=`<a class="card" href="/play/${releaseId}" aria-label="游玩《${esc(title)}》 · v${v}">
  <span class="poster" style="background-image:url(${posterFor({theme,mode})})">
   <span class="stamp">${allow?'可二创':'仅游玩'} · v${v}</span><span class="playDot">${icon('play',22)}</span></span>
  <span class="titleRow"><strong>${esc(title)}</strong><small>${esc(label)}</small></span>
  <span class="by">${avatar(0)}${esc(author)}</span><span class="shelfIntro">${esc(intro)}</span></a>`
 if(homePage)return card
 const history=versionCount>1&&/^work-[a-f0-9-]{36}$/.test(workId)
  ?`<button type="button" class="textLink" data-work="${workId}" aria-label="查看《${esc(title)}》的 ${versionCount} 个公开版本">查看 ${versionCount} 个公开版本 ${icon('right',14)}</button>`:''
 return `<article class="publicWork">${card}${history}</article>`
}
function showWorkVersions(workId){
 modal('公开版本','<p>按审核通过时间排列，选择版本即可打开当时的作品。</p><div class="workHistory"></div><div class="shelfNotice" role="status"></div>','reviewSheet')
 const dialog=$('#dialog')
 const list=dialog.querySelector('.workHistory')
 loadCatalogPage(dialog,list,new URLSearchParams({workId,limit:8}),item=>{
  const {releaseId,title,author,v,allow,intro}=item
  if(item.workId!==workId||!/^shared-[a-f0-9-]{36}$/.test(releaseId))throw new Error('无效的版本')
  return `<a class="reviewRow" href="/play/${releaseId}"><strong>${esc(title)} · v${v}</strong>
   <small>${esc(author)} · ${allow?'可二创':'仅游玩'}</small><p>${esc(intro)}</p></a>`
 },'没有可用的公开版本。')
}
// One request per result set. A changed search or closed dialog invalidates the old page.
function loadCatalogPage(root,list,params,renderItem,empty,homePage=false){
 const notice=root.querySelector('.shelfNotice')
 const alive=()=>list.isConnected&&(!root.matches('dialog')||root.open)
 function action(label,cursor){
  const button=document.createElement('button')
  button.type='button';button.className='btn';button.textContent=label
  button.onclick=()=>load(cursor)
  notice.append(button)
 }
 async function load(cursor){
  notice.textContent='正在加载平台游戏…'
  const query=new URLSearchParams(params)
  if(cursor)query.set('cursor',cursor)
  try{
   const page=await service('v1/catalog?'+query)
   if(!alive())return
   list.insertAdjacentHTML('beforeend',page.items.map(renderItem).join(''))
   notice.textContent=list.childElementCount?'':empty
   if(!homePage&&page.nextCursor)action('加载更多',page.nextCursor)
  }catch{
   if(!alive())return
   notice.textContent='平台游戏暂时无法加载，本机作品仍可玩。'
   action('重试',cursor)
  }
 }
 load()
}
function loadPlatformShelf(root,homePage){
 const form=root.querySelector('.workSearch')
 function refresh(){
  const params=new URLSearchParams({view:'works',limit:homePage?4:12})
  if(form)for(const [key,value] of new FormData(form))if(value.trim())params.set(key,value.trim())
  const list=document.createElement('div')
  list.className='cards'
  root.querySelector('.cards').replaceWith(list)
  loadCatalogPage(root,list,params,item=>platformCard(item,homePage),
   params.size>2?'没有匹配的公开作品，请调整条件或清空筛选。':'还没有公开上架的作品。',homePage)
 }
 if(form){
  form.onsubmit=e=>{e.preventDefault();refresh()}
  form.onreset=()=>setTimeout(refresh,0)
  form.onchange=e=>{if(e.target.tagName==='SELECT')refresh()}
  root.querySelector('[data-refresh]').onclick=refresh
  root.addEventListener('click',e=>{
   const button=e.target.closest('[data-work]')
   if(button)showWorkVersions(button.dataset.work)
  })
 }
 refresh()
}
const serviceActions={
 chooseTeam(id){
  if(!cloud?.online||!cloud.teams?.some(t=>String(t.id)===id))return
  selectedModel='team:'+id
  refreshBars()
 },
 chooseModel(id){
  if(id&&(!cloud?.online||!cloud.models.some(m=>String(m.id)===id&&m.ready)))return
  selectedModel=id
  refreshBars()
 },
 review,reviews,report,withdraw,copyLink,
 modelsInfo,account(){accountPage()},login(){login()},register(){login(true)},
 sendCode,showPassword(_,button){
  const input=button.form.elements.password, show=input.type==='password'
  input.type=show?'text':'password'
  button.textContent=show?'隐藏':'显示'
  button.setAttribute('aria-pressed',String(show))
 },
 historyList(page){accountPage('history',+page)},ledgerList(page){accountPage('ledger',+page)},
 async logout(){
  try{useAccount(await service('logout',{}));selectedModel='';go('home')}
  catch(e){toast(e.message)}
 },
 async recover(id){
  try{
   const result=await service('result?id='+id)
   if(result.user.id!==cloud.user.id||!result.cfg||validate(result.cfg))return toast('无法恢复，请刷新后再试。')
   // A different tab may have saved a newer workspace while this tab was waiting.
   if(!volatile)loadDrafts()
   if(volatile)return toast('无法读取本机草稿，请检查存储后重试。')
   makeProject('从生成记录 #'+id+' 另存',result.cfg,null,receiptText(result)+' · 免费另存')
  }catch(e){toast(e.message)}
 }
}
// The original POST is the sole source of the result. Status reads are optional and
// never retried as generation, including on older deployments without /progress.
function modelPreview(payload,unchanged){
 return {forced:payload.forced,async run(signal,report){
  generating=true
  const watch=new AbortController()
  const abort=()=>watch.abort()
  signal.addEventListener('abort',abort,{once:true})
  let timer
  async function checkStatus(){
   try{
    const {status}=await service('progress?request='+encodeURIComponent(payload.request),null,watch.signal)
    if(watch.signal.aborted)return
    if(status==='pending')report('服务已受理，正在生成游戏规则…')
    if(status==='success')return report('生成完成，正在接收结果…')
    if(status==='failed')return report('生成未完成，正在核对原因…')
    timer=setTimeout(checkStatus,2200)
   }catch{
    if(!watch.signal.aborted)report('正在等待生成结果，暂时无法查询进度。')
   }
  }
  timer=setTimeout(checkStatus,650)
  try{
   const result=await service('generate',payload,signal)
   if(signal.aborted||cloud.user?.id!==payload.owner||result.user?.id!==payload.owner||
    result.status!=='success'||!canPreview(result.cfg)||validate(result.cfg))
    throw new Error('请从生成记录中核对本次结果。')
   cloud.user=result.user
   refreshBars()
   if(!unchanged())throw new Error('草稿已变化，未应用本次结果。请在生成记录中免费另存成功的规则。')
   report('已收到完整规则，正在验证可玩性…')
   return {cfg:result.cfg,receipt:receiptText(result)}
  }catch(e){
   if(!signal.aborted&&['stale','balance','paused','unavailable'].includes(e.code)){
    const fresh=await service('catalog',null,signal).catch(()=>null)
    if(!signal.aborted&&fresh?.user?.id===cloud.user?.id){
     useAccount(fresh)
     refreshBars()
    }
   }
   if(!signal.aborted){
     if(payload.kind==='edit'&&!$('#say').value)$('#say').value=live?.prompt||payload.prompt
     error(e.message)
   }
   throw {userMessage:e.message}
  }finally{
   generating=false
   clearTimeout(timer)
   watch.abort()
   signal.removeEventListener('abort',abort)
  }
 }}
}
function pending(value) {
 generating=value
 $('#app').inert=value
 const fork=$('#fork')
 if(fork)fork.inert=value
 for(const state of $$('.generationState'))state.textContent=value?'正在生成并检查规则…':''
}
$('#dialog').addEventListener('close',()=>{
 if(live?.kind==='remix'&&!$('#dialog').open)clearPreview()
})
$('#dialog').addEventListener('cancel',e=>{if(generating)e.preventDefault()})
function usageFeedback(decision,base,apply) {
 const {status,reason,message,cfg,fields}=decision
 if(status==='local')return apply(cfg,'本地规则 · 免费')
 const box=$('dialog[open] #err')||$('#err')
 error(message)
 function choice(value,label,action) {
  const button=document.createElement('button')
  button.type='button'
  button.className='btn'
  button.value=value
  button.textContent=label
  button.addEventListener('click',action)
  box.append(' ',button)
 }
 if(reason==='choose_mode'&&$('#mode')){
  for(const [value,label] of Object.entries(modes)){
   choice(value,label,()=>{
    const idea=$('#idea'),text=idea.value.trimEnd()+'，'+label
    if(text.length>idea.maxLength)return error('请缩短描述后再选择玩法，原文已保留。')
    idea.value=text
    box.textContent='已选择'+label+'，点击「开始创作」继续。'
    $('#idea').focus()
   })
  }
 }
 if(status==='confirm'){
  const summary=fields.map(key=>labels[key]+' '+pick(base,key)+' → '+pick(cfg,key)).join('，')
  box.append(' 只应用以下改动吗？'+summary+'。')
  choice('apply','确认应用',()=>apply(cfg,'本地规则 · 免费','确认修改：'+summary))
  choice('cancel','取消',()=>{box.textContent='未修改草稿。'})
 }
}
async function requestGame(input,apply) {
 if(generating||live?.remote&&live.busy)return
 if(input.kind==='create'&&!input.guided&&$('#mode')?.value)input={...input,forced:$('#mode').value}
 const {kind,prompt,base,forced,guided}=input
 // Even a free edit can replace a stopped sample or discard a paid receipt.
 if(kind==='edit'&&live?.remote)return error('请先应用或放弃这轮预览。')
 if(kind==='edit'&&!selectedModel&&canPreview(base)&&(live?.kind==='edit'||previewPlan(prompt,base).tone))
  return localGame(input,apply)
 if(selectedModel&&duoIntent(prompt,base))return error('双人协作使用本地规则，请先切换至本地规则。本次未提交任务。')
 if(selectedModel&&badmintonIntent(prompt,base,forced))return error('羽毛球使用本地规则，请先切换至本地规则。本次未提交任务。')
 if(selectedModel&&duelIntent(prompt,base,forced))return error('双人对战使用本地规则，请先切换至本地规则。本次未提交任务。')
 if(selectedModel&&sceneIntent(prompt,base))return error('互动场景使用本地规则，请先切换至本地规则。本次未提交任务。')
 if(selectedModel&&weft.decodeWater(prompt,base,forced))return error('挖土引水使用本地规则，请先切换至本地规则。本次未提交任务。')
 if(selectedModel&&(isPlatform(base.mode)||isPlatform(forced)||isPlatform(decode(prompt,base).cfg?.mode)))
  return error('横版闯关使用本地规则，请先切换至本地规则。本次未提交任务。')
 if(guided&&!prompt)return localGame(input,apply)
 if(!selectedModel&&(!cloud?.usagePolicy||!['collect','avoid','tap'].includes(base.mode)||
    (forced&&!['collect','avoid','tap'].includes(forced))||
    duoIntent(prompt,base)||badmintonIntent(prompt,base,forced)||duelIntent(prompt,base,forced)||sceneIntent(prompt,base)||
    weft.decodeWater(prompt,base,forced)||isPlatform(decode(prompt,base).cfg?.mode)))return localGame(input,apply)
 if(cloud?.usagePolicy||teamMode()){
  let decision
  try{decision=guided?weft.classify(prompt,'edit',base,''):weft.classify(prompt,kind,base,forced)}
  catch{return error('暂时无法判断用途，请重新描述游戏规则。')}
  if(guided&&decision.fields.some(key=>['mode','theme','item'].includes(key)))
   return error('补充想法与所选分类或风格冲突。请调整选项，或只补充时长、数量等规则。')
  if(decision.status!=='cloud')return usageFeedback(decision,base,apply)
 }
 if(!selectedModel)return cloud?.usagePolicy?error('本地规则不能自动平衡难度。请指定时长、目标或速度，或选择云端模型。'):localGame(input,apply)
 const model=activeModel()
 if(!selectionReady(model))return error('此模型暂不可用，请重新选择。')
 if(!cloud.user)return accountPage()
 // The server knows about credits granted and prices changed in other tabs.
 const payload={kind,prompt,base,forced,...(guided?{guided}:{}),owner:cloud.user.id,...(teamMode()?{team:model.id}:model.team?{team:model.team}:{model:model.id}),revision:model.revision,request:crypto.randomUUID()}
 const draft=kind==='edit'?project().versions[0]:null
 const key=dbkey
 const unchanged=()=>{
  if(key!==dbkey||cloud.user?.id!==payload.owner)return false
  if(draft&&(screen!=='studio'||draft!==project()?.versions[0]))return false
  try{
   const stored=localStorage.getItem(key)
   return !volatile&&(stored===null?db.projects.length===0&&db.releases.length===0:
    JSON.stringify(JSON.parse(stored))===JSON.stringify(db))
  }catch{return false}
 }
 if(!unchanged())return error('本机草稿已变化或无法读取，请刷新后再提交。')
 if(!teamMode()&&!guided&&kind!=='remix'&&canPreview(base)){
   if(kind==='edit'&&!canChange('chat'))return
   const plan=kind==='edit'?previewPlan(prompt,base):{rules:prompt}
   if(plan.error)return error(plan.error)
   if(!plan.rules)return localStudioEdit(prompt)
   payload.prompt=plan.rules
   return startPreview({kind,prompt,base,plan,remote:modelPreview(payload,unchanged)})
 }
 const origin=kind==='edit'?editOrigin(prompt):null
 const analysis=weft.analyzeEdit(prompt,base,forced)
 pending(true)
 try{
  const result=await service('generate',payload)
  if(!unchanged()){
   if(result.user?.id===cloud.user?.id){cloud.user=result.user;refreshBars()}
   return error('草稿已变化，未应用本次结果。请在生成记录中免费另存成功的规则。')
  }
  if(result.status!=='success' && result.kind===kind)return usageFeedback(result,base,apply)
  if(result.user?.id!==cloud.user.id||result.status!=='success'||validate(result.cfg))
   throw new Error('请从生成记录中核对本次结果。')
  cloud.user=result.user
  const report='本地规则分析 · '+coverageText(analysis.coverage)
  if(origin)previewAssistant(origin,result.cfg,report,receiptText(result))
  else apply(result.cfg,receiptText(result),prompt,report)
 }catch(e){
  if(['stale','balance','paused','unavailable','scope','model','length','suspended','cooldown','daily','limited'].includes(e.code)){
   const fresh=await service('catalog').catch(()=>null)
   if(fresh?.user?.id===cloud.user.id){
    useAccount(fresh)
    refreshBars()
   }
  }
  error(e.message)
 }finally{pending(false)}
}
