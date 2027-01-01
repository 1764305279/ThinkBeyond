'use strict'

const el = id => document.getElementById(id)
const board = el('board')
const ctx = el('arena').getContext('2d')
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const storageKey = 'thinkbeyond.duel.room.v1'
const errors = {
  invalid:'操作格式不正确，请刷新页面后再试。', missing:'房间不存在或已关闭，请核对邀请码。',
  busy:'原连接仍在线。', full:'房间已满，试试创建新房间。', away:'房主正在重连，请稍后再试。',
  rules:'限时应为 10–120 秒，生命值为 10–300。', capacity:'房间已满，请稍后再试。',
  unavailable:'暂时无法开房，请重试。', rate:'操作过于频繁，请稍后重试。',
  left:'好友已退出，房间已关闭。', expired:'房间或邀请已失效，请重新邀请。'
}

paintDuel(el('poster').getContext('2d'), {}, true)
let socket, ticket, controller, state
let sequence = 0, retry, deadline, lastMessage, reconnectUntil = 0
let invitation = ''

function remember(value) {
  ticket = value
  try {
    if (ticket) sessionStorage.setItem(storageKey,JSON.stringify(ticket))
    else sessionStorage.removeItem(storageKey)
  } catch { /* Reconnect in memory even if storage is disabled. */ }
}

function send(data) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
}

function stop() {
  clearTimeout(retry)
  clearTimeout(deadline)
  controller?.clear()
  board.dataset.state = 'new'
  state = null
  socket?.close()
  socket = null
}

function home(message='') {
  stop()
  remember(null)
  reconnectUntil = 0
  el('home').hidden = false
  el('match').hidden = el('leave').hidden = true
  el('connection').textContent = '双人联机'
  el('notice').textContent = message
  el('create').querySelector('button').disabled = el('join').querySelector('button').disabled = false
  document.body.classList.remove('fighting')
  history.replaceState(null,'',location.pathname)
  window.dispatchEvent(new Event('duelchange'))
}

function reconnect() {
  stop()
  const now = Date.now()
  if (!ticket) return home('未能连接，请确认房间服务已开启。')
  if (!reconnectUntil) reconnectUntil = now + 20000
  if (now >= reconnectUntil) return home('重连超时，请重新创建房间。')
  document.body.classList.remove('fighting')
  el('connection').textContent = '正在重连'
  el('panel').hidden = false
  el('count').hidden = el('ready').hidden = el('invite').hidden = true
  el('headline').textContent = '连接中断'
  el('description').textContent = '正在尝试回到原来的席位…'
  retry = setTimeout(()=>connect({type:'resume',...ticket}), 750)
}

function welcome({code,seat,key}) {
  remember({code,key})
  reconnectUntil = 0
  sequence = 0
  el('home').hidden = true
  el('match').hidden = el('leave').hidden = false
  el('connection').textContent = '房间 ' + code
  el('number').textContent = code
  el('identity').textContent = '你是 ' + (seat+1) + 'P · ' + duelPlayers[seat].name
  invitation = location.origin + '/#' + code
  history.replaceState(null,'',location.pathname)
  el('hint').textContent = ['localhost','127.0.0.1'].includes(location.hostname)
    ? '本机链接仅限本机使用。跨设备请用局域网地址打开游戏，再输入邀请码。'
    : '只把链接或邀请码发给好友。'
  el('address').hidden = true
  el('copy').textContent = '复制邀请链接'
  board.dataset.seat = seat
  el('hud').innerHTML = duelOverlay()
  // A single local pad drives the authenticated seat on either device.
  const pad = board.querySelector('.duelPads')
  pad.lastElementChild.remove()
  pad.firstElementChild.className = 'team' + seat
  pad.firstElementChild.setAttribute('aria-label',duelPlayers[seat].name)
  pad.querySelectorAll('button').forEach((button,i)=>{
    button.setAttribute('aria-label',duelPlayers[seat].name+duelMoves[i])
  })
  board.querySelectorAll('.duelMeter b')[seat].append(' · 你')
  controller = duelController(board)
}

