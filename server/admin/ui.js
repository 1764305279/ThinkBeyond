'use strict'

const $ = q => document.querySelector(q)
const safe = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const num = n => n == null ? '—' : n.toLocaleString('zh-CN')
const date = t => new Date(t + 28800000).toISOString().slice(5,16).replace('T',' ')
const when = t => new Date(t + 28800000).toISOString().slice(0,19).replace('T',' ')
const paths = {
  reviews:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6zM8 12l3 3 5-6',
  overview:'M3 3h7v8H3zM14 3h7v5h-7zM3 15h7v6H3zM14 12h7v9h-7z',
  models:'M12 2 2 7l10 5 10-5zM2 12l10 5 10-5M2 17l10 5 10-5',
  channels:'M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4',
  compute:'M4 4h16v6H4zM4 14h16v6H4zM7 7h1m-1 10h1M12 10v4',
  users:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7.5m2 3a5 5 0 0 1 4 5V21',
  jobs:'M4 6h3m4 0h10M4 12h3m4 0h10M4 18h3m4 0h10',
  audit:'M6 3h8l5 5v13H5V3zM14 3v6h5M9 13h6M9 17h4',
  ledger:'M3 8V6q0-2 2-2h13v4M4 8h17v13H5q-2 0-2-2V8zM21 12h-5q-3 2 0 5h5',
  settings:'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h11m4 0h3M13 4v4M7 10v4m7 2v4',
  arrow:'M4 12h16m-6-6 6 6-6 6', right:'M9 6l6 6-6 6', back:'M15 6l-6 6 6 6',
  logout:'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5', close:'M6 6l12 12M18 6 6 18',
  add:'M12 4v16M4 12h16',refresh:'M20 10a8 8 0 1 0-.5 6M20 4v6h-6',
  success:'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9ZM8 12l3 3 5-6',
  spark:'M11 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v5m-2.5-2.5h5',
  link:'M14 3h7v7M21 3 10 14m0-10H4v16h16v-6', export:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  empty:'M3 5h7l2 3h9v12H3zM3 11h18', menu:'M4 6h16M4 12h16M4 18h16'
}
const icon = (key, size=18) => `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`
const logo = `<div class="logo"><img alt="" src="/admin/ThinkBeyond.svg"><b>ThinkBeyond</b></div>`
paths.costs = paths.ledger
paths.updates = paths.refresh
paths.agents = 'M9 3h6v6H9zM3 15h6v6H3zM15 15h6v6h-6zM12 9v3M6 15v-3h12v3'
paths.mail = 'M3 5h18v14H3zM3 6l9 7 9-7'
paths.agents = 'M9 3h6v6H9zM3 15h6v6H3zM15 15h6v6h-6zM12 9v3M6 15v-3h12v3'
const titles = {overview:'运营概览',jobs:'生成记录',costs:'调用成本',models:'模型与定价',channels:'算力渠道',users:'账号管理',ledger:'积分流水',audit:'操作日志',settings:'运营设置'}
titles.reviews='作品审核'
const reviewStates={pending:'待审核',approved:'已通过',rejected:'已退回',removed:'已下架',withdrawn:'已撤回'}
paths.budgets = paths.settings
paths.risk = 'M12 3 4 6v5c0 5 3 8 8 11 5-3 8-6 8-11V6l-8-3ZM8.5 12l2.5 2.5 4.5-5'
const sub = {
  agents:'配置主要负责人的协作规则，预览每个职位收到的内容。',
  reviews:'核对公开内容、来源署名和玩法。只有通过审核的版本可通过链接游玩。',
  overview:'按北京时间统计。创作指标排除渠道测试，采购成本单列测试开销。',
  budgets:'按北京时间统计，币种独立。达到 80% 提醒，达到上限暂停。变更限额后按原调用记录复算。',
  costs:'按调用统计估算成本。采购估算保留原始用量口径，预算待核对可按账单核销。',
  jobs:'查看每次生成的模型、计费结果与上游用量。',compute:'管理自定义 API 账号、算力分组和 Agent 阶段计费。',users:'管理创作者账号、访问状态与积分余额。',
  models:'按成功生成次数计价。新价格仅对后续提交生效。',channels:'检查服务端配置和最近一次调用结果。',
  ledger:'按入账时间排列，已预留的积分暂不计入流水。',audit:'查看管理员操作与账号创建记录。',settings:'配置新用户权益和全站生成限制。'
}
sub.risk = '限制云端生成，复核异常账号。本地规则、试玩和已发布作品仍可使用。'
const assetTypes = {
  effects:{title:'特效库', hint:'标注特效的视觉风格、触发时机和持续时间。', formats:'PNG、JPG、WebP、GIF、JSON',
    path:'M10 3l2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5L10 3ZM19 2v6m-3-3h6m-2 12v4m-2-2h4',
    example:'萤火散开', tags:'微光，森林，收集', usage:'拾取成功时在物品中心播放一次，持续 0.6 秒。'},
  actions:{title:'动作库', hint:'记录动作适用的角色、骨架和衔接条件。', formats:'GLB、JSON',
    path:'M14 4a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM4 10l4-3 5 2 3 4h5M13 9l-4 6 5 2-1 5M9 15l-4 5H2',
    example:'起跳', tags:'人形，跳跃，单次', usage:'使用人形骨架，离地时播放一次，随后接下落动作。'},
  models:{title:'模型库', hint:'记录模型的比例、朝向和适用场景，上传自包含的 GLB。', formats:'GLB',
    path:'M12 2l9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
    example:'海岸灯塔', tags:'低多边形，海岛，建筑', usage:'底面中心对齐地面，高 8 米，入口朝向正 Z 轴。'},
  ui:{title:'UI 库', hint:'按套保存、启用和下载 UI。为每个组件标注用途，方便 Agent 成套选用。', formats:'PNG、JPG、WebP',
    path:'M3 4h18v16H3zM3 9h18M10 9v11M14 13h3M14 16h2',
    example:'海岛探险', tags:'海洋，卡通，主菜单', usage:'主菜单统一使用本套组件，主按钮和按下状态保持同一尺寸。'}
}
const assetPages = Object.keys(assetTypes).map(k=>'asset-'+k)
const assetCategory = () => assetPages.includes(page) ? page.slice(6) : ''
for (const key of assetPages) {
  const type = assetTypes[key.slice(6)]
  titles[key] = type.title
  sub[key] = type.hint
  paths[key] = type.path
}
const kinds = {probe:'渠道测试',create:'新建',edit:'修改',remix:'二创',gift:'开户赠送',adjust:'人工调整',generate:'生成扣费'}
const reasons = {format:'响应格式错误',network:'无法连接上游',upstream:'上游服务异常',timeout:'上游超时',limited:'上游繁忙',
  unsupported:'超出支持范围',auth:'渠道授权失败',rules:'规则校验未通过',unchanged:'无有效改动',disabled:'账号已停用',interrupted:'任务中断',internal:'服务异常'}
const pill = (label, cls='') => `<span class="pill ${cls}">${label}</span>`
const status = s => s === 'success' ? pill('成功','ok') : s === 'pending' ? pill('生成中','wait') : pill('失败','bad')
const btn = (action, label, id='', cls='text', disabled=false) => `<button type="button" data-do="${action}" data-id="${id}" class="${cls}" ${disabled?'disabled':''}>${label}</button>`
const empty = (label='暂无记录') => `<div class="empty">${icon('empty',30)}${label}</div>`
const input = (name,label,value='',attr='') => `<label>${label}<input name="${name}" value="${safe(value)}" ${attr}></label>`
const number = (name,label,value,min,max) => input(name,label,value,`type="number" min="${min}" max="${max}" required step="1"`)
const check = (name,label,value) => `<label class="check"><input name="${name}" type="checkbox" ${value?'checked':''}>${label}</label>`
const select = (name,labels,val,aria) => `<select name="${name}" aria-label="${aria}">${Object.entries(labels).map(([k,v])=>`<option value="${safe(k)}" ${String(val)===k?'selected':''}>${safe(v)}</option>`).join('')}</select>`
const loginFields = create => input('name','账号','','required minlength="2" maxlength="24" autocomplete="username"') +
  input('password', create?'密码（至少 10 位）':'密码','',`type="password" required minlength="10" maxlength="128" autocomplete="${create?'new':'current'}-password"`)
