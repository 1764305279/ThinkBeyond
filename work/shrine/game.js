'use strict'
const $ = selector => document.querySelector(selector)
const icons = {
  heart:'M20.7 5.6a5.4 5.4 0 0 0-7.7 0L12 6.7l-1.1-1.1a5.4 5.4 0 0 0-7.6 7.7l1 1L12 21l7.7-6.7 1-1a5.4 5.4 0 0 0 0-7.7Z',
  flame:'M12 2c0 6-8 8-8 13a8 8 0 1 0 16 0c0-3-2-6-4-8 .6 2 0 4-1.3 4C16 7 14 4 12 2ZM12 13c-1 3-3 3.8-3 6a3 3 0 1 0 6 0c0-2-2-3-3-6Z',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6Zm0 0v14',
  pause:'M8 5v14M16 5v14', play:'M7 4l12 8-12 8Z', full:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
  small:'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4', back:'M15 6l-6 6 6 6',
  forward:'M9 6l6 6-6 6', close:'M5 5l14 14M5 19L19 5'
}
const icon = name => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="' +
  (name === 'pause' ? '2.8' : '1.7') + '"><path d="'+icons[name]+'"/></svg>'
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const fmt = date => date.replaceAll('-','.')
const sceneView = sanctuary($('#scene'), $('#aura'))
const dates = standings.dates(data.asOf)
const dialog = $('dialog')
const storageKey = 'thinkbeyond.shrine.faith.1'
const nav = $('nav')
let mode = 'global', index = dates.length-1, board = [], selected
let mine = null, counts = {}, volatile = false, playing, timer
let pending = false, connected = !shared, request = 0