function render(next) {
  const {phase,cfg,game,ready,online,round,countdown} = next
  const seat = Number(board.dataset.seat)
  const playing = phase === 'playing'
  const counting = phase === 'countdown'
  const finished = phase === 'finished'
  const paused = phase === 'paused'
  const changed = state?.phase !== phase || state?.epoch !== next.epoch
  if (state?.epoch !== next.epoch) sequence = 0
  const joined = state?.online[1] !== next.online[1]
  state = next
  if (changed || joined) window.dispatchEvent(new Event('duelchange'))
  if (changed) {
    controller.clear()
    board.dataset.state = playing ? 'run' : phase
    document.body.classList.toggle('fighting',playing || counting)
    el('panel').hidden = playing || counting
    el('count').hidden = !counting
  }
  if (counting) el('count').textContent = countdown
  ctx.clearRect(0,0,960,540)
  paintDuel(ctx,game,reduce)
  controller.refresh(game.fighters,cfg.hp)
  el('time').textContent = Math.max(0,Math.ceil(cfg.time-game.time))
  if (playing || counting) return

  el('rules').textContent = '第 ' + round + ' 局　/　' + cfg.time + ' 秒　/　' + cfg.hp + ' 生命'
  el('headline').textContent = paused ? '对战已暂停' : finished
    ? ({p1:'1P 赤焰获胜',p2:'2P 霜影获胜',draw:'平局'})[game.outcome]
    : !online[1] ? '等待好友加入' : next.tick ? '已重新连接' : '双方已入场'
  el('seats').replaceChildren(...duelPlayers.map(({name},i)=>{
    const node = document.createElement('div')
    node.className = 'team' + i
    const info = document.createElement('b')
    info.textContent = (i+1)+'P · '+name+(i===seat?'（你）':'')
    node.append(info, !online[i] ? (paused?'重连中':'待加入') : ready[i] ? '已准备' : '未准备')
    return node
  }))
  el('invite').hidden = paused || online[1]
  el('description').textContent = paused ? '等待好友重连，保留席位 20 秒。'
    : finished ? '剩余生命值　' + game.fighters.map(f=>f.hp).join(' ∶ ')
    : online[1] ? '双方准备后，倒数 3 秒开始。' : ''
  el('ready').hidden = paused
  el('ready').disabled = ready[seat]
  el('ready').textContent = ready[seat] ? '已准备，等待好友' : finished ? '再来一局' : next.tick ? '准备继续' : '准备'
}

function connect(hello) {
  stop()
  el('notice').textContent = ''
  el('create').querySelector('button').disabled = el('join').querySelector('button').disabled = true
  el('connection').textContent = ticket ? '正在重连' : '连接中…'
  el('leave').hidden = false
  const ws = socket = new WebSocket((location.protocol==='https:'?'wss://':'ws://') + location.host + '/ws')
  deadline = setTimeout(()=>{if (ws===socket) reconnect()},5000)
  ws.onopen = ()=>{if (ws===socket) send(hello)}
  ws.onclose = ()=>{if (ws===socket) reconnect()}
  ws.onmessage = event=>{
    if (ws!==socket) return
    lastMessage = Date.now()
    const msg = JSON.parse(event.data)
    if (msg.type==='welcome') {
      clearTimeout(deadline)
      welcome(msg)
    } else if (msg.type==='state') render(msg)
    else if (msg.type==='error' || msg.type==='closed') {
      if (msg.reason==='busy' && ticket) reconnect()
      else home(errors[msg.reason] || '连接已关闭，请重新加入。')
    }
  }
}

el('create').onsubmit = e=>{
  e.preventDefault()
  const {time,hp} = e.target.elements
  connect({type:'create',cfg:{mode:'duel',time:time.valueAsNumber,hp:hp.valueAsNumber}})
}
el('join').onsubmit = e=>{
  e.preventDefault()
  const code = el('code').value.trim().toUpperCase()
  if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
    el('notice').textContent = '请输入 8 位邀请码，不含 I、O、0 和 1。'
    return
  }
  connect({type:'join',code})
}
el('ready').onclick = ()=>{
  if (!state) return
  el('ready').disabled = true
  send({type:'ready',epoch:state.epoch})
}
el('leave').onclick = ()=>{
  send({type:'leave'})
  home('已退出房间。')
}
el('copy').onclick = async ()=>{
  try {
    await navigator.clipboard.writeText(invitation)
    el('copy').textContent = '已复制链接'
  } catch {
    const field = el('address')
    field.value = invitation
    field.hidden = false
    field.select()
    el('copy').textContent = '请手动复制下方链接'
  }
}

window.addEventListener('keydown',e=>{
  if (state?.phase==='playing' && !document.hidden) controller.down(e)
})
window.addEventListener('keyup',e=>controller?.up(e))
window.addEventListener('blur',()=>controller?.clear())
document.addEventListener('visibilitychange',()=>controller?.clear())
window.addEventListener('pagehide',stop)
window.addEventListener('pageshow',e=>{if (e.persisted && ticket) reconnect()})
setInterval(()=>{
  if (state?.phase!=='playing' || document.hidden || socket.bufferedAmount>4096) return
  send({type:'input',epoch:state.epoch,seq:++sequence,input:controller.sample()[0]})
},1000/60)
setInterval(()=>{
  if (state && Date.now()-lastMessage>10000) reconnect()
},1000)

const invitedCode = location.hash.slice(1).toUpperCase()
let saved
try { saved = JSON.parse(sessionStorage.getItem(storageKey)) } catch {}
if (/^[A-HJ-NP-Z2-9]{8}$/.test(invitedCode)) {
  el('code').value = invitedCode
  el('join').querySelector('button').focus()
} else if (saved?.code && saved.key) {
  remember(saved)
  connect({type:'resume',...saved})
}