const warn = '<div class="warn" role="alert"></div>'
const details = pairs => '<dl>'+pairs.map(([k,v])=>`<div><dt>${k}</dt><dd>${safe(v)}</dd></div>`).join('')+'</dl>'
const el = $('#root'), dialog = $('#dialog')
let info, page, data, query, period = 7, chart, ticket = 0, timer
function toast(message) {
  clearTimeout(timer)
  $('#toast').textContent = message
  timer = setTimeout(() => $('#toast').textContent = '', 3500)
}
async function readUpdateStream(res,progress) {
  const reader=res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer=''
  try {
    for (;;) {
      const {value,done}=await reader.read()
      buffer+=value || ''
      const lines=buffer.split('\n')
      buffer=done?'':lines.pop()
      for (const line of lines) {
        if (!line.trim()) continue
        const frame=JSON.parse(line)
        if (frame.status || frame.error) return frame
        if (Number.isInteger(frame.progress) && frame.progress>0 && frame.progress<100 && typeof frame.stage==='string') {
          progress(frame.progress,frame.stage)
        }
      }
      if (done) throw new Error()
    }
  } catch {
    throw new Error('更新结果未确认，请刷新页面核对当前版本。')
  } finally {
    reader.releaseLock()
  }
}
async function api(path, body, progress) {
  const headers={'Content-Type':'application/json'}
  if (progress && window.TextDecoderStream) headers.Accept='application/x-ndjson'
  const res = await fetch('/api/'+path, body ? {method:'POST',headers,body:JSON.stringify(body)} : {})
    .catch(()=>{throw new Error('无法连接服务，请检查网络后重试。')})
  const stream=progress && res.headers.get('Content-Type')?.includes('application/x-ndjson')
  const json=stream ? await readUpdateStream(res,progress) : await res.json()
  if (!res.ok || (stream && json.error)) {
    if (res.status === 401 && page && path.startsWith('admin/')) {
      info.user = null
      gate()
    }
    throw new Error(json.error || '请求失败，请重试。')
  }
  return json
}
function gate() {
  ticket++
  page = null
  dialog.close()
  const setup = info.setup, denied = info.user && info.user.role !== 'admin'
  const title = setup ? '初始化管理员' : denied ? '需要管理员权限' : '登录管理后台'
  const message = setup ? '首次启动，请在本机设置管理员账号。完成后将关闭初始化入口。' :
    denied ? '当前登录的是创作者账号。请退出后使用管理员账号登录。' :
    info.demo ? '这是独立的本机演示。所有数据均为模拟，重启后重置，不产生真实费用。' : '使用管理员账号管理模型、账号与积分。'
  el.innerHTML = `<div class="gate">${logo}<section class="panel"><h1>${title}</h1><p>${message}</p>
    <form id="access">${denied || info.demo ? '' : loginFields(setup)}${warn}
    <button class="btn primary">${denied?'退出当前账号':setup?'创建管理员':info.demo?'以演示管理员进入':'登录后台'}${icon('arrow',16)}</button></form>
    </section><a href="/" class="return">返回创作台</a></div>`
}
const go = () => {
  const key=location.hash.slice(1).split('?')[0]
  return Object.hasOwn(titles,key)?key:'overview'
}
function mount() {
  if (info.user?.role !== 'admin') return gate()
  if (info.compute) titles.compute='算力分组'
  else delete titles.compute
  if (info.agents) titles.agents='Agent 编排'
  else delete titles.agents
  if (info.emailRegistration) {
    titles.mail='邮箱设置'
    sub.mail='设置创作者注册时接收验证码的发件邮箱。'
  }
  if (info.usagePolicy) {
    titles.risk = 'AI 风控'
    titles.budgets = '采购预算'
  }
  if (info.updates) {
    titles.updates='后台升级'
    sub.updates='从 GitHub 正式版检查并安装管理后台更新。'
  }
  const group = (label,pages) => `<h3>${label}</h3>${pages.map(k=>`<a class="navlink" href="#${k}">${icon(k)}${titles[k]}</a>`).join('')}`
  el.innerHTML = `<div class="frame">
    <button class="shade" data-do="menu" aria-label="收起菜单"></button>
    <aside>${logo}<nav>${group('运营中心',info.usagePolicy?['overview','reviews','jobs','costs','budgets','risk']:['overview','reviews','jobs','costs'])}${group('模型服务',[...(info.agents?['agents']:[]),'models','channels',...(info.compute?['compute']:[])])}
    ${group('素材管理库',assetPages)}
    ${group('用户与积分',['users','ledger'])}${group('系统管理',['audit','settings',...(info.emailRegistration?['mail']:[]),...(info.updates?['updates']:[])])}</nav><div class="grow"></div>
    <div class="account"><span class="avatar">${safe(info.user.name[0])}</span><div><b>${safe(info.user.name)}</b><small>管理员</small></div>
    <button data-do="logout" title="退出登录" aria-label="退出登录">${icon('logout')}</button></div></aside>
    <div><header><button class="menu" data-do="menu" aria-label="导航菜单">${icon('menu')}</button>
    <span class="muted">管理后台</span>${icon('right',14)}<b id="crumb"></b><div class="grow"></div>
    ${info.demo?pill('模拟环境','wait'):pill('正式环境','info')}<a class="text" href="/">创作台${icon('link',15)}</a></header>
    <main></main></div></div>`
  navigate()
}
function navigate() {
  if (!$('.frame')) return
  dialog.close()
  $('.frame').classList.remove('open')
  page = go()
  const job = new URLSearchParams(location.hash.split('?')[1]).get('job')
  query = {q:/^\d+$/.test(job)?'#'+job:'',filter:'',days:'',page:1}
  document.title = titles[page]+' · ThinkBeyond 管理后台'
  $('#crumb').textContent = (assetCategory()?'素材管理库 / ':'')+titles[page]
  document.querySelectorAll('nav a').forEach(a=>{
    a.classList.toggle('active',a.hash==='#'+page)
    if (a.hash==='#'+page) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  })
  $('main').innerHTML = '<p role="status">正在读取…</p>'
  scrollTo(0,0)
  load()
}
async function load() {
  const t = ++ticket
  const main = $('main')
  if (!main) return
  main.setAttribute('aria-busy','true')
  // The old rows remain visible until the response replaces them. Keep navigation available.
  if (main.querySelector('#search')) {
    main.querySelectorAll('button,input,select').forEach(control=>control.disabled=true)
  }
  try {
    const fetchPage = k=>api('admin/'+k)
    const result = page === 'overview' ? await Promise.all([fetchPage('overview?days='+period),fetchPage('jobs?size=6'),fetchPage('models'),fetchPage('settings')]) :
      assetCategory() ? await fetchPage('assets?'+new URLSearchParams({...query,category:assetCategory()})) :
        await fetchPage(page==='channels'?'models':page+'?'+new URLSearchParams(query))
    if (t !== ticket || !page) return
    data = result
    let ops = ''
    if (assetCategory()) ops = btn('assetManifest','Agent 清单','','btn')+
      btn('assetEdit',icon('add',16)+(assetCategory()==='ui'?'新增 UI 套件':'新增素材'),'','btn primary')
    if (page==='overview') ops = `<div class="tabs">${[7,14,30].map(n=>btn('period','近 '+n+' 天',n,'tab'+(period===n?' active':''))).join('')}</div>`
    if (page==='users') ops = btn('create-user',icon('add',16)+'创建账号','','btn primary')
    if (page==='budgets') ops = btn('newBudget','新增币种','','btn primary')
    if (page==='costs') ops = btn('exportCosts',icon('export',16)+'导出筛选结果','','btn',!data.total)
    if (page==='models') ops = btn('importModels','批量导入','','btn')+btn('model',icon('add',16)+'新增模型','','btn primary')
    if (page==='compute' && info.agents) ops = '<a class="btn" href="#agents">Agent 编排'+icon('right',16)+'</a>'
    if (['ledger','jobs','audit'].includes(page)) ops = btn('csv',icon('export',16)+'导出本页','','btn',!data.total)
    if (info.usagePolicy && ['jobs','costs','settings'].includes(page)) ops += '<a class="btn" href="#risk">AI 风控</a>'
    if (page==='risk') ops = '<a class="btn" href="#budgets">采购预算</a><a class="btn" href="#settings">全站开关</a>'
    const title = `<div class="head title"><div><h1>${titles[page]}</h1><p>${sub[page]}</p></div><div class="tools">${ops}
      <button class="btn icon" aria-label="刷新数据" title="刷新数据" data-do="refresh">${icon('refresh',17)}</button></div></div>`
    chart = null
    // Keep unsaved lead edits and their base revision across role and skill updates.
    const draft = main.querySelector('#agentSettings[data-dirty]')
    main.innerHTML = title + (assetCategory() ? assetLibrary.render() :
      ({overview, models, channels, compute, settings, mail, updates, agents, budgets, risk}[page] || records)())
    if (draft && page==='agents') $('#agentSettings').replaceWith(draft)
    if (page==='updates' && updateTask) paintUpdate()
    else if (page==='updates' && !info.demo && data.downloadsPending && attemptedBuild!==data.build.sha) {
      resumeDownloads(data.build.sha)
    }
    if (chart) draw()
  } catch(e) {
    if (t === ticket && page) {
      if (main.querySelector('#agentSettings')) toast(e.message)
      else main.innerHTML = `<div class="panel empty">${safe(e.message)}　${btn('refresh','重新加载')}</div>`
    }
  } finally {
    if (t === ticket) main.removeAttribute('aria-busy')
  }
}
function overview() {
  const [{totals:m,users,trend,ranking},recent,catalog,settings] = data
  const metric = (key,label,value,note,accent='#514ed5',wash='#eeefff') =>
    `<div class="metric" style="--accent:${accent};--wash:${wash}"><div class="metricHead">${label}<span class="symbol">${icon(key,19)}</span></div><strong>${value}</strong><small>${note}</small></div>`
  const complete = m.success + m.failed
  const ready = catalog.models.some(m=>m.enabled && catalog.channels.find(c=>c.id===m.channel)?.ready)
  chart = trend
  return `${!settings.online || !ready ? `<div class="callout">${settings.online?'暂无可用的云端模型，请检查渠道配置和上架状态。':'云端生成已暂停，本地规则仍可使用。'}　<a class="text" href="${settings.online?'#channels':'#settings'}">前往设置 ${icon('arrow',15)}</a></div>`:''}
  <div class="metrics">
  ${metric('spark','生成请求',num(m.calls),`<b>${num(m.active)}</b> 个调用账号`)}
  ${metric('success','生成成功率',complete?(m.success*100/complete).toFixed(1)+'%':'—',`<b>${num(m.success)} 成功</b> · ${num(m.failed)} 失败`,'#09816c','#e5f7f1')}
  ${metric('ledger','消耗积分',num(m.points),`按成功任务结算`,'#b56918','#fff3e1')}
  ${metric('users','账号总数',num(users.total),`期间新增 <b>+${num(users.fresh)}</b>`,'#3574d6','#eaf3ff')}
  </div>${costSummary(data[0].costs)}<div class="split">
  <section class="panel"><div class="head"><h2>生成趋势</h2><div class="legend"><span><i></i>总请求</span><span><i class="teal"></i>成功</span></div></div>
  <div class="plot"></div></section>
  <section class="panel"><div class="head"><h2>模型调用排行</h2><a class="text" href="#models">管理${icon('right',14)}</a></div>
  <div class="ranking">${ranking.length?ranking.map(r=>`<div class="rank"><div class="head"><span class="ellipsis">${safe(r.name)}</span><b>${num(r.calls)} 次　<small>${Math.round(r.calls*100/m.calls)}%</small></b></div><span class="track"><i style="width:${100*r.calls/m.calls}%"></i></span></div>`).join(''):empty('暂无模型用量')}</div>
  <div class="spend"><div><small>输入 Token</small><b>${num(m.input)}</b></div><div><small>输出 Token</small><b>${num(m.output)}</b></div><div><small>平均耗时</small><b>${duration(m.duration)}</b></div></div></section>
  </div><section class="panel"><div class="head"><h2>最近生成</h2><a class="text" href="#jobs">全部记录${icon('right',14)}</a></div>
  ${table('jobs',recent.rows,true)}</section>`
}
function draw() {
  const plot = $('.plot')
  if (!plot || !chart) return
  const w = plot.clientWidth, h = plot.clientHeight, top = 10, bottom = h-27
  const max = Math.ceil(Math.max(4,...chart.map(r=>r.calls))/4)*4
  const left = 15+String(max).length*7, dx = (w-left-18)/(chart.length-1)
  const x = i => left+i*dx, y = n=>bottom-n/max*(bottom-top)
  const poly = key=>chart.map((r,i)=>x(i)+','+y(r[key])).join(' ')
  const every = Math.ceil(45/dx)
  plot.innerHTML = `<svg role="img" aria-label="每日总请求和成功量" viewBox="0 0 ${w} ${h}">
    <defs><linearGradient id="fog" x2="0" y2="1"><stop stop-color="#7871f6" stop-opacity=".2"/><stop offset="1" stop-color="#7871f6" stop-opacity=".01"/></linearGradient></defs>
    ${[0,1,2,3,4].map(i=>`<text x="0" y="${y(i*max/4)+4}">${i*max/4}</text><path d="M${left} ${y(i*max/4)}H${w-12}" stroke="#e5eaf3" stroke-dasharray="4 4"/>`).join('')}
    <polygon points="${left},${bottom} ${poly('calls')} ${x(chart.length-1)},${bottom}" fill="url(#fog)"/>
    ${['calls','success'].map((k,j)=>`<polyline points="${poly(k)}" stroke="${j?'#1eaa95':'#5b57dc'}" stroke-width="${j?2:2.7}" fill="none" stroke-linejoin="round"/>`).join('')}
    ${chart.map((r,i)=>`${i%every===0?`<text x="${x(i)}" y="${h-4}" text-anchor="middle">${date(r.date).slice(0,5).replace('-','/')}</text>`:''}
    ${chart.length<15?`<circle cx="${x(i)}" cy="${y(r.calls)}" r="3" fill="#fff" stroke="#5b57dc" stroke-width="2"/>`:''}
    <rect x="${x(i)-(i?dx/2:10)}" y="0" width="${i===0||i===chart.length-1?dx/2+10:dx}" height="${bottom}" data-day="${i}" fill="transparent"/>`).join('')}</svg><div id="tip" hidden></div>`
  plot.onpointermove = e => {
    const r = chart[e.target.dataset.day], tip = $('#tip')
    tip.hidden = !r
    if (!r) return
    tip.innerHTML = `${date(r.date).slice(0,5)}<br>请求 ${r.calls} · 成功 ${r.success}<br>失败 ${r.failed} · ${r.points} 积分`
    tip.style.left = Math.max(0,Math.min(w-tip.offsetWidth,x(+e.target.dataset.day)+10))+'px'
  }
  plot.onpointerleave = () => $('#tip').hidden = true
}