function tool(id, name, label) {
  const el = $(id)
  el.innerHTML = icon(name)
  el.title = label
  el.setAttribute('aria-label', label)
}
function toast(message) {
  clearTimeout(timer)
  $('#toast').textContent = message
  $('#toast').classList.add('show')
  timer = setTimeout(() => $('#toast').classList.remove('show'), 2700)
}
function modal(title, html) {
  stop()
  $('#title').textContent = title
  $('#content').innerHTML = html
  dialog.showModal()
  dialog.scrollTop = 0
}
function syncUI(celebrate = false) {
  for (const {model,el} of board) {
    const n = counts[model.name] || 0
    el.setAttribute('aria-pressed',model.name === selected)
    el.classList.toggle('pledged',mine === model.name)
    el.querySelector('.belief b').textContent = n.toLocaleString('zh-CN')
    el.setAttribute('aria-label', '第'+model.rank+'名，'+model.name+'，'+standings.country(model.country)+
      '，ECI '+model.score.toFixed(2)+'，信仰值 '+n+(mine === model.name ? '，我的信仰' : ''))
  }
  $('#scope').textContent = shared ? (connected ? '· 同房' : '· 未连接') : volatile ? '· 本次' : '· 本机'
  $('#mine').classList.toggle('active',!!mine)
  $('.choice b').textContent = mine || '暂未选择'
  $('#vote').disabled = pending || !connected || mine === selected
  $('#vote b').textContent = !connected ? '等待连接' : !mine ? '点亮信仰' : mine === selected ? '信仰已点亮' : '转移信仰'
  $('#hint').textContent = '已选 ' + selected + (mine === selected ? '' : ' · 点击神碑切换')
  sceneView.highlight(selected,mine,counts,celebrate)
}
function choose(name) {
  stop()
  selected = name
  syncUI()
}
function render(keep = false) {
  const top = standings.board(data.models,mode,dates[index])
  if (!keep || !top.some(m => m.name === selected)) {
    selected = top.find(m => m.name === mine)?.name || top[0].name
  }
  for (const btn of nav.children) btn.setAttribute('aria-pressed',btn.dataset.mode === mode)
  $('#prev').disabled = index === 0
  $('#next').disabled = index === dates.length-1
  $('#date').textContent = fmt(dates[index])
  $('#date').title = index === dates.length-1 ? '数据采集日 · 选择日期' : '按发布日期回溯 · 选择日期'
  board = top.map((model,i) => {
    const el = document.createElement('button')
    el.className = 'tablet'
    el.style.setProperty('--sun',metals[model.rank-1][0])
    el.style.setProperty('--crystal',metals[model.rank-1][2])
    el.style.setProperty('--w',i < 3 ? 'var(--column,18.8vw)' : 'var(--front,18.8vw)')
    el.title = '第 '+model.rank+' 名 · '+model.name+' · '+model.org+' · '+model.date
    el.innerHTML = '<span class="model'+(model.name.length>16?' long':'')+'">'+esc(model.name)+'</span>'+
      '<span class="detail">'+esc(standings.country(model.country))+'<i></i><b><em>ECI </em>'+model.score.toFixed(2)+'</b></span>'+
      '<span class="belief">'+icon('heart')+'信仰值 <b>0</b></span>'
    el.onclick = () => choose(model.name)
    return {model,el}
  })
  $('main').replaceChildren(...board.map(t => t.el))
  sceneView.display(board)
  syncUI()
}
function localChoice(value) {
  mine = value || null
  counts = mine ? {[mine]:1} : {}
}
function saveChoice(name) {
  if (shared) return contactRoom(name)
  try {
    if (name) localStorage.setItem(storageKey,name)
    else localStorage.removeItem(storageKey)
    volatile = false
  } catch { volatile = true }
  localChoice(name)
  syncUI(!!name)
  toast((name ? name+' · 信仰值 +1' : '已收回信仰') + (volatile ? ' · 仅本次有效' : ''))
}
async function contactRoom(name) {
  if (pending) return
  const writing = name !== undefined
  const id = ++request
  if (writing) { pending = true; syncUI() }
  let accepted = false
  try {
    const res = await fetch('/faith', {
      method: writing ? 'PUT' : 'GET',
      headers: {'Content-Type':'application/json'},
      body: writing ? JSON.stringify({model:name}) : undefined,
      signal: AbortSignal.timeout(6000)
    })
    if (!res.ok) throw Error('room')
    const state = await res.json()
    if (id !== request) return
    if (!connected && board.some(t => t.model.name === state.mine)) selected = state.mine
    mine = state.mine
    counts = state.counts
    connected = true
    accepted = writing
    if (writing) toast(name ? name+' · 信仰已点亮' : '已收回信仰')
  } catch {
    if (id !== request) return
    if (connected || writing) toast('连接中断，正在重新核对信仰值')
    connected = false
  } finally {
    if (id === request) { pending = false; syncUI(accepted && !!name) }
  }
}
function stop() {
  clearInterval(playing)
  playing = null
  tool('#replay','play','播放历期榜单')
}
function seek(i) {
  index = i
  render()
}
function explain() {
  const current = board.find(t => t.model.name === selected).model
  modal('榜单说明', '<strong>'+esc(selected)+'</strong><p>'+esc(current.org)+' · '+esc(standings.country(current.country))+
    ' · '+fmt(current.date)+' 发布'+(current.access === 'Limited access' ? ' · 限量开放' : '')+'</p>'+
    '<div>'+board.map(({model:m}) => '<div class="row"><span>'+m.rank+'　'+esc(m.name)+'</span><b>ECI '+m.score.toFixed(2)+'</b></div>').join('')+'</div>'+
    '<p><strong>'+standings.modes[mode][0]+'</strong>　'+standings.modes[mode][1]+'，展示前五。机构按完整署名分组。含访问受限的型号，缺少机构或国家的记录除外。分数相同共享名次。</p>'+
    '<p><strong>碑越高，光越盛。</strong> ECI 综合多项测试，分数越高排名越靠前。分数是估计值，细小差距未必代表能力差异。信仰值只记录玩家选择。</p>'+
    '<p><strong>时光回溯</strong>　用 '+fmt(data.asOf)+' 采集的分数，筛选截至所选日期已经发布的型号。回溯展示按现有分数重排的阵容。</p>'+
    '<p>数据节选自 <a href="https://epoch.ai/eci" target="_blank" rel="noopener noreferrer">Epoch AI · Epoch Capabilities Index</a>（<a href="'+data.source+'" target="_blank" rel="noopener noreferrer">原表</a>），按 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> 分组、排序及翻译。仅反映数据收录范围。</p>')
}
function myFaith() {
  modal('我的信仰','<strong>'+esc(mine || '暂未选择')+'</strong>'+
    '<p>点击神碑，再点「点亮信仰」。每个玩家只能支持一个具体型号，改选会把这一票移到新碑。各榜和各期共用同一票。</p>'+
    '<p>'+(shared ? '同房人数按浏览器 Cookie 计数。关闭 Cookie 会导致无法连接。换设备或清除 Cookie 可能被计为新玩家。' :
      volatile ? '浏览器限制了存储，刷新后选择可能消失。' : '离线游玩只记录当前浏览器在此页面的选择。每座碑的信仰值为 0 或 1。')+'</p>'+
    (mine ? '<button class="alternate">收回信仰</button>' : ''))
  if (mine) $('.alternate').onclick = () => { dialog.close(); saveChoice(null) }
}
function pickDate() {
  modal('时光回溯','<div class="dates">'+dates.map((d,i) =>
    '<button aria-pressed="'+(i===index)+'">'+fmt(d)+'</button>').join('')+'</div>'+
    '<p>末期为采集日。其余为前八个季度末。用本次 ECI 估值回看各期已发布的型号，不代表当时公布的分数。</p>')
  document.querySelectorAll('.dates button').forEach((el,i) => {
    el.onclick = () => { dialog.close(); seek(i) }
  })
}

for (const el of document.querySelectorAll('[data-icon]')) {
  el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon))
  if (el.hasAttribute('aria-label')) el.title = el.getAttribute('aria-label')
}
for (const [key,[name]] of Object.entries(standings.modes)) {
  const el = document.createElement('button')
  el.textContent = name
  el.dataset.mode = key
  el.onclick = () => { stop(); mode = key; render(true) }
  nav.append(el)
}
if (parent !== window && location.href === 'about:srcdoc') {
  $('#exit').hidden = false
  $('#exit').onclick = () => parent.postMessage('close-shrine','*')
}
$('#about').onclick = explain
$('#mine').onclick = myFaith
$('#vote').onclick = () => { stop(); saveChoice(selected === mine ? null : selected) }
$('#date').onclick = pickDate
$('#prev').onclick = () => { stop(); seek(index-1) }
$('#next').onclick = () => { stop(); seek(index+1) }
$('#replay').onclick = () => {
  if (playing) return stop()
  if (index === dates.length-1) seek(0)
  tool('#replay','pause','停止回溯')
  playing = setInterval(() => {
    seek(index+1)
    if (index === dates.length-1) stop()
  }, 3600)
}
function motion() {
  if (sceneView.paused) tool('#motion','play','开启动效')
  else tool('#motion','pause','暂停动效')
}
$('#motion').onclick = () => { sceneView.pause(!sceneView.paused); stop(); motion() }
$('#full').hidden = !document.fullscreenEnabled
$('#full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { toast('当前浏览器无法进入全屏') }
}
document.addEventListener('fullscreenchange',() => {
  if (document.fullscreenElement) tool('#full','small','退出全屏')
  else tool('#full','full','全屏')
})
document.addEventListener('visibilitychange',() => { if (document.hidden) stop() })
document.addEventListener('keydown',e => {
  if (dialog.open || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.key === 'Escape' && !$('#exit').hidden && !document.fullscreenElement) $('#exit').click()
  if (!['ArrowLeft','ArrowRight'].includes(e.key)) return
  e.preventDefault()
  const order = [...board].sort((a,b) => a.foot-b.foot || a.x-b.x)
  const i = order.findIndex(t => t.model.name === selected)
  const next = order[(i+(e.key === 'ArrowLeft' ? 4 : 1))%5]
  choose(next.model.name)
  next.el.focus({preventScroll:true})
})
dialog.onclick = e => {
  const r = dialog.getBoundingClientRect()
  if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close()
}
if (!shared) {
  try { localChoice(localStorage.getItem(storageKey)) } catch { volatile = true }
  window.addEventListener('storage', e => {
    if (e.key === storageKey || e.key === null) { localChoice(e.newValue); syncUI() }
  })
}
motion()
render()
if (shared) {
  contactRoom()
  setInterval(() => { if (!document.hidden) contactRoom() }, 7000)
  document.addEventListener('visibilitychange',() => { if (!document.hidden) contactRoom() })
}