const duration = n => n == null ? '—' : (n/1000).toFixed(2)+' s'
const charge = r => r.status==='pending' ? '预留 '+num(r.price) : r.status==='failed' ? '未扣费' : num(r.price)
const delta = n => (n>0?'+':'')+num(n)
const cellName = s => `<span title="${safe(s)}" class="ellipsis">${safe(s)}</span>`
const columns = {
  reviews:['审核号','作品 / 版本','账号','状态','举报','提交时间'],
  costs:['任务 / 调用','渠道','模型','类型','结果','采购版本','估算成本','时间'],
  jobs:['任务号','账号','模型','类型','状态','积分','耗时','提交时间'],
  users:['账号','角色','状态','可用积分','预留','调用次数','创建时间'],
  ledger:['流水号','账号','类型','变动','入账后余额','备注','关联任务','操作人','时间'],
  audit:['操作人','动作','变更内容','时间']
}
function cells(k,r) {
  if(k==='reviews')return ['#'+r.id,r.snapshot.title,r.username,reviewStates[r.status],r.reports,when(r.created)]
  if (k==='costs') return ['#'+r.job+' / '+(r.attempt??'—'),r.channel,r.name,kinds[r.kind],
    {pending:'生成中',success:'成功',failed:'失败'}[r.status],r.purchase?'#'+r.purchase:'—',
    r.amount==null?'待核对':r.amount+' '+r.currency,when(r.created)]
  if (k==='jobs') return ['#'+r.id,r.username,r.name,kinds[r.kind],
    {pending:'生成中',success:'成功',failed:'失败'}[r.status],charge(r),duration(r.duration),when(r.created)]
  if (k==='users') return [r.name,r.role==='admin'?'管理员':'创作者',r.enabled?'正常':'停用',num(r.balance-r.held),num(r.held),num(r.calls),when(r.created)]
  if (k==='ledger') return ['#'+r.id,r.username,kinds[r.kind],delta(r.delta),num(r.balance),r.note,r.job?'#'+r.job:'—',r.actor,when(r.created)]
  return [r.actor,r.action,r.detail,when(r.created)]
}
function table(k, rows, compact=false) {
  const heads = [...columns[k]]
  if (['users','jobs','reviews','costs'].includes(k)) heads.push('操作')
  if (compact) heads.splice(3,1)
  return `<div class="scroll" tabindex="0" role="region" aria-label="数据表格"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>
    ${rows.map(r=>{
      const values = cells(k,r).map(safe)
      values[values.length-1] = date(r.created)
      if (k==='reviews') {
        values[1]=`<b>${cellName(r.snapshot.title)}</b><small>v${r.snapshot.v} · ${r.snapshot.line.length?'二创':'原创'}</small>`
        values[2]=cellName(r.username)+(r.enabled?'':pill('停用','bad'))
        values[3]=pill(reviewStates[r.status],({approved:'ok',pending:'wait',removed:'bad',rejected:'bad'})[r.status])
        values[4]=r.reports?btn('reports',r.reports+' 条待处理',r.id,'text red'):'—'
        values.push(btn('review',r.status==='pending'?'审核':'详情',r.id))
      } else if (k==='jobs') {
        values[1]=cellName(r.username)
        values[2]=cellName(r.name)
        values[4]=status(r.status)
        values.push(btn('detail','详情',r.id))
        if (compact) values.splice(3,1)
      } else if (k==='costs') {
        values[2]=cellName(r.name)
        values[4]=status(r.status)
        const review=info.usagePolicy && r.currency && r.status!=='pending' && r.reviewed==null
        values.push(btn('callDetail','查看调用',rows.indexOf(r))+
          (review?btn('reviewCall',r.anomaly?'异常核销':'核销',rows.indexOf(r)):''))
        if(r.reviewed!=null)values[6]+='<small>核销 '+safe(r.posted+' '+r.currency)+'</small>'
      } else if (k==='users') {
        values[0]=`<div class="flex"><span class="sqr">${safe(r.name[0])}</span><b>${cellName(r.name)}</b></div>`
        if (r.email) values[0]+=`<small class="account-email">${cellName(r.email)}</small>`
        values[2]=r.enabled?pill('正常','ok'):pill('停用','bad')
        values.push(btn('adjust','调积分',r.id)+(r.role==='admin'?'':btn('status',r.enabled?'停用':'启用',r.id,r.enabled?'text red':'text')))
      } else if (k==='ledger') values[3]=`<b class="${r.delta<0?'minus':'plus'}">${delta(r.delta)}</b>`
      return `<tr>${values.map((v,i)=>`<td ${(k==='audit'&&i===2)||(k==='ledger'&&i===5)?'class="wrap"':''}>${v}</td>`).join('')}</tr>`
    }).join('') || `<tr><td colspan="${heads.length}">${empty('没有符合条件的记录')}</td></tr>`}
    </tbody></table></div>`
}
function costSummary(summary) {
  return `<section class="panel cost-summary"><div class="head"><h2>采购成本估算</h2>
    <a class="text" href="#costs">缺少估算 ${num(summary.unknown)} / ${num(summary.total)} 笔</a></div>
    ${summary.currencies.map(c=>`<div class="tools"><b>${safe(c.currency)} · ${safe(c.total)}</b>
    <span>创作成功 ${safe(c.success)}</span><span>创作失败 ${safe(c.failed)}</span><span>管理员测试 ${safe(c.probe)}</span></div>`).join('') ||
    '<div class="tools">暂无已知成本</div>'}</section>`
}
function costFilters() {
  const channels = Object.fromEntries(data.channels.map(c=>[c,c]))
  const models = Object.fromEntries(data.models.map(m=>[m.id,m.name+' #'+m.id]))
  return select('channel',{'':'全部渠道',...channels},query.channel||'','筛选渠道')+
    select('model',{'':'全部模型',...models},query.model||'','筛选模型')+
    select('type',{'':'全部调用',creator:'创作请求',probe:'管理员测试',unknown:'缺少估算',review:'预算待核对'},query.type||'','调用类型')
}
function records() {
  const opts = {reviews:{'':'全部状态',...reviewStates,reported:'有待处理举报'},users:{'':'全部状态',1:'正常',0:'停用'},jobs:{'':'全部状态',success:'成功',failed:'失败',pending:'生成中'},ledger:{'':'全部类型',gift:'赠送',adjust:'调整',generate:'扣费'}}[page]
  const placeholder = {reviews:'作品名、账号或 #审核号',users:info.emailRegistration?'搜索账号或邮箱':'搜索账号',ledger:'账号、备注或任务号',audit:'操作人、动作或变更内容',jobs:'账号、模型或任务号'}[page]
  const pages = Math.max(1,Math.ceil(data.total/data.size))
  return `${page==='costs'?costSummary(data):''}<section class="panel"><form class="tools" id="search">
  <input type="search" name="q" value="${safe(query.q)}" aria-label="搜索" maxlength="80" placeholder="${placeholder||'账号、模型或任务号'}">
  ${page==='costs'?costFilters()+select('filter',{'':'全部结果',success:'成功',failed:'失败',pending:'生成中'},query.filter,'调用结果'):''}
  ${opts?select('filter',opts,query.filter,'筛选状态或类型'):''}
  ${select('days',{'':'全部时间',1:'今天',7:'近 7 天',30:'近 30 天'},query.days,'时间范围')}
  <button class="btn primary">查询</button>${btn('reset','重置')}</form>${table(page,data.rows)}
  <div class="pager"><span>共 ${num(data.total)} 条</span><div class="flex">
  ${btn('page','上一页',data.page-1,'btn',data.page<=1)}${data.page} / ${pages}${btn('page','下一页',data.page+1,'btn',data.page>=pages)}
  </div></div></section>`
}
const taskOptions={create:'taskCreate',edit:'taskEdit',remix:'taskRemix'}
const riskNote=()=>input('note','变更原因（请勿填写用户原文）','','required minlength="2" maxlength="80"')
const authorized=(rule,m)=>rule.models===null || rule.models.some(x=>x.id===m.id && x.revision===m.revision)
function risk(){
  const pages=Math.max(1,Math.ceil(data.total/data.size))
  const groups=Object.entries(data.groups).map(([key,rule],index)=>{
    const models=data.models.filter(m=>authorized(rule,m))
    const expired=(rule.models?.length||0)-models.length
    const grants=rule.models===null?'跟随上架':models.length?models.map(m=>safe(m.name)).join('、'):'未授权'
    return `<tr><td><b>${safe(data.names[key])}</b></td><td>${rule.minute}</td>
      <td>${num(Math.min(data.daily,rule.daily))}${rule.daily>data.daily?'<small>受全站上限约束</small>':''}</td>
      <td>${rule.chars} 字</td><td>${rule.tasks.map(k=>kinds[k]).join('、')||'未开放'}</td>
      <td class="wrap">${grants}${expired>0?'<small>'+expired+' 项授权已失效</small>':''}</td>
      <td>${btn('groupEdit','调整',index)}</td></tr>`
  }).join('')
  const members=data.rows.map(r=>{
    const cooling=r.cooldown_until>data.now
    const state=r.suspended?pill('暂停 · 待复核','bad'):cooling?pill('冷却中','wait')+'<small>至 '+when(r.cooldown_until)+'</small>':pill('正常','ok')
    const limit=Math.min(data.daily,data.groups[r.risk_group].daily)
    return `<tr><td>${cellName(r.name)}<small>#${r.id}</small></td><td>${safe(data.names[r.risk_group])}</td>
      <td>${r.used} / ${limit}</td><td>${r.rejected}</td><td>${state}</td><td>${btn('assign','分组',r.id)}
      ${cooling||r.suspended?btn('release','复核解除',r.id):''}${!r.suspended?btn('suspend','暂停',r.id,'text red'):''}</td></tr>`
  }).join('')
  const stats=Object.keys(taskOptions).map(k=>{
    const row=data.today.find(r=>r.kind===k)||{}
    return '<tr><td>'+kinds[k]+'</td>'+['local','confirmed_preview','clarified','unsupported','rejected','retried','admitted','success']
      .map(field=>'<td>'+num(row[field]||0)+'</td>').join('')+'</tr>'
  }).join('')
  return `<section class="panel" id="risk-groups">
    <div class="head"><h2>分组额度 · 策略 #${data.revision}</h2>${pill(data.online?'云端开放':'全站暂停',data.online?'ok':'wait')}</div>
    <div class="scroll"><table><thead><tr><th>分组</th><th>每分钟</th><th>每日有效上限</th><th>描述</th><th>任务</th><th>模型授权</th><th>操作</th></tr></thead>
    <tbody>${groups}</tbody></table></div>
    <div class="head"><p>60 秒内 ${data.threshold} 次用途无关，冷却 ${data.cooldown} 分钟。恢复后 24 小时内再次触发，暂停至人工复核。</p>
    ${btn('cooldown','调整冷却规则','','btn')}</div></section>
    <section class="panel" id="risk-members"><div class="head"><h2>账号与复核</h2><a class="text" href="#audit">操作日志</a></div>
    <form class="tools" id="search"><input type="search" name="q" value="${safe(query.q)}" aria-label="搜索账号" maxlength="80" placeholder="搜索账号">
    ${select('filter',{'':'全部账号',restricted:'冷却与暂停'},query.filter,'云端权限')}
    <button class="btn primary">查询</button>${btn('reset','重置')}</form>
    <div class="scroll"><table><thead><tr><th>账号</th><th>分组</th><th>今日生成 / 上限</th><th>近 24 小时无关拒绝</th><th>云端权限</th><th>操作</th></tr></thead>
    <tbody>${members||'<tr><td colspan="6">'+empty('没有符合条件的账号')+'</td></tr>'}</tbody></table></div>
    <div class="pager"><span>共 ${num(data.total)} 条</span><div class="flex">${btn('page','上一页',data.page-1,'btn',data.page<=1)}
    ${data.page} / ${pages}${btn('page','下一页',data.page+1,'btn',data.page>=pages)}</div></div></section>
    <section class="panel"><div class="head"><h2>今日用途判断</h2><a class="text" href="#costs">查看调用成本</a></div>
    <div class="scroll"><table><thead><tr><th>任务</th><th>本地完成</th><th>待确认</th><th>追问</th><th>未支持</th><th>无关拒绝</th><th>拒绝后再接单账号</th><th>云端接单</th><th>生成成功</th></tr></thead>
    <tbody>${stats}</tbody></table></div><div class="head"><p>按北京时间统计，仅含服务端收到的创作请求。再接单统计拒绝后 5 分钟内同类任务获接单的账号，无法据此确定误判。</p></div></section>
    <section class="panel"><div class="head"><h2>今日采购</h2><a class="text" href="#budgets">核对预算</a></div>
    <div class="scroll"><table><thead><tr><th>任务</th><th>币种</th><th>已知估算</th><th>缺估算笔数</th><th>预算入账</th><th>在途笔数</th><th>待核对笔数</th></tr></thead>
    <tbody>${data.costs.map(c=>'<tr>'+[kinds[c.kind],c.currency??'—',c.estimated??'—',c.unknown,c.posted??'—',c.pending,c.review]
      .map(v=>'<td>'+safe(v)+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="7">'+empty('今日暂无采购记录')+'</td></tr>'}</tbody></table></div></section>`
}
function groupEdit(index){
  const [group,rule]=Object.entries(data.groups)[index]
  const follow=group==='default'?check('follow','自动允许全部上架模型（含以后新增）',rule.models===null):''
  const tasks=Object.entries(taskOptions).map(([k,name])=>check(name,kinds[k],rule.tasks.includes(k))).join('')
  const models=data.models.map(m=>check('model'+m.id,safe(m.name)+' · #'+m.revision+(m.enabled?'':'（下架）'),
    authorized(rule,m))).join('')
  modal('调整'+data.names[group]+'组',
    '<p>每日与全站上限 '+num(data.daily)+' 次取较小值。只影响新任务，已接单次数保留。</p>'+
    number('minute','每分钟次数',rule.minute,1,10)+number('daily','每日次数',rule.daily,1,10000)+
    number('chars','云端描述字数',rule.chars,1,240)+'<fieldset><legend>允许的任务</legend>'+tasks+'</fieldset>'+
    '<p>未选择任务或模型时，本组不可生成。指定授权在模型或价格修订后失效。</p>'+follow+
    '<fieldset id="risk-models"><legend>指定模型</legend>'+models+'</fieldset>'+riskNote(),
    '保存分组',async b=>{
      const rule={minute:+b.minute,daily:+b.daily,chars:+b.chars,
        tasks:Object.keys(taskOptions).filter(k=>b[taskOptions[k]]),
        models:b.follow?null:data.models.filter(m=>b['model'+m.id]).map(({id,revision})=>({id,revision}))}
      await api('admin/risk',{group,rule,revision:data.revision,note:b.note})
    })
  const toggle=dialog.querySelector('[name=follow]')
  if(toggle){
    const update=()=>{dialog.querySelector('#risk-models').disabled=toggle.checked}
    toggle.onchange=update
    update()
  }
}
function reviewAccount(id,action){
  const r=data.rows.find(row=>row.id===id)
  const label={assign:'调整分组',pause:'暂停云端生成',release:'复核解除'}[action]
  const text=action==='assign'?'本次变更不重置已用次数，也不解除暂停。':
    action==='pause'?'暂停后仍可登录、查看历史并使用本地规则。已提交任务继续结算。':
    '解除后重新累计违规次数。已用次数、模型授权和采购预算保持不变。'
  modal(label,'<p>'+safe(r.name)+' · #'+id+'。'+text+'</p>'+
    (action==='assign'?'<label>账号分组'+select('group',data.names,r.risk_group,'账号分组')+'</label>':'')+riskNote(),
    label,async b=>{
      await api('admin/risk-account',{...b,owner:id,action,version:r.risk_version,revision:data.revision})
    },action==='pause')
}
function budgets() {
  const label=key=>key==='month'?'全站本月':key==='day'?'全站今日':
    key.startsWith('account:')?'账号 #'+key.slice(8)+' 今日':'渠道 '+key.slice(8)+' 今日'
  const state=s=>s==='warning'?pill('已达 80%','wait'):s==='paused'?pill('暂停','bad'):pill('正常','ok')
  return data.policies.map((p,i)=>`<section class="panel">
    <div class="head"><h2>${safe(p.currency)} · #${p.revision}</h2>${btn('budgetEdit','调整预算',i,'btn')}</div>
    <p>单次上限 ${safe(p.limits.single)} · 每账号每日 ${safe(p.limits.account)}</p>
    ${p.paused.length?'<p class="callout">暂停渠道 '+safe(p.paused.join('、'))+'。请核对调用和预算。</p>':''}
    <div class="scroll"><table><thead><tr><th>范围</th><th>限额</th><th>已入账</th><th>在途</th><th>待核对</th><th>可用</th><th>状态</th></tr></thead>
    <tbody>${p.scopes.map(s=>'<tr>'+[label(s.scope),s.limit,s.confirmed,s.pending,s.review,s.remaining]
      .map(v=>'<td>'+safe(v)+'</td>').join('')+'<td>'+state(s.state)+'</td></tr>').join('')}</tbody></table></div>
    </section>`).join('')+`<div class="callout">付费渠道需同时设置采购价、币种和渠道限额。管理员测试及零积分生成也计入。未收到完整响应或计费用量不明时保留预留金额。
    请在 <a class="text" href="#costs?type=review">调用成本</a> 按供应商账单核销。已入账含按合同与用量计算的金额及人工核销金额。</div>`
}
function budgetEdit(p) {
  const limits=p?.limits
  const money=(key,title,value='',required=true)=>input(key,title,value,'inputmode="decimal" maxlength="25" '+(required?'required':''))
  modal('设置采购预算',input('currency','币种',p?.currency??'CNY','required pattern="[A-Z]{3}" '+(p?'readonly':''))+
    money('single','单次上限',limits?.single)+money('account','每账号每日',limits?.account)+
    money('day','全站每日',limits?.day)+money('month','全站每月',limits?.month)+
    '<p>渠道日限额留空或填 0 即暂停。请按合同币种填写。</p>'+
    data.channels.map(k=>money('limit-'+k,safe(k)+' 每日',limits?.channels[k],false)).join('')+
    input('note','调整原因','','required minlength="2" maxlength="80"'),'保存预算',async b=>{
      const channels=Object.fromEntries(data.channels.map(k=>[k,b['limit-'+k]]).filter(([,v])=>v))
      await api('admin/budgets',{...b,channels,revision:p?.revision??0})
    })
}
function models() {
  return `<section class="panel"><div class="head"><h2>模型目录 <small>　${data.models.length} 个</small></h2><a class="text" href="#channels">检查渠道${icon('right',14)}</a></div>
  <div class="scroll" tabindex="0" role="region" aria-label="数据表格"><table><thead><tr><th>模型 / 上游 ID</th><th>算力渠道</th><th>单次价格</th><th>可用状态</th><th>操作</th></tr></thead>
  <tbody>${data.models.map(m=>{
    const c=data.channels.find(c=>c.id===m.channel) || {name:'渠道已移除',configured:false,ready:false}
    return `<tr><td><b>${cellName(m.name)}</b><small>${cellName(m.upstream)}</small></td>
    <td>${safe(c.name)}</td><td><b>${num(m.price)}</b> 积分
    ${btn('purchase',m.purchase?'采购价 #'+m.purchase.id+' · '+safe(m.purchase.terms.currency):'设置采购价',m.id)}</td>
    <td>${!m.enabled?pill('已下架'):c.ready?pill('已上架','ok'):pill(c.configured?'已停用':'缺少配置','wait')}</td>
    <td>${btn('probe','测试',m.id,'text',!c.ready)}${btn('model','编辑',m.id)}${btn('toggle',m.enabled?'下架':'上架',m.id,m.enabled?'text red':'text')}</td></tr>`
  }).join('')}</tbody></table></div></section>
  <p class="table-note">免费本地规则随引擎提供。未配置的云端模型无法调用，下架后从创作台移除。调价不会追溯到历史任务。</p>`
}
function diagnostics(c) {
  if(!c.last) return ''
  const labels = {connected:'连接',structured:'结构化输出',validated:'规则校验',metered:'用量回传'}
  return '<div class="diagnostics">'+Object.entries(labels).map(([field,label])=>{
    const v=c.last[field]
    return '<span>'+label+' '+(v==null?'—':v?'通过':field==='metered'?'缺失':'未通过')+'</span>'
  }).join('')+'</div>'
}
function channels() {
  return `<div class="channels">${data.channels.map(c=>{
    const rows = data.models.filter(m=>m.channel===c.id)
    return `<section class="panel channel"><div class="head"><h2>${safe(c.name)}</h2>${c.ready?pill(info.demo?'模拟':'已配置','ok'):pill(c.configured?'已停用':'待配置','wait')}</div>
    <div><small>协议 · ${safe(c.protocol)}　${info.demo?'模式':'服务端配置项'}</small><br><code>${safe(c.hint)}</code></div>
    <div><small>最近调用</small><div class="flex">${c.last?status(c.last.status)+' '+date(c.last.created):'暂无调用'}</div></div>
    ${diagnostics(c)}
    <div>${btn('channel-state',c.enabled?'停用渠道':'启用渠道',data.channels.indexOf(c),'btn',!c.configured&&!c.enabled)}</div>
    <div class="foot">${rows.filter(m=>m.enabled).length} / ${rows.length} 已上架<div class="grow"></div><a href="#models" class="text">管理模型 ${icon('right',14)}</a></div>
    </section>`
  }).join('')}</div><div class="callout">${info.demo?'演示仅在本地解析中文规则，两个档位用于体验不同的扣费流程。正式服务支持 OpenAI、DeepSeek 和自定义兼容接口。':'在服务端配置对应的环境变量后重启服务。自定义渠道需提供完整的 HTTPS Chat Completions 地址。配置状态仅表示参数已设置，可到模型目录发起一次测试验证连通性。'}</div>`
}
function pointPrice(price,variable) {
  return (variable?'最多 ':'')+num(price)+' 积分'
}
function compute() {
  const {accounts,pricing,groups,usage={}}=data
  const canGroup=accounts.length && pricing.length
  return `<section class="panel"><div class="head"><div><h2>自定义 API 账号 <small>　${accounts.length} 个</small></h2>
    <p>填写完整的 HTTPS 接口地址。密钥仅保存在服务端，保存后不可查看。</p></div>${btn('compute-account',icon('add',16)+'新增 API 账号','','btn primary')}</div>
    <div class="scroll"><table><thead><tr><th>名称</th><th>协议</th><th>接口地址</th><th>状态</th><th>操作</th></tr></thead><tbody>
    ${accounts.map(a=>{const u=usage[a.id];return `<tr><td><b>${safe(a.name)}</b><small>#${a.id}</small></td><td>${safe(a.protocol)}</td><td class="wrap"><code>${safe(a.url)}</code></td>
      <td>${a.enabled&&a.configured?pill('已启用','ok'):pill(a.enabled?'缺少密钥':'已停用','wait')}${u?`<small>30 天 ${num(u.calls)} 次 · ${num(u.points)} 积分</small>`:''}</td>
      <td>${btn('compute-test','测试',a.id)}${btn('compute-account','编辑',a.id)}</td></tr>`}).join('')||'<tr><td colspan="5">'+empty('还没有自定义 API 账号')+'</td></tr>'}
    </tbody></table></div></section>
  <section class="panel"><div class="head"><div><h2>积分计费规则 <small>　${pricing.length} 条</small></h2><p>多组算力可共用一条规则。整单成功才扣积分，失败会释放所有预留积分。</p></div>${btn('compute-pricing',icon('add',16)+'新增规则','','btn')}</div>
    <div class="scroll"><table><thead><tr><th>规则</th><th>单位</th><th>阶段计量时点</th><th>每阶段积分</th><th>状态</th><th>操作</th></tr></thead><tbody>
    ${pricing.map(p=>`<tr><td><b>${safe(p.name)}</b><small>#${p.id}</small></td><td>${p.unit==='token'?'Token':'调用'}</td><td>${p.billing_event==='success'?'成功':'收到响应'}</td>
      <td>${pointPrice(p.price,p.unit==='token')}${p.unit==='token'?`<small>每百万 Token 输入 ${num(p.input_rate)}，输出 ${num(p.output_rate)}</small>`:''}</td><td>${p.enabled?pill('启用','ok'):pill('停用')}</td><td>${btn('compute-pricing','编辑',p.id)}</td></tr>`).join('')||'<tr><td colspan="6">'+empty('还没有计费规则')+'</td></tr>'}
    </tbody></table></div></section>
  <section class="panel"><div class="head"><div><h2>算力分组 <small>　${groups.length} 个</small></h2><p>${canGroup?'将账号、上游模型和计费规则组成分组，在 Agent 编排中按职位分配。':'请先添加 API 账号和积分计费规则。'}</p></div>${btn('compute-group',icon('add',16)+'新增分组','','btn primary',!canGroup)}</div>
    <div class="scroll"><table><thead><tr><th>分组</th><th>API 账号</th><th>上游模型</th><th>计费</th><th>状态</th><th>操作</th></tr></thead><tbody>
    ${groups.map(g=>`<tr><td class="wrap"><b>${safe(g.name)}</b><small>${safe(g.description)}</small></td><td>${safe(g.account)}${g.members?.length>1?`<small>等 ${g.members.length} 个账号</small>`:''}</td><td class="wrap"><code>${safe(g.upstream)}</code></td>
      <td>${safe(g.pricing?.name)} · ${pointPrice(g.price,g.pricing?.unit==='token')}</td><td>${g.ready?pill('就绪','ok'):pill(g.enabled?'待配置':'已停用','wait')}</td><td>${btn('compute-group','编辑',g.id)}</td></tr>`).join('')||'<tr><td colspan="6">'+empty('还没有算力分组')+'</td></tr>'}
    </tbody></table></div></section>`
}
function updates() {
  const build=data.build
  if (!build) return `<section class="settings panel"><h2>源码运行</h2><p>请使用 Git 更新源码。独立后台包支持在线升级。</p></section>`
  const auth = data.tokenSource === 'environment' ? '已配置 GitHub 授权（环境变量优先）' :
    data.tokenSource === 'private' ? '已配置 GitHub 授权（后台保存）' : '未配置 GitHub 仓库授权'
  return `<div class="release-stack"><section class="settings panel release-card"><h2>当前版本 · r${build.revision}</h2>
    <p>${safe(build.sha.slice(0,12))} · ${auth}</p>
    <p id="update-status" role="status">使用已保存的网络设置检查更新。</p>
    <div class="update-progress" hidden>
      <progress max="100" aria-label="后台升级进度" aria-describedby="update-status"></progress>
      <span></span>
    </div>
    <div class="tools">${btn('checkUpdate','检查更新','','btn primary')}<span id="update-action"></span></div>
    <details class="cli-help"${data.phpCliConfigured===false?' open':''}>
      <summary>${data.phpCliConfigured===false?'未配置 PHP CLI 路径':'如何配置 PHP CLI 路径'}</summary>
      <ol>
        <li>在站点的 PHP-FPM 配置中，找到 <code>[www]</code> 或对应的进程池。</li>
        <li>加入下面一行，路径替换为实际的 PHP 可执行文件位置。这里以宝塔 PHP 8.6 为例。
          <code class="cli-example">env[TB_PHP_CLI] = /www/server/php/86/bin/php</code>
        </li>
        <li>运行以下命令，确认输出包含 <code>(cli)</code>，且版本与站点一致。
          <code class="cli-example">/www/server/php/86/bin/php -v</code>
        </li>
        <li>保存配置，重载 PHP-FPM 后刷新本页。</li>
      </ol>
    </details>
    </section>
    <section class="settings panel download-card">
      <div class="download-heading">
        <h2>网站下载</h2>
        <a class="text" href="/download" target="_blank" rel="noopener">查看下载页 ↗</a>
      </div>
      <p class="download-version">${data.downloadTag?'当前分发 <code>'+safe(data.downloadTag)+'</code>':'尚未分发安装包'}</p>
      ${data.downloadsPending?'<p class="download-notice">本版安装包尚未就绪。同步失败时可点击「同步安装包」重试。</p>':''}
      ${btn('syncDownloads','同步安装包','','btn',!!info.demo)}
    </section></div>
    <form class="settings panel" id="updates"><h2>获取更新包</h2>
    <div class="proxy-endpoint">
    <label>代理协议${select('proxyType',{socks5:'SOCKS5',http:'HTTP'},data.proxyType,'代理协议')}</label>
    ${input('host','代理主机名或 IPv4 地址',data.proxy_host,'maxlength="253" placeholder="留空时直连 GitHub"')}
    ${input('port','端口',data.proxy_port||'','type="number" min="1" max="65535" step="1" placeholder="例如 1080"')}
    </div>
    <div class="proxy-login">
    ${input('proxyUser','代理账号（可选）','','maxlength="255" autocomplete="off" placeholder="无需认证时留空"')}
    ${input('proxyPassword','代理密码（可选）','','type="password" maxlength="255" autocomplete="new-password" placeholder="与代理账号一起填写"')}
    </div>
    ${data.proxyAuthenticated?check('clearProxyAuth','清除已保存的代理账号和密码',false):''}
    <p>${data.proxyAuthenticated?'已保存代理认证。两项留空可保留，更换协议、主机或端口需重新填写。':''}代理仅用于后台升级。清空主机和端口并保存可恢复直连，同时清除代理认证。</p>
    <label>GitHub 仓库授权令牌<input name="githubToken" value="" type="password" maxlength="255" autocomplete="new-password" placeholder="${data.tokenSource?'留空保持当前授权':'粘贴只读授权令牌'}"></label>
    <p class="token-link"><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">前往 GitHub 获取令牌 ↗</a>　仅为目标仓库授予 Contents 只读权限。</p>
    <p>令牌只保存在站点 private 目录，页面不会回显。填写新令牌可更换授权。${data.tokenSource==='environment'?'当前使用环境变量 TB_GITHUB_TOKEN，后台令牌仍可保存。':''}</p>
    ${check('clearToken','清除后台保存的 GitHub 授权令牌',false)}
    ${check('automatic','允许计划任务自动安装正式版',data.automatic)}
    <p class="callout">启用前请备份数据库，并在服务器设置定时执行 php update.php。升级期间请勿关闭页面。</p>
    ${warn}<button class="btn primary">保存升级设置</button></form>`
}
let updateTask=null
let attemptedBuild=null
// A legacy updater may switch the application before it knows how to publish installers.
async function resumeDownloads(sha) {
  attemptedBuild=sha
  updateTask={percent:null,stage:'正在补齐当前版本的安装包…'}
  paintUpdate()
  try {
    await api('admin/sync-downloads',{sha})
    if (page==='updates') await load()
    if ($('#update-status')) $('#update-status').textContent='当前版本的安装包已同步。'
  } catch(e) {
    const message='安装包同步未完成。'+e.message+' 请点击「同步安装包」重试。'
    if ($('#update-status')) $('#update-status').textContent=message
    else toast(message)
  } finally {
    updateTask=null
    paintUpdate()
  }
}
function paintUpdate() {
  const box=$('.update-progress')
  if (!box) return
  box.hidden=!updateTask
  for (const control of document.querySelectorAll('[data-do="checkUpdate"], [data-do="syncDownloads"], #updates button, main [data-do="refresh"]')) {
    control.disabled=!!updateTask
  }
  if (!updateTask) return
  const {percent,stage}=updateTask
  const status=$('#update-status')
  if (status.textContent!==stage) status.textContent=stage
  const bar=box.querySelector('progress')
  if (percent==null) bar.removeAttribute('value')
  else bar.value=percent
  box.querySelector('span').textContent=percent==null?'':percent+'%'
}
async function requestUpdate(sha) {
  if (updateTask) return
  $('#update-action').replaceChildren()
  function report(percent,stage) {
    updateTask={percent,stage}
    paintUpdate()
  }
  report(null,sha?'正在准备安装，请勿关闭页面…':'正在检查正式版…')
  try {
    const result=await api('admin/update-'+(sha?'install':'check'),sha?{sha}:{},sha?report:null)
    if (result.status==='installed' || (result.status==='current' && result.downloadsSynced!==undefined)) {
      attemptedBuild=sha
      if (result.downloadsSynced===false) {
        await load()
        const message='后台已是当前版本，安装包同步未完成。请点击「同步安装包」重试。'
        if ($('#update-status')) $('#update-status').textContent=message
        else toast(message)
        return
      }
      report(100,'更新已完成，正在刷新…')
      await new Promise(resolve=>setTimeout(resolve,650))
      if ($('#update-status')) location.reload()
      else toast('后台已更新，请刷新页面。')
      return
    }
    const status=$('#update-status'), action=$('#update-action')
    if (!status) return
    if (result.status!=='available' || result.available!==true) {
      status.textContent=result.message || '没有可用的新版本。'
      return
    }
    status.textContent='可升级至 r'+result.revision+' · '+result.tag
    const install=document.createElement('button')
    install.className='btn'
    install.textContent='安装更新'
    install.onclick=()=>{if(confirm('请确认已备份数据库。现在升级后台并在本站公开分发该版本的 Windows EXE 和测试版 APK？'))requestUpdate(result.sha)}
    action.append(install)
  } catch (err) {
    const status=$('#update-status')
    if (status) status.textContent=err.message
    else toast(err.message)
  } finally {
    updateTask=null
    paintUpdate()
  }
}

const roleKinds = {specialist:'专业职位', reviewer:'审核职位'}
const agentText = (name,label,value,max,rows) => `<label>${label}<textarea class="agentText" name="${name}"
  required minlength="20" maxlength="${max}" rows="${rows}">${safe(value)}</textarea></label>`
const agentStatus = enabled => enabled ? pill('已启用','ok') : pill('已停用')
function teamPrice(groups) {
  if(!groups.every(Boolean))return '请为每个职位和负责人选择算力分组。'
  return pointPrice(groups.reduce((sum,g)=>sum+g.price,0),groups.some(g=>g.pricing?.unit==='token'))+'/单'
}
function teamPanel() {
  if(!data.teams)return ''
  const canCreate=data.teamModels.length || (info.compute && data.computeModels?.length && data.computeGroups?.length)
  function summary(t) {
    const stages=[...t.roles,data.settings.main_role]
    const names=stages.map(id=>safe(data.roles.find(r=>r.id===id)?.name||id))
    if(t.bindings?.length){
      const groups=stages.map(role=>data.computeGroups.find(g=>g.id===t.bindings.find(b=>b.role===role)?.group))
      return `<p>${names.map((name,i)=>name+'（'+safe(groups[i]?.name||'未配置')+'）').join(' → ')}</p>
        <small>${teamPrice(groups)} · ${safe(t.description)}</small>`
    }
    const model=data.teamModels.find(m=>m.id===t.model)
    return `<p>${names.join(' → ')}</p>
      <small>${model?safe(model.name)+' · '+pointPrice(model.price)+'/单':'请检查模型和渠道'} · ${safe(t.description)}</small>`
  }
  return `<section class="panel agentPanel">
    <div class="head"><div><h2>创作团队</h2><p>协作职位依次给出方案，负责人最后复核。每个角色调用一次，整单成功后统一扣点。</p></div>
    ${canCreate?btn('agent-team-new',icon('add',16)+'新增团队','','btn'):'<a class="text" href="#models">配置执行模型</a>'}</div>
    ${data.teams.map(t=>`<article class="agentRow"><div>
      <div class="flex"><h3>${safe(t.name)}</h3>${!t.enabled?pill('已停用'):t.ready?pill('已启用','ok'):pill('配置不完整')}</div>
      ${summary(t)}</div>${btn('agent-team-edit','编辑团队',t.id)}</article>`).join('')||
      '<p>还没有创作团队。启用团队后，有权限的创作者才能在下拉菜单中选择。</p>'}</section>`
}
function editTeam(team) {
  const t=team||{roles:[],enabled:true}
  const roles={'':'不添加'}
  for(const r of data.roles)if(!r.system && (r.enabled||t.roles.includes(r.id)))
    roles[r.id]=r.name+(r.enabled?'':'（停用）')
  const lead=data.settings.main_role
  const groups=info.compute?data.computeGroups||[]:[]
  const assigned=new Map((t.bindings||[]).map(b=>[b.role,b.group]))
  const modes={shared:'团队共用模型',groups:'按职位分配算力分组'}
  const grouped=assigned.size || (!team && !data.teamModels.length)
  const groupOptions={'':'请选择分组'}
  for(const g of groups)groupOptions[g.id]=g.name+' · '+pointPrice(g.price,g.pricing?.unit==='token')+(g.ready?'':'（未就绪）')
  modal(team?'编辑创作团队':'新增创作团队',
    input('name','团队名称',t.name,'required maxlength="32"')+
    input('description','团队简介',t.description,'maxlength="120"')+
    (groups.length?'<label>执行方式'+select('execution',modes,grouped?'groups':'shared','执行方式')+'</label>':'')+
    '<div id="teamModel"></div>'+
    '<p>选择 1 至 3 个不同的协作职位，最后由负责人复核。</p>'+
    [0,1,2].map(i=>`<label>协作职位 ${i+1}${i?'（选填）':''}${select('role'+i,roles,t.roles[i]||'','协作职位 '+(i+1))}</label>`).join('')+
    '<div id="teamGroups"></div>'+
    check('enabled','启用团队',t.enabled),'保存团队',async b=>{
      const roles=[b.role0,b.role1,b.role2].filter(Boolean)
      if(!roles.length || new Set(roles).size!==roles.length)throw Error('请选择 1 至 3 个不同的协作职位。')
      const bindings=b.execution==='groups'?[...roles,lead].map((role,i)=>({role,group:+b['group'+i]})):[]
      if(bindings.some(b=>!b.group))throw Error('请为每个职位和负责人选择算力分组。')
      if(!b.model)throw Error('请先配置可用模型。')
      await api('admin/agents/team',{id:t.id,revision:t.revision,name:b.name,description:b.description,
        model:Number(b.model),roles,...(info.compute?{bindings}:{}),enabled:!!b.enabled})
    })
  const fields=dialog.querySelector('form').elements
  const byGroup=()=>fields.execution?.value==='groups'
  function renderModel() {
    const list=byGroup() && data.computeModels || data.teamModels
    const choices=Object.fromEntries(list.map(m=>[m.id,byGroup()?m.name:m.name+' · '+pointPrice(m.price)+'/单']))
    if(t.model && !choices[t.model])choices[t.model]='原模型不可用，请更换或停用团队'
    const label=byGroup()?'风控授权模型':'团队共用的执行模型'
    $('#teamModel').innerHTML='<label>'+label+select('model',choices,fields.model?.value||t.model,label)+
      (byGroup()?'<small>用于检查创作者权限。各阶段使用所选分组的账号、模型和计费规则。</small>':'')+'</label>'
  }
  function renderGroups() {
    const box=$('#teamGroups')
    if(!byGroup())return box.replaceChildren()
    const stages=[fields.role0.value,fields.role1.value,fields.role2.value,lead].filter(Boolean)
    box.innerHTML=stages.map((role,i)=>{
      const label=safe(data.roles.find(r=>r.id===role)?.name||role)+' · 算力分组'
      return '<label>'+label+select('group'+i,groupOptions,assigned.get(role)||'',label)+'</label>'
    }).join('')+'<p class="callout" role="status"></p>'
    const quote=()=>box.querySelector('p').textContent=teamPrice(stages.map(role=>groups.find(g=>g.id===assigned.get(role))))
    stages.forEach((role,i)=>{
      fields['group'+i].onchange=e=>{
        assigned.set(role,+e.target.value)
        quote()
      }
    })
    quote()
  }
  if(fields.execution)fields.execution.onchange=()=>{renderModel();renderGroups()}
  for(const i of [0,1,2])fields['role'+i].onchange=renderGroups
  renderModel()
  renderGroups()
}
function agents() {
  const {settings:s,roles,skills,leadSkills}=data
  const team=roles.filter(r=>!r.system)
  const count=list=>`${list.filter(r=>r.enabled).length} / ${list.length} 已启用`
  const toggle=(kind,r)=>btn('agent-'+kind+'-toggle',r.enabled?'停用':'启用',safe(r.id))
  const leadSkillRow=k=>`<article class="agentRow">
    <div><div class="flex"><h3>${safe(k.name)}</h3>${agentStatus(k.enabled)}</div>
      <p>${safe(k.instructions)}</p></div>
    ${btn('agent-lead-skill','编辑与启停',safe(k.id))}</article>`
  const roleRow=r=>`<article class="agentRow">
    <div><div class="flex"><h3>${safe(r.name)}</h3>${agentStatus(r.enabled)}</div>
      <p>${safe(r.description)}</p><small>${roleKinds[r.kind]} · ${safe(r.id)}</small></div>
    <div class="tools">${r.enabled?btn('agent-preview','预览',safe(r.id)):''}
      ${btn('agent-role-edit','编辑',safe(r.id))}${toggle('role',r)}</div></article>`
  const skillRow=k=>{
    const role=roles.find(r=>r.id===k.role_id)
    return `<article class="agentRow">
      <div><div class="flex"><h3>${safe(k.name)}</h3>${agentStatus(k.enabled)}</div>
        <p>${safe(role.name)}${role.enabled?'':'（职位已停用）'} · ${safe(k.description)}</p>
        <small>${k.kind==='skill'?'技能':'参考资料'} · ${safe(k.license)} ·
          <a href="${safe(k.source_url)}" target="_blank" rel="noopener noreferrer">${safe(k.repo)} @ ${safe(k.pinned_commit.slice(0,12))} ↗</a>
        </small></div><div class="tools">${toggle('skill',k)}</div></article>`
  }
  return `${teamPanel()}<section class="panel agentPanel">
    <div class="head"><div><h2>主要负责人</h2><p>唯一对外角色，始终启用。保存配置不会发起模型调用。</p></div>
      ${btn('agent-preview','预览已保存配置',safe(s.main_role),'btn')}</div>
    <form id="agentSettings" data-revision="${s.revision}">
      <div class="agentFields"><div>
        ${agentText('soul','负责人灵魂 · 身份与原则',s.soul,12000,7)}
        ${agentText('questionPolicy','主动提问策略',s.question_policy,8000,5)}
      </div>${agentText('defaultPrompt','默认提示词',s.default_prompt,18000,15)}</div>
      <div class="agentFields">${number('maxParallel','最多同时执行的任务数',s.max_parallel,1,8)}
        ${number('maxAttempts','每项任务最多尝试次数（含首次）',s.max_attempts,1,3)}</div>
      ${warn}<div class="head"><small>每段至少 20 个字符。请勿填写密钥或个人信息。</small>
        <div class="tools">${btn('agent-discard','放弃修改')}<button type="submit" class="btn primary">保存负责人配置</button></div></div>
    </form></section>
    <section class="panel agentPanel"><div class="head"><div><h2>负责人技能</h2>
      <p>${count(leadSkills)} · 这些内置指引只供负责人使用。每项单独保存，停用后保留原文。</p></div></div>
      ${leadSkills.map(leadSkillRow).join('')}</section>
    <section class="panel agentPanel"><div class="head"><div><h2>协作职位</h2><p>${count(team)} · 停用后从负责人的可选职位中移除。</p></div>
      ${btn('agent-role-new',icon('add',16)+'新增职位','','btn')}</div>${team.map(roleRow).join('')}</section>
    <section class="panel agentPanel"><div class="head"><div><h2>技能来源</h2>
      <p>${count(skills)} · 启用后仅向对应职位提供指定版本的参考信息，不下载或执行外部代码。</p></div></div>
      ${skills.map(skillRow).join('')}</section>`
}
function editAgentRole(role) {
  const r=role||{}
  modal(role?'编辑职位':'新增职位',
    input('id','职位编号',r.id,role?'readonly':'required minlength="2" maxlength="48" pattern="[a-z][a-z0-9\\-]{1,47}" placeholder="如 level-design"')+
    input('name','职位名称',r.name,'required maxlength="60"')+
    `<label>职责类型${select('kind',roleKinds,r.kind||'specialist','职责类型')}</label>`+
    input('description','职责简介',r.description,'required maxlength="240"')+
    agentText('soul','职位灵魂 · 至少 20 个字符',r.soul,8000,3)+
    agentText('defaultPrompt','默认提示词 · 至少 20 个字符',r.default_prompt,12000,5)+
    check('enabled','启用职位',r.enabled??true),'保存职位',async b=>{
      await api('admin/agents/role',{...b,revision:r.revision,enabled:!!b.enabled})
    })
}
function toggleAgent(kind,r) {
  const word=r.enabled?'停用':'启用'
  const note=kind==='role'?'此操作会更新负责人可选的协作职位。':
    `仅影响对应职位的参考信息。请核对许可和来源。<br>${safe(r.repo)} · ${safe(r.license)}<br>${safe(r.pinned_commit)}`
  modal(word+(kind==='role'?'职位':'技能来源'),`<p>确认${word}「${safe(r.name)}」？</p><p>${note}</p>`,
    '确认'+word,async()=>{
      await api('admin/agents/'+kind+'-status',{id:r.id,revision:r.revision,enabled:!r.enabled})
    },!!r.enabled)
}
async function previewAgent(id) {
  const current=ticket
  const c=await api('admin/agents/context?id='+encodeURIComponent(id))
  if (current!==ticket || dialog.open) return
  const fields=[['职责',c.description],['灵魂',c.soul],['默认提示词',c.defaultPrompt]]
  if (c.roles) fields.push(['主动提问',c.questionPolicy],['任务上限',`并行 ${c.maxParallel} 项，每项最多 ${c.maxAttempts} 次`],
    ['可选职位',c.roles.map(r=>r.name).join('、')||'暂无启用职位'],
    ['负责人技能',c.skills.map(k=>k.name+'\n'+k.instructions).join('\n\n')||'暂无启用技能'])
  else fields.push(['技能来源',c.skills.map(k=>`${k.name} · ${k.license}\n${k.source_url}`).join('\n\n')||'暂无启用来源'])
  modal(c.name+' · 上下文预览',`<div class="agentPreview">${details(fields)}</div>`)
}

const mailStages = {dns:'DNS 解析',connect:'服务器连接',tls:'TLS 握手',login:'登录认证',submit:'邮件提交'}
function showMailStages(form,steps) {
  const list=form.querySelector('.mail-stages')
  list.hidden=!steps
  for (const item of list.children) {
    const status=steps?.[item.dataset.stage]
    item.dataset.result=status || ''
    item.lastElementChild.textContent=({passed:'通过',failed:'失败',skipped:'未执行'})[status] || ''
  }
}
function mail() {
  const ready=data.configured
  return `<form id="mail" class="panel settings" autocomplete="off">
    <h2>发件服务器 ${pill(ready?'已保存':'待配置',ready?'ok':'wait')}</h2>
    <div class="mail-row">
      ${input('from','发件邮箱',data.from,'type="email" maxlength="254" required placeholder="hello@example.com"')}
      ${input('sender','发件人名称',data.sender,'required maxlength="40"')}
    </div>
    ${input('host','SMTP 服务器',data.host,'required maxlength="253" placeholder="smtp.example.com" autocapitalize="none" spellcheck="false"')}
    <div class="mail-row">
      <label>加密方式${select('security',{tls:'TLS（通常为 465）',starttls:'STARTTLS（通常为 587）'},data.security,'加密方式')}</label>
      ${number('port','端口',data.port,1,65535)}
    </div>
    ${input('username','SMTP 账号（留空使用发件邮箱）',data.username,'maxlength="254" autocomplete="off" autocapitalize="none"')}
    ${input('password','SMTP 授权码或密码','',`type="password" maxlength="512" autocomplete="new-password" ${ready?'placeholder="留空保留已保存的授权码"':'required placeholder="在邮箱服务商处开通 SMTP 后获取"'}`)}
    <p class="muted">更换服务器、端口、加密方式或账号时，请重新输入授权码。保存后，未使用的验证码将失效。</p>
    ${warn}<div class="mail-actions"><button class="btn primary">保存邮箱设置</button>
    ${ready?btn('clear-mail','清除配置','','text red'):''}</div>
  </form>
  <div class="mail-side">
    <form id="mail-test" class="panel settings">
      <h2>邮件发送诊断</h2>
      <p>使用已保存的设置发送一封测试邮件，检查从域名解析到服务器接收的五个阶段。</p>
      ${input('email','收件邮箱','','type="email" required maxlength="254" placeholder="you@example.com"')}
      <button class="btn" ${ready?'':'disabled'}>${icon('mail',16)}发送测试邮件</button>
      <ol class="mail-stages" aria-label="邮件发送诊断结果" hidden>
        ${Object.entries(mailStages).map(([key,label])=>`<li data-stage="${key}"><span>${label}</span><strong></strong></li>`).join('')}
      </ol>
      ${warn}
      <p role="status"></p>
    </form>
    <section class="panel settings"><h2>创作者注册</h2>
      <p>${!data.registration?'注册开关已关闭。':ready?'已开放邮箱注册，建议先确认测试邮件能够送达。':'请先配置发件邮箱。已有账号仍可登录。'}</p>
      <a href="#settings" class="text">前往运营设置${icon('right',14)}</a>
    </section>
  </div>`
}
function settings() {
  return `<form class="settings panel" id="settings">
    <section class="setting-group"><h2>创作服务</h2>
  ${check('online','允许使用服务端模型',data.online)}
  ${number('daily','每个账号每日最多调用次数（含失败，不含渠道测试）',data.daily,1,10000)}
  </section>
    <section class="setting-group"><h2>注册与积分</h2>${check('registration','开放创作者注册',data.registration)}
  ${number('gift','新注册账号赠送积分',data.gift,0,10000)}
  ${info.emailRegistration?'<p>开放注册需要先完成 <a class="text" href="#mail">邮箱设置</a>。</p>':''}
  </section>
    <p class="callout">按北京时间每日零点重置次数。暂停后，已提交的生成任务继续结算。注册赠送只对新账号生效，开放注册前请评估赠送成本。</p>
  ${warn}<button class="btn primary">保存设置</button></form>`
}
function csv() {
  const quote = x => {
    const s = String(x)
    return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'
  }
  const text = [columns[page],...data.rows.map(r=>cells(page,r))].map(row=>row.map(quote).join(',')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/csv;charset=utf-8'}))
  a.download = titles[page]+'-'+data.page+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

function modal(title, content, label, submit, danger=false) {
  dialog.innerHTML = `<div class="head"><h2 id="dialog-title">${safe(title)}</h2><button aria-label="关闭" data-do="close">${icon('close',20)}</button></div>
    <form>${content}${warn}<div class="foot">${btn('close',label?'取消':'关闭','','btn')}
    ${label?`<button class="btn ${danger?'danger':'primary'}">${label}</button>`:''}</div></form>`
  dialog.showModal()
  const form = dialog.querySelector('form')
  form.onsubmit = e => {
    e.preventDefault()
    if (!submit) return
    handle(form, async body=>{
      const result = await submit(body)
      if (!form.isConnected) return
      dialog.close()
      toast(result || '已保存')
      await load()
    })
  }
}
async function handle(form, fn) {
  if (form.inert) return
  const body = Object.fromEntries(new FormData(form))
  const error = form.querySelector('.warn')
  if (error) error.textContent=''
  form.inert = true
  try { await fn(body) }
  catch (e) {
    if (error) error.textContent=e.message
    else toast(e.message)
  } finally {form.inert=false}
}
function importModels() {
  const channels = Object.fromEntries(data.channels.map(c=>[c.id,c.name+' · '+c.id]))
  const chosen = new Set()
  let ids = []
  modal('批量导入模型',
    '<label>算力渠道'+select('channel',channels,'','算力渠道')+'</label>'+
    btn('read-directory','读取渠道目录','','btn')+
    input('filter','筛选候选模型','','type="search"')+
    '<small id="catalog-note" role="status"></small><div id="candidates"></div>'+
    input('manual','也可手填模型 ID，多个用逗号分隔','','maxlength="5100"'),
    '预览导入',async b=>{
      const items = [...chosen,...b.manual.split(/[,，\s]+/).filter(Boolean)].map(upstream=>({upstream}))
      const channel = b.channel
      const {rows} = await api('admin/preview-import',{channel,items})
      if (!form.isConnected) return
      const fresh = rows.filter(r=>!r.skip)
      modal('确认导入 · '+channels[channel],
        '<p>新增 '+fresh.length+' 个，跳过 '+(rows.length-fresh.length)+' 个。新增模型默认下架，成功单价暂设为 1 积分，可在上架前编辑。</p>'+
        rows.map((r,i)=>r.skip?'<p>已存在或重复，跳过 '+safe(r.upstream)+'</p>':
          input('name'+i,'展示名 · '+safe(r.upstream),r.name,'required maxlength="32"')).join(''),
        fresh.length?'确认导入':'',async names=>{
          const items = rows.flatMap((r,i)=>r.skip?[]:[{upstream:r.upstream,name:names['name'+i]}])
          const result = await api('admin/import',{channel,items})
          return '已新增 '+result.rows.filter(r=>!r.skip).length+' 个下架模型'
        })
    })
  const form = dialog.querySelector('form')
  const {filter,channel,manual} = form.elements
  const list = $('#candidates'), note = $('#catalog-note')
  function render() {
    const visible = ids.filter(id=>id.toLowerCase().includes(filter.value.toLowerCase().trim()))
    note.textContent = '匹配 '+visible.length+' 个，已选 '+chosen.size+' 个。每批最多 50 个。'
    list.innerHTML = visible.map(id=>check('candidate',safe(id),chosen.has(id))).join('')
    list.onchange = e=>{
      const id = visible[Array.from(list.children).indexOf(e.target.parentElement)]
      if (e.target.checked) chosen.add(id)
      else chosen.delete(id)
      note.textContent = '匹配 '+visible.length+' 个，已选 '+chosen.size+' 个。每批最多 50 个。'
    }
  }
  channel.onchange = ()=>{
    ids=[]; chosen.clear(); manual.value=''; filter.value=''; render()
    form.querySelector('.warn').textContent=''
  }
  filter.oninput = render
  form.querySelector('[data-do="read-directory"]').onclick = e=>{
    e.stopPropagation()
    handle(form,async b=>{
      ids = (await api('admin/directory',{channel:b.channel})).ids
      render()
    })
  }
}
function purchaseEdit(m) {
  const t = m.purchase?.terms || {}
  const rate = (key,label,optional=false)=>input(key,label,t[key]??'',
    'inputmode="decimal" maxlength="16" '+(optional?'':'required'))
  modal('采购价 · '+m.name,
    '<p>'+safe(m.channel)+' / '+safe(m.upstream)+' · '+(m.purchase?'现行 #'+m.purchase.id:'尚未定价')+
    '。创作者仍按成功一次 '+num(m.price)+' 积分结算。</p>'+
    input('billing','合同计价模型 ID',t.billing || m.upstream,'required maxlength="100"')+
    input('currency','币种',t.currency || 'CNY','required maxlength="3" pattern="[A-Z]{3}"')+
    '<label>计价单位'+select('unit',{million:'每百万 Token',call:'按次'},t.unit,'计价单位')+'</label>'+
    '<fieldset id="per-token">'+rate('input','普通输入')+rate('output','输出')+
    input('inputLimit','供应商保证的整次输入 Token 上限（含系统指令，留空暂停）',t.inputLimit??'','type="number" min="1" max="9999999"')+
    rate('read','缓存读取（选填）',true)+rate('write','缓存写入（选填）',true)+
    '<small>缓存已含在总输入内。留空按普通输入价计算，填 0 表示免费。</small></fieldset>'+
    '<fieldset id="per-call">'+rate('perCall','每次单价')+
    '<label>计费条件'+select('event',{response:'收到完整响应，含规则失败',success:'仅规则生成成功'},t.event,'计费条件')+'</label></fieldset>'+
    input('note','调价原因','','required minlength="2" maxlength="80"'),
    '预览调价',async b=>{
      const body = {...b,inputLimit:b.inputLimit?Number(b.inputLimit):null,model:m.id,revision:m.revision,previous:m.purchase?.id??null}
      const {before,after} = await api('admin/preview-price',body)
      if (!form.isConnected) return
      const money = (q,key)=>q?q[key]+' '+q.currency:'未定价'
      const compare = key=>money(before,key)+' → '+money(after,key)
      modal('确认采购价 · '+m.name,
        '<p>示例输入 4,000，含缓存读取 3,000、写入 0，输出 600。假设每次均收到完整响应。</p>'+
        details([['合同模型',body.billing],['成功一次',compare('success')],['规则失败一次',compare('failed')],
          ['成功一千次',compare('thousand')],['调价原因',body.note]])+
        '<p>仅影响后续调用，已提交的任务保留原采购价。</p>',
        '确认调价',async()=>{await api('admin/purchase',body)})
    })
  const form = dialog.querySelector('form')
  const unit = form.elements.unit
  unit.onchange = ()=>{
    for (const [id,value] of [['#per-token','million'],['#per-call','call']]) {
      const group = $(id)
      group.hidden = group.disabled = unit.value !== value
    }
  }
  unit.onchange()
}
function modelEdit(m) {
  const items = Object.fromEntries(data.channels.map(c=>[c.id,c.name+(c.ready?'':c.configured?' · 已停用':' · 待配置')]))
  modal(m?'编辑模型':'新增模型',
    input('name','用户看到的名称',m?.name,'required maxlength="32"')+
    `<label>算力渠道${select('channel',items,m?.channel,'算力渠道')}</label>`+
    input('upstream','上游模型 ID',m?.upstream,'required maxlength="100"')+
    input('description','用途说明',m?.description,'maxlength="100"')+
    number('price','成功一次消耗的积分（0 为免费）',m?.price ?? 1,0,100000)+
    (m?'<p id="price-change" aria-live="polite"></p>':'')+
    check('enabled','在创作台上架',m?.enabled),
    '保存模型', async b => {
      await api('admin/models',{id:m?.id,revision:m?.revision,...b,price:+b.price,enabled:!!b.enabled})
    })
  if (m) {
    const price = dialog.querySelector('[name=price]')
    price.oninput = ()=>$('#price-change').textContent = '成功一次 '+m.price+' → '+price.value+' 积分，失败不扣分。'
  }
}
const policyLabel=r=>r.policy_revision?'#'+r.policy_revision+' · '+({default:'默认',free:'免费',standard:'普通付费',premium:'高级'}[r.policy_group]||'—'):'—'
function detail(r) {
  modal('生成详情 #'+r.id,details([
    ['账号',r.username],['任务类型',kinds[r.kind]],['提交时间',when(r.created)],['模型',r.name],
    ['渠道',r.channel],['上游模型',r.upstream],[r.status==='success'?'任务积分':'预留报价',num(r.price)+' 积分'],
    ...(info.usagePolicy?[['风控策略',policyLabel(r)]]:[]),['实际扣除',r.status==='success'?num(r.price)+' 积分':'0 积分'],
    ['结果',r.status==='success'?'成功':r.status==='pending'?'生成中':reasons[r.reason]||'失败'],
    ['耗时',duration(r.duration)],['输入 Token',num(r.input)],['输出 Token',num(r.output)]
  ])+'<a class="text" href="#costs?job='+r.id+'">查看调用与成本</a>')
}
function callDetail(r) {
  const t = r.terms
  const terms = !t?'未定价':t.unit==='call'?t.perCall+' / 次 · '+(t.event==='success'?'仅成功':'完整响应'):
    '每百万 · 输入 '+t.input+' · 输出 '+t.output+' · 读 '+(t.read??t.input)+' · 写 '+(t.write??t.input)
  modal('任务 #'+r.job+' · 调用 '+(r.attempt??'未知'),details([
    ['账号',r.username],['渠道 / 模型',r.channel+' / '+r.name],['请求模型',r.upstream],
    ['响应模型',r.response_model??'未知'],['上游响应编号',r.response_id??'未知'],
    ...(r.agent_role?[['执行职位',r.agent_role]]:[]),
    ...(r.compute_group?[
      ['算力分组','#'+r.compute_group],['积分规则','#'+r.compute_pricing_id+' · 第 '+r.compute_pricing_revision+' 版'],
      ['阶段计价',r.compute_unit==='token'?'每百万 Token 输入 '+num(r.compute_input_rate)+'，输出 '+num(r.compute_output_rate)+'，上限 '+num(r.compute_price)+' 积分':num(r.compute_price)+' 积分 / 次'],
      ['计量时点',r.compute_event==='response'?'收到完整响应':'阶段成功'],
      ['阶段计量',r.compute_points==null?'待核对':num(r.compute_points)+' 积分']
    ]:[]),
    ['结果',r.status==='failed'&&reasons[r.reason??r.job_reason]||cells('costs',r)[4]],['耗时',duration(r.duration)],
    ['输入 / 输出',num(r.input)+' / '+num(r.output)],['缓存读 / 写',num(r.cache_read)+' / '+num(r.cache_write)],
    ['合同计价模型',r.billing??'未知'],['采购价版本',r.purchase?'#'+r.purchase:'未知'],['单价',terms],
    ...(info.usagePolicy?[
      ['风控策略',policyLabel(r)],['预算版本',r.budget_revision?'#'+r.budget_revision:'—'],['预留上限',r.reserved??'—'],
      ['预算入账',r.posted??(r.status==='pending'?'在途':'待核对')],['人工核销',r.reviewed==null?'否':'已核销']
    ]:[]),
    ['估算成本',r.amount==null?'待核对':r.amount+' '+r.currency],
    ['积分报价版本',r.quote_revision??'未知'],['任务扣分',num(Math.abs(r.delta||0))],['流水号',r.ledger?'#'+r.ledger:'无']
  ])+(r.ledger?'<a class="text" href="#ledger?job='+r.job+'">核对积分流水</a>':''))
}
function review(id){
  const r=data.rows.find(row=>row.id===id),s=r.snapshot
  const pending=r.status==='pending', live=r.status==='approved'
  const content=details([
    ['作品',s.title+' · v'+s.v],['提交账号',r.username],['公开署名',s.author],['玩法简介',s.intro],
    ['发布范围',r.listed?'公开上架':'仅链接分享'],['二创许可',s.allow?'允许二创':'仅游玩'],
    ['来源',s.line.map(x=>x.title+' v'+x.v+' · '+x.author).join(' → ')||'原创'],
    ['审核状态',reviewStates[r.status]],
    ...(r.decided?[['处理人',r.actor],['处理时间',when(r.decided)]]:[]),
    ...(r.reason?[['原因',r.reason]]:[])
  ])+`<a class="text trial" target="_blank" rel="noopener" href="/admin/preview/${id}">试玩送审版本 ${icon('link',15)}</a>
    <details class="snapshot"><summary>查看规则和界面配置</summary><pre>${safe(JSON.stringify({cfg:s.cfg,ui:s.ui},null,2))}</pre></details>`
  if(!pending&&!live)return modal('审核详情 #'+id,content)
  const choice=pending?`<label>审核决定${select('action',{'':'请选择审核决定',approve:r.listed?'通过并公开上架':'通过并开放链接',reject:'退回修改'},'','审核决定')}</label>`:
    '<p class="callout">下架会关闭该版本的在线链接，同时结束所有待处理举报。</p>'
  modal('作品审核 #'+id,content+choice+
    `<label id="reviewReason">${pending?'退回':'下架'}原因（作者可见）<textarea name="reason" rows="3" minlength="2" maxlength="240" required placeholder="指出具体问题，方便作者修改"></textarea></label>`,
    pending?'提交决定':'确认下架',async body=>{
      const action=pending?body.action:'remove'
      await api('admin/reviews',{id,action,reason:body.reason})
      return {approve:'审核通过',reject:'已退回修改',remove:'作品已下架'}[action]
    },live)
  if(pending){
    const choice=dialog.querySelector('[name=action]')
    choice.required=true
    choice.onchange=()=>{
      const hide=choice.value!=='reject'
      $('#reviewReason').hidden=hide
      $('#reviewReason textarea').disabled=hide
    }
    choice.onchange()
  }
}
async function reports(id,n=1){
  const t=ticket
  const result=await api('admin/reports?id='+id+'&page='+n)
  if(t!==ticket||page!=='reviews')return
  modal('待处理举报 · 作品 #'+id,
    result.rows.map(row=>`<section class="complaint"><small>#${row.id} · ${when(row.created)}</small><p>${safe(row.reason)}</p>
      ${btn('dismiss','驳回此举报',row.id)}</section>`).join('')+
    (result.more?btn('moreReports','下一页',n+1):'')+btn('review','查看作品与下架',id,'btn'))
  dialog.dataset.review=id
}
// A library row is always a complete asset. File bytes are loaded only on demand.
const assetLibrary = (() => {
  const size = n => n<1024 ? n+' B' : n<1048576 ? Math.ceil(n/1024)+' KB' : (n/1048576).toFixed(1)+' MB'
  const total = r => size(r.files.reduce((n,f)=>n+f.size,0))
  const isSet = r => r.category==='ui'
  const find = id => data.rows.find(r=>r.id===id)
  const version = r => '#'+r.id+' · v'+r.revision
  const tags = r => '<div class="assetTags">'+r.tags.map(t=>pill(safe(t),'info')).join('')+'</div>'
  const fileKind = r => isSet(r) ? r.files.length+' 个组件' : safe(r.files[0].name.split('.').pop().toUpperCase())
  const image = f => {
    const ext = f.name.split('.').pop().toLowerCase()
    const mime = {png:'png',jpg:'jpeg',jpeg:'jpeg',gif:'gif',webp:'webp'}[ext]
    return f.data && typeof mime==='string' && /^[A-Za-z0-9+/]+=*$/.test(f.data) ?
      `<img src="data:image/${mime};base64,${f.data}" alt="${safe(f.name)}">` : icon(page,26)
  }
  function render() {
    const category=assetCategory(), type=assetTypes[category], unit=category==='ui'?'套':'项'
    const pages=Math.max(1,Math.ceil(data.total/data.size))
    const filtered=query.q || query.filter
    const card = r => `<article class="assetCard">
      <div class="assetTop"><span class="assetSymbol">${icon(page,23)}</span>
        <div><h2>${safe(r.name)}</h2><small>${version(r)} · ${fileKind(r)} · ${total(r)}</small></div>
        ${agentStatus(r.enabled)}</div>
      <p>${safe(r.description)}</p>${tags(r)}
      <div class="assetBottom"><small title="最近更新">${date(r.updated)}</small><div class="tools">
        ${btn('assetDetail','查看',r.id)}${btn('assetEdit','编辑',r.id)}${btn('assetToggle',r.enabled?'停用':'启用',r.id,r.enabled?'text red':'text')}
      </div></div></article>`
    return `<section class="panel assetPanel" data-kind="${category}">
      <form class="tools" id="search">
        <input type="search" name="q" value="${safe(query.q)}" aria-label="搜索素材" maxlength="80"
          placeholder="搜索名称、标签、说明或${category==='ui'?'组件':'文件名'}">
        ${select('filter',{'':'全部状态',1:'已启用',0:'已停用'},query.filter,'素材状态')}
        <button class="btn primary">查询</button>${btn('reset','重置')}
      </form>
      ${data.rows.length ? '<div class="assetGrid">'+data.rows.map(card).join('')+'</div>' :
        `<div class="assetEmpty"><span class="assetSymbol">${icon(page,36)}</span>
          <h2>${filtered?'没有匹配的素材':category==='ui'?'还没有 UI 套件':'还没有'+type.title.slice(0,-1)+'素材'}</h2>
          <p>${filtered?'请尝试其他关键词或重置筛选。':
            (category==='ui'?'选择同一套的 2 至 32 张图片，逐个标注后整套保存。':'上传 '+type.formats+' 文件，填写标签与说明后即可供 Agent 检索。')}</p>
          ${filtered?btn('reset','清除筛选','','btn'):btn('assetEdit',icon('add',16)+(category==='ui'?'添加第一套 UI':'添加第一项素材'),'','btn')}</div>`}
      <div class="pager"><span>共 ${num(data.total)} ${unit}</span><div class="flex">
        ${btn('page','上一页',data.page-1,'btn',data.page<=1)}${data.page} / ${pages}
        ${btn('page','下一页',data.page+1,'btn',data.page>=pages)}</div></div></section>`
  }

  function fileData(file) {
    return new Promise((resolve,reject)=>{
      const reader = new FileReader()
      reader.onload=()=>resolve({name:file.name,size:file.size,data:reader.result.split(',')[1]})
      reader.onerror=()=>reject(new Error('文件读取失败，请重新选择。'))
      reader.readAsDataURL(file)
    })
  }
  function edit(id) {
    const r = id ? find(id) : null
    const category=assetCategory(), type=assetTypes[category], ui=category==='ui'
    const unit=ui?'UI 套件':'素材'
    const allowBundle=ui && !r
    const accept=type.formats.toLowerCase().replace('jpg','jpg、jpeg').split('、').map(x=>'.'+x).join(',')+(allowBundle?',.json':'')
    const textArea = (name,label,placeholder) => `<label>${label}
      <textarea class="agentText" name="${name}" rows="2" required maxlength="500" placeholder="${placeholder}">${safe(r?.[name])}</textarea></label>`
    const formFields = `<div class="assetEditor">
      <div class="assetPair">${input('name',unit+'名称',r?.name,'required maxlength="80" placeholder="例如，'+type.example+'"')}
      ${input('tags','标签（用逗号分隔，最多 12 个）',r?.tags.join('，'),'required maxlength="320" placeholder="'+type.tags+'"')}</div>
      ${textArea('description','用途说明','描述外观、功能和适用场景。')}
      ${textArea('usage','Agent 编排说明',type.usage)}
      <label class="assetUpload">${r?'替换':'选择'}${ui?'整套组件':'素材文件'}
        <small>${type.formats} · ${ui?'一次选择 2 至 32 个组件，合计':'单文件'}不超过 12 MiB。${r?'不选择则保留原文件。':''}</small>
        ${allowBundle?'<small>也可单选本库下载的整套 JSON，导入文件、标签和说明，另存为新套件。</small>':''}
        <input type="file" name="upload" accept="${accept}" ${ui?'multiple':''} ${r?'':'required'}>
      </label>
      <div class="assetComponents"></div>
      ${check('enabled','启用后允许 Agent 检索'+(ui?'整套 UI':''),r?r.enabled:true)}</div>`
    let files=r?.files || [], generation=0
    modal((r?'编辑':'新增')+unit,formFields,ui?'保存整套':'保存素材',async body=>{
      if (!files.length) throw new Error('请先选择有效的素材文件。')
      const payload={category,name:body.name,tags:body.tags.split(/[,，、]/).map(s=>s.trim()).filter(Boolean),
        description:body.description,usage:body.usage,enabled:!!body.enabled,
        files:files.map((f,i)=>ui?{...f,role:body['role'+i],description:body['note'+i]}:f)}
      if (r) Object.assign(payload,{id:r.id,revision:r.revision})
      await api('admin/assets',payload)
      if (!r && page==='asset-'+category) query={page:1,q:'',filter:''}
      return unit+'已保存'
    })
    const form=dialog.querySelector('form'), picker=form.elements.upload
    const components=form.querySelector('.assetComponents'), error=form.querySelector('.warn')
    const save=form.querySelector('button:not([type=button])')
    function renderFiles() {
      components.innerHTML = files.map((f,i)=>`<div class="assetPart">
        <div class="assetPartName"><span class="assetPreview">${image(f)}</span><b>${safe(f.name)}</b><small>${size(f.size)}</small></div>
        ${ui?`<div class="assetRoles">${input('role'+i,'组件标识',f.role,'required maxlength="40" placeholder="如 primary_button"')}
          ${input('note'+i,'组件说明',f.description,'required maxlength="160" placeholder="如 主按钮默认状态"')}</div>`:''}</div>`).join('')
    }
    renderFiles()
    picker.onchange=async()=>{
      const choice=Array.from(picker.files), gen=++generation
      error.textContent=''
      if (!choice.length) { files=r?.files || []; renderFiles(); save.disabled=false; return }
      save.disabled=true
      files=[]
      components.textContent='正在读取文件…'
      try {
        if (allowBundle && choice.length===1 && /\.json$/i.test(choice[0].name)) {
          if (choice[0].size>17*1048576) throw new Error('套件包太大，请核对内容。')
          const kit=JSON.parse(await choice[0].text())
          if (gen!==generation || !form.isConnected) return
          if (kit?.category!=='ui' || !Array.isArray(kit.files) || kit.files.length<2 || kit.files.length>32 ||
              !Array.isArray(kit.tags) || !kit.tags.every(t=>typeof t==='string') ||
              ![kit.name,kit.description,kit.usage].every(v=>typeof v==='string') ||
              !kit.files.every(f=>[f?.name,f?.data,f?.description,f?.role].every(v=>typeof v==='string' && v) &&
                /\.(png|webp|jpe?g)$/i.test(f.name))) throw new Error('请选择本库下载的完整 UI 套件。')
          files=kit.files.map(({name,role,description,data})=>({name,role,description,data,size:atob(data).length}))
          for (const key of ['name','description','usage']) form.elements[key].value=kit[key]
          form.elements.tags.value=kit.tags.join('，')
          form.elements.enabled.checked=false
          renderFiles()
          save.disabled=false
          return
        }
        if (ui && (choice.length<2 || choice.length>32)) throw new Error('请一次选择整套 UI 的 2 至 32 个组件。')
        if (choice.some(f=>!f.size) || choice.reduce((n,f)=>n+f.size,0)>12*1048576) throw new Error('文件不能为空，总大小不能超过 12 MiB。')
        const selected=await Promise.all(choice.map(fileData))
        if (gen!==generation || !form.isConnected) return
        files=selected.map(f=>{
          const old=r?.files.find(v=>v.name===f.name)
          return ui ? {...f,role:old?.role || f.name.replace(/\.[^.]+$/,'').slice(0,40),description:old?.description} : f
        })
        renderFiles()
        save.disabled=false
      } catch(e) {
        if (gen!==generation) return
        components.textContent=''
        error.textContent=e instanceof SyntaxError || e instanceof DOMException ? '无法读取套件，请检查 JSON 文件。' : e.message
        picker.value=''
      }
    }
  }

  function toggle(id) {
    const r=find(id), label=r.enabled?'停用':'启用'
    modal(label+(isSet(r)?'整套 UI':'素材'),'<p>确认'+label+'「'+safe(r.name)+'」？'+
      (r.enabled?'将从 Agent 清单移除，保留文件和标注。':'将重新出现在 Agent 清单中。')+'</p>','确认'+label,async()=>{
        await api('admin/assets',{...r,enabled:!r.enabled})
        return '已'+label
      },r.enabled)
  }
  function download(blob,name) {
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  async function detail(id) {
    const row=find(id), current=ticket
    const r=await api('admin/assets/item?'+new URLSearchParams({id,revision:row.revision}))
    if (current!==ticket || dialog.open || !page) return
    const parts=r.files.map(f=>`<div class="assetPart"><span class="assetPreview">${image(f)}</span>
      <div><b>${safe(f.role || f.name)}</b>${f.role?'<p>'+safe(f.description)+'</p>':''}
      <small>${safe(f.name)} · ${size(f.size)}</small></div></div>`).join('')
    modal(r.name,`<div class="assetDetail">
      <div class="flex">${agentStatus(r.enabled)}<small>${version(r)} · ${fileKind(r)} · ${total(r)}</small></div>
      ${tags(r)}${details([['用途说明',r.description],['Agent 编排说明',r.usage]])}
      ${parts}<button type="button" class="btn" id="assetDownload">${icon('export',16)}${isSet(r)?'下载整套 UI（JSON）':'下载文件'}</button></div>`)
    $('#assetDownload').onclick=()=>{
      if (isSet(r)) return download(new Blob([JSON.stringify(r)],{type:'application/json'}),'ui-'+id+'-v'+r.revision+'.json')
      const file=r.files[0], bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0))
      download(new Blob([bytes],{type:'application/octet-stream'}),file.name)
    }
  }
  async function manifest() {
    const current=ticket, category=assetCategory()
    const result=await api('admin/agents/assets?'+new URLSearchParams({category,q:query.q,page:data.page}))
    if (current!==ticket || dialog.open || !page) return
    modal('Agent 清单 · '+titles[page],`<div class="assetManifest">
      <p>仅显示匹配当前关键词的已启用素材，共 ${result.total} ${category==='ui'?'套':'项'}。按 ID 和版本引用${category==='ui'?'整套 UI，组件按标识定位':''}。</p>
      <label>第 ${result.page} 页 · 不含文件内容<textarea class="agentText" rows="12" readonly>${safe(JSON.stringify(result,null,2))}</textarea></label>
      <button type="button" class="btn" id="assetExport">${icon('export',16)}下载本页清单</button></div>`)
    $('#assetExport').onclick=()=>download(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}),category+'-manifest-'+result.page+'.json')
  }
  return {render,commands:{assetEdit:edit,assetToggle:toggle,assetDetail:detail,assetManifest:manifest}}
})()

// Release data URLs and selected files as soon as the asset dialog closes.
dialog.addEventListener('close',()=>{
  if (!dialog.open && dialog.querySelector('.assetEditor,.assetDetail,.assetManifest')) dialog.replaceChildren()
})

const commands = {
  ...assetLibrary.commands,
  'compute-account'(id){
    const row=data.accounts.find(a=>a.id===id) || {enabled:true,protocol:'compatible'}
    modal(id?'编辑 API 账号':'新增 API 账号',
      input('name','账号名称',row.name,'required maxlength="48"')+
      '<label>协议'+select('protocol',{compatible:'兼容 OpenAI Chat Completions',openai:'OpenAI',deepseek:'DeepSeek'},row.protocol,'接口协议')+'</label>'+
      input('url','Chat Completions 地址',row.url,'type="url" required maxlength="500" placeholder="https://example.invalid/v1/chat/completions"')+
      input('apiKey',id?'API Key（留空保留原密钥，修改地址需重填）':'API Key','',
        'type="password" maxlength="500" autocomplete="new-password"'+(id?'':' required'))+
      check('enabled','启用账号',row.enabled),'保存账号',async b=>{
        await api('admin/compute/account',{id:row.id,revision:row.revision,name:b.name,protocol:b.protocol,
          url:b.url,apiKey:b.apiKey||undefined,enabled:!!b.enabled})
      })
    const key=dialog.querySelector('[name=apiKey]')
    dialog.addEventListener('close',()=>{key.value=''},{once:true})
  },
  'compute-test'(id){
    const row=data.accounts.find(a=>a.id===id)||{}
    modal('测试账号连接','<p>向「'+safe(row.name||'')+'」发送一次最小请求，验证接口地址和密钥是否可用。密钥内容不会显示。</p>','开始测试',async()=>{
      const r=await api('admin/compute/test',{id,revision:row.revision})
      return r.success?'连接正常 · '+r.latencyMs+' ms':r.message
    })
  },
  'compute-pricing'(id){
    const row=data.pricing.find(p=>p.id===id) || {enabled:true,unit:'call',billing_event:'success',price:1,input_rate:0,output_rate:0}
    modal(id?'编辑计费规则':'新增计费规则',
      input('name','规则名称',row.name,'required maxlength="48"')+
      '<label>计费单位'+select('unit',{call:'按次',token:'按 Token'},row.unit,'计费单位')+'</label>'+
      '<label>阶段计量时点'+select('billingEvent',{success:'仅阶段成功',response:'收到完整响应'},row.billing_event,'阶段计量时点')+
      '<small>仅影响阶段记录，整单失败不扣积分。</small></label>'+
      number('price','<span id="computePrice"></span>',row.price,0,100000000)+
      '<fieldset><p>至少填写一项正费率。按每阶段实际用量向上取整，最多扣除该阶段的预留积分。</p>'+
      number('inputRate','输入积分 / 百万 Token',row.input_rate,0,100000000)+
      number('outputRate','输出积分 / 百万 Token',row.output_rate,0,100000000)+'</fieldset>'+
      check('enabled','启用规则',row.enabled),'保存规则',async b=>{
        await api('admin/compute/pricing',{id:row.id,revision:row.revision,name:b.name,unit:b.unit,
          billingEvent:b.billingEvent,price:+b.price,inputRate:Number(b.inputRate||0),outputRate:Number(b.outputRate||0),enabled:!!b.enabled})
      })
    const {unit,price}=dialog.querySelector('form').elements
    const rates=dialog.querySelector('fieldset')
    unit.onchange=()=>{
      const token=unit.value==='token'
      rates.hidden=rates.disabled=!token
      price.min=token?'1':'0'
      $('#computePrice').textContent=token?'单阶段预留上限（积分）':'每次调用的固定积分'
    }
    unit.onchange()
  },
  'compute-group'(id){
    const row=data.groups.find(g=>g.id===id) || {enabled:true,members:[]}
    const accounts=Object.fromEntries(data.accounts.map(a=>[a.id,a.name+(a.enabled&&a.configured?'':'（未就绪）')]))
    const pricing=Object.fromEntries(data.pricing.map(p=>[p.id,p.name+' · '+pointPrice(p.price,p.unit==='token')+(p.enabled?'':'（停用）')]))
    const chosen=row.members?.length ? row.members.map(m=>m.accountId) : [row.account_id ?? null]
    modal(id?'编辑算力分组':'新增算力分组',
      input('name','分组名称',row.name,'required maxlength="48"')+
      input('description','分组说明',row.description,'maxlength="160"')+
      '<label>算力账号<small>　按排列顺序作为故障切换优先级，首位为主账号</small></label>'+
      '<div id="groupMembers"></div>'+
      '<button type="button" class="btn" id="memberAdd">添加账号</button>'+
      input('upstream','上游模型 ID',row.upstream,'required maxlength="100"')+
      '<label>积分规则'+select('pricingId',pricing,row.pricing_id,'积分规则')+'</label>'+
      check('enabled','启用分组',row.enabled),'保存分组',async b=>{
        const members=[...dialog.querySelectorAll('#groupMembers select')].map(s=>Number(s.value)).filter(v=>v)
        await api('admin/compute/group',{id:row.id,revision:row.revision,name:b.name,description:b.description,
          members:members.map(accountId=>({accountId})),upstream:b.upstream,pricingId:+b.pricingId,enabled:!!b.enabled})
      })
    const box=dialog.querySelector('#groupMembers')
    const addRow=value=>{
      const line=document.createElement('div')
      line.className='flex'
      line.innerHTML=select('member',accounts,value==null?'':String(value),'成员账号')+'<button type="button" class="btn" data-member-remove>移除</button>'
      box.append(line)
      line.querySelector('[data-member-remove]').onclick=()=>line.remove()
    }
    chosen.forEach(addRow)
    dialog.querySelector('#memberAdd').onclick=()=>addRow(null)
  },
  checkUpdate(){return requestUpdate()},
  syncDownloads(){
    const sha=data.build.sha
    modal('同步安装包','<p>从当前正式版获取 Windows EXE 和 Android 测试版 APK，旧版如含 MSI 也会同步。校验通过后，所有访客都能从本站下载该版本的安装包和校验清单。同步期间请保持页面打开。</p>','同步并公开下载',
      async()=>{const result=await api('admin/sync-downloads',{sha});return '已分发 '+result.tag})
  },
  'agent-lead-skill'(id){
    const k=data.leadSkills.find(item=>item.id===id)
    modal('负责人技能 · '+k.name,
      agentText('instructions','技能指引 · 20 至 4000 个字符',k.instructions,4000,9)+
      check('enabled','在负责人的上下文中启用',k.enabled),'保存技能',async b=>{
        await api('admin/agents/lead-skill',{id,revision:k.revision,instructions:b.instructions,enabled:!!b.enabled})
      })
  },
  'agent-discard'(){
    modal('放弃修改','<p>放弃尚未保存的负责人配置并重新读取最新版本？</p>','放弃并刷新',()=>{
      delete $('#agentSettings').dataset.dirty
      return '正在读取最新配置'
    },true)
  },
  'agent-team-new':()=>editTeam(),
  'agent-team-edit':id=>editTeam(data.teams.find(row=>String(row.id)===id)),
  'agent-role-new':()=>editAgentRole(),
  'agent-role-edit':id=>editAgentRole(data.roles.find(r=>r.id===id)),
  'agent-role-toggle':id=>toggleAgent('role',data.roles.find(r=>r.id===id)),
  'agent-skill-toggle':id=>toggleAgent('skill',data.skills.find(k=>k.id===id)),
  'agent-preview':previewAgent,
  groupEdit,
  assign(id){reviewAccount(id,'assign')},
  suspend(id){reviewAccount(id,'pause')},
  release(id){reviewAccount(id,'release')},
  cooldown(){
    modal('调整冷却规则','<p>只统计 60 秒内不同编号的用途无关请求。新设置不改变已有冷却的恢复时间。</p>'+
      number('threshold','触发次数',data.threshold,2,30)+number('cooldown','冷却分钟数',data.cooldown,1,60)+riskNote(),
      '保存规则',async b=>{
        await api('admin/risk',{threshold:+b.threshold,cooldown:+b.cooldown,revision:data.revision,note:b.note})
      })
  },
  newBudget(){budgetEdit()},
  budgetEdit(index){budgetEdit(data.policies[index])},
  reviewCall(index){
    const row=data.rows[index]
    modal('核销调用 #'+row.call,
      '<p>任务 #'+row.job+' · '+safe(row.channel)+'。按供应商最终账单核对，保存后不可重复修改。核销不改变用户积分。</p>'+
      input('amount','实际金额（'+safe(row.currency)+'）',row.posted??'','required inputmode="decimal" maxlength="25"')+
      input('note','核销依据','','required minlength="2" maxlength="80"'),'确认核销',async b=>{
        await api('admin/reconcile',{...b,call:row.call})
      })
  },
  exportCosts(){
    const a=document.createElement('a')
    a.href='/api/admin/costs.csv?'+new URLSearchParams(query)
    a.download='ThinkBeyond-Costs.csv'
    a.click()
  },
  callDetail(index){callDetail(data.rows[index])},
  importModels,
  purchase(id){purchaseEdit(data.models.find(m=>m.id===id))},
  'channel-state'(index) {
    const c = data.channels[index]
    const action = c.enabled?'停用渠道':'启用渠道'
    modal(action,`<p>${safe(c.name)} · ${c.enabled?'停止接收新的创作请求，正在生成的任务按原报价结算。测试调用也会暂停。':'已上架模型将可供创作者使用。'}</p>`,action,
      async()=>{await api('admin/channels',{id:c.id,revision:c.revision,enabled:!c.enabled})},c.enabled)
  },
  review,reports,
  moreReports(n){return reports(+dialog.dataset.review,n)},
  dismiss(report){
    const id=+dialog.dataset.review
    modal('驳回举报 #'+report,'<p>确认已核实这条举报并保留该版本的分享链接？</p>','确认驳回',
      async()=>{await api('admin/reviews',{id,action:'dismiss',report});return '已驳回举报'})
  },
  refresh:load, close:()=>dialog.close(), menu:()=>$('.frame').classList.toggle('open'),
  async logout(){info=await api('logout',{});gate()},
  period(id){period=id;load()},page(id){query.page=id;load()},
  reset(){if(location.hash.includes('?'))location.hash=page;else navigate()},csv,
  detail(id){detail((page==='overview'?data[1]:data).rows.find(r=>r.id===id))},
  model(id){modelEdit(data.models.find(m=>m.id===id))},
  toggle(id) {
    const row = data.models.find(m=>m.id===id)
    const word = row.enabled?'下架':'上架'
    modal(word+'模型',`<p>确认${word}「${safe(row.name)}」？已提交的任务仍按原价结算。</p>`,
      '确认'+word,async()=>{await api('admin/models',{...row,enabled:!row.enabled})},!!row.enabled)
  },
  probe(id) {
    const row = data.models.find(m=>m.id===id)
    modal('测试模型',`<p>使用「${safe(row.name)}」生成一组森林寻宝规则并校验。${info.demo?'仅使用本地模拟。':'将发起一次真实调用，可能产生供应商费用。'}不会扣除账号积分。</p>`,'开始测试',async()=>{
      const result=await api('admin/probe',{model:id,revision:row.revision,request:crypto.randomUUID()})
      if(result.status!=='success') throw new Error('测试未通过，请在生成记录中查看。')
      return '测试成功，规则已通过校验'
    })
  },
  'create-user'(){
    modal('创建创作者账号',loginFields(true)+number('gift','初始积分',0,0,10000),'创建账号',
      async b=>{await api('admin/create-user',{...b,gift:+b.gift})})
  },
  adjust(id) {
    const r=data.rows.find(u=>u.id===id),request=crypto.randomUUID()
    modal('调整积分',`<p>${safe(r.name)} · 当前可用 ${num(r.balance-r.held)} 积分</p>`+
      number('delta','调整数量（正数增加，负数扣减）','',-1000000,1000000)+
      input('note','调整原因','','required minlength="2" maxlength="80" placeholder="例如，创作活动奖励"')+
      '<p id="expected" aria-live="polite"></p>','确认调整',
      async b=>{await api('admin/adjust',{owner:id,request,delta:+b.delta,note:b.note})})
    const field = dialog.querySelector('[name="delta"]')
    field.oninput = ()=>$('#expected').textContent = '调整后可用 '+num(r.balance-r.held+Number(field.value))+' 积分'
  },
  status(id){
    const r=data.rows.find(u=>u.id===id),word=r.enabled?'停用':'启用'
    modal(word+'账号',`<p>确认${word}「${safe(r.name)}」？${r.enabled?'现有登录会话将立即失效。':''}</p>`,'确认'+word,
      async()=>{await api('admin/status',{owner:id,enabled:!r.enabled})},!!r.enabled)
  }
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-do]')
  if(!b || b.disabled) return
  const {do:action,id}=b.dataset
  try{await commands[action](action.startsWith('agent-')?id:Number(id))}
  catch(err){toast(err.message)}
})
commands['clear-mail']=()=>{
  const revision=data.revision
  modal('清除发件配置','<p>将删除已保存的 SMTP 设置和授权码，暂停邮箱注册。已有账号仍可登录。</p>','确认清除',async()=>{
    await api('admin/mail',{revision,clear:true})
    return '已清除发件配置'
  },true)
}
el.addEventListener('change',e=>{
  if (e.target.matches('#mail [name=security]')) {
    const port=e.target.form.elements.port
    if (['465','587'].includes(port.value)) port.value=e.target.value==='tls'?465:587
  }
})
el.addEventListener('input',e=>{
  if (e.target.form?.id==='agentSettings') e.target.form.dataset.dirty='true'
})
el.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target
  handle(form,async b=>{
    if (form.id==='access') {
      info=await api(info.user?'logout':info.demo?'demo':info.setup?'setup':'login',b)
      mount()
    } else if (form.id==='search') {
      query={...b,page:1}
      await load()
    } else if (form.id==='updates') {
      if (updateTask) return
      await api('admin/updates',{revision:data.revision,host:b.host.trim(),port:Number(b.port),automatic:!!b.automatic,
        proxyType:b.proxyType,proxyUser:b.proxyUser,proxyPassword:b.proxyPassword,clearProxyAuth:!!b.clearProxyAuth,
        githubToken:b.githubToken,clearToken:!!b.clearToken})
      toast('升级设置已保存')
      await load()
    } else if (form.id==='agentSettings') {
      await api('admin/agents/settings',{...b,mainRole:data.settings.main_role,revision:+form.dataset.revision,
        maxParallel:+b.maxParallel,maxAttempts:+b.maxAttempts})
      delete form.dataset.dirty
      toast('主要负责人配置已更新')
      await load()
    } else if (form.id==='mail') {
      await api('admin/mail',{...b,port:Number(b.port),revision:data.revision})
      form.elements.password.value=''
      toast('邮箱设置已保存')
      if (form.isConnected) await load()
    } else if (form.id==='mail-test') {
      const state=form.querySelector('[role=status]')
      showMailStages(form,null)
      state.textContent=''
      const settings=new FormData($('#mail'))
      if ([...settings].some(([name,value])=>value!==String(data[name]??''))) {
        throw new Error('发件设置有未保存的修改，请先保存邮箱设置再测试。')
      }
      state.textContent='正在发送测试邮件并检查各阶段…'
      try {
        const result=await api('admin/mail-test',{email:b.email,revision:data.revision,diagnose:true})
        showMailStages(form,result.steps)
        if (!result.ok) throw new Error(result.error || '未能确认投递，请检查邮件设置。')
        state.textContent='邮件服务器已接收，请查收测试邮件，并检查垃圾邮件。'
      } catch (error) {
        state.textContent=''
        throw error
      }
    } else if (form.id==='agentSettings') {
      await api('admin/agents/settings',{...b,mainRole:data.settings.main_role,revision:+form.dataset.revision,
        maxParallel:+b.maxParallel,maxAttempts:+b.maxAttempts})
      delete form.dataset.dirty
      toast('主要负责人配置已更新')
      await load()
    } else if (form.id==='settings') {
      await api('admin/settings',{revision:data.revision,daily:+b.daily,gift:+b.gift,registration:!!b.registration,online:!!b.online})
      toast('运营设置已更新')
      await load()
    }
  })
})
window.addEventListener('hashchange',navigate)
window.addEventListener('resize',draw)
window.addEventListener('keydown',e=>{if(e.key==='Escape')$('.frame')?.classList.remove('open')})
api('catalog').then(result=>{info=result;mount()}).catch(()=>{el.innerHTML='<div class="empty">服务暂不可用，请刷新页面。</div>'})
