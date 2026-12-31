import { catalog, embeddedId, prepareShell } from './cloud-source.js'
import { CloudLoader } from './cloud-loader.js'
import { readRoute } from './cloud-route.mjs'

const $ = id => document.getElementById(id)
const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const action = $('action')
const releaseId = embeddedId ?? readRoute(new URL(location.href)).releaseId
let duration = 0, raf = 0, controls
const statuses = { Resolving: '正在检查版本', Fetching: '正在读取游戏', Verifying: '正在核验素材',
  Instantiating: '正在准备画面', Paused: '已暂停', Failed: '本局未能启动' }
const outcomes = { won: '挑战成功', lost: '挑战结束', draw: '平局' }

function sprite(id, x, y, w, h) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(w / 2, h / 2)
  const danger = id === 'bad'
  ctx.shadowColor = danger ? '#ff413a' : '#ffe753'
  ctx.shadowBlur = 16
  ctx.beginPath()
  if (danger) {
    for (let i = 0; i < 24; i++) {
      const angle = Math.PI * i / 12
      const radius = i % 2 ? .64 : 1
      ctx.lineTo(Math.sin(angle) * radius, Math.cos(angle) * radius)
    }
    ctx.closePath()
    ctx.fillStyle = '#ff5462'
    ctx.fill()
    ctx.fillStyle = '#551229'
    ctx.fillRect(-.09, -.45, .18, .54)
    ctx.fillRect(-.09, .23, .18, .18)
  } else {
    ctx.fillStyle = '#fffbd2'
    for (const dir of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(dir * .48, -.18, .3, .52, dir * .88, 0, 2 * Math.PI)
      ctx.fill()
    }
    ctx.fillStyle = '#ffde37'
    ctx.beginPath()
    ctx.ellipse(0, .15, .39, .59, 0, 0, 2 * Math.PI)
    ctx.fill()
    ctx.fillStyle = '#5c4522'
    ctx.fillRect(-.38, -.02, .76, .13)
    ctx.beginPath()
    ctx.arc(0, -.37, .26, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.restore()
}

function render({ frame, tick }, cover) {
  for (const [op, value, x, y, w, h] of frame) {
    if (op === 'clear') {
      ctx.fillStyle = value
      ctx.fillRect(0, 0, 960, 540)
      ctx.globalAlpha = .58
      ctx.drawImage(cover, 0, 0, 960, 540)
      ctx.globalAlpha = 1
    } else if (op === 'sprite') sprite(value, x, y, w, h)
    else if (op === 'text') {
      ctx.fillStyle = '#051b1bbb'
      ctx.beginPath()
      ctx.roundRect(x - 13, y - 26, 122, 38, 16)
      ctx.fill()
      ctx.fillStyle = '#fff7c0'
      ctx.font = 'bold 24px system-ui'
      ctx.fillText(value, x, y)
    }
  }
  if (tick) $('timer').textContent = Math.max(0, duration - Math.floor(tick / 60)) + ' 秒'
}

function display(time) {
  if (loader.state !== 'Running') return
  loader.display(time)
  raf = requestAnimationFrame(display)
}

function stateChanged(state, detail) {
  $('play').dataset.state = state
  $('overlay').hidden = state === 'Running'
  $('pause').hidden = state !== 'Running'
  $('status').textContent = statuses[state] || ''
  action.hidden = true
  cancelAnimationFrame(raf)
  if (state === 'Resolving') {
    $('notice').textContent = ''
    ctx.clearRect(0, 0, 960, 540)
  }
  if (state === 'Fetching') {
    document.querySelector('.channel').textContent = detail.offline ? '离线游玩' : '云端试玩'
    $('title').textContent = detail.title
    $('byline').textContent = detail.author.name + '　·　v' + detail.packageVersion
    document.title = detail.title + ' · 思无界'
  }
  if (state === 'Ready') {
    const { meta, params } = detail.manifest
    duration = params.values.time
    $('timer').textContent = duration + ' 秒'
    $('guide').textContent = meta.guide
    $('history').textContent = detail.last ? '上次游玩 · ' + outcomes[detail.last.status] : ''
    $('status').textContent = meta.intro
    prepareShell()
    controls = new AbortController()
    const { signal } = controls
    canvas.addEventListener('pointerdown', event => {
      const rect = canvas.getBoundingClientRect()
      loader.pointer(event.pointerId, (event.clientX - rect.left) * 960 / rect.width,
        (event.clientY - rect.top) * 540 / rect.height)
    }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden) loader.command('pause') }, { signal })
    window.addEventListener('blur', () => loader.command('pause'), { signal })
    window.addEventListener('keydown', event => {
      if (event.code !== 'Space' || event.repeat || event.target.closest('button,a')) return
      event.preventDefault()
      loader.command(loader.state === 'Paused' ? 'resume' : 'pause')
    }, { signal })
  }
  if (state === 'Running') raf = requestAnimationFrame(display)
  if (state === 'Finished') $('status').textContent = outcomes[detail.status]
  if (state === 'Failed') {
    $('status').textContent = '本局已停止'
    $('notice').textContent = detail.code.startsWith('OFFLINE') ?
      '网络已断开，此版本暂时无法离线启动，请联网后重试。' + detail.phase + ' · ' + detail.code :
      detail.code === 'STORAGE_FULL' ?
      '存储空间不足，请清理浏览器缓存后重试。' + (detail.required ? '需要 ' + detail.required + ' 字节。' : '') :
      (embeddedId ? '请重新获取完整的离线文件。' : '请检查网络或返回目录。') +
        [detail.packageVersion, detail.phase, detail.code].filter(Boolean).join(' · ')
  }
  if (['Finished', 'Failed', 'Stopping', 'Disposed'].includes(state)) controls?.abort()
  const label = { Ready: '开始游戏', Paused: '继续游戏', Finished: '再玩一局', Failed: '重新准备' }[state]
  if (label) {
    action.textContent = label
    action.hidden = false
  }
}

const loader = new CloudLoader(stateChanged, render)
action.addEventListener('click', () => {
  if (loader.state === 'Ready') loader.command('start')
  else if (loader.state === 'Paused') loader.command('resume')
  else if (['Finished', 'Failed'].includes(loader.state)) loader.prepare(releaseId, { manual: true })
})
$('pause').addEventListener('click', () => loader.command('pause'))
const page = new AbortController()
window.addEventListener('pagehide', () => {
  page.abort()
  loader.dispose()
}, { once: true })
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })

async function open() {
  $('catalog').hidden = releaseId != null
  $('play').hidden = releaseId == null
  $('back').hidden = !!embeddedId || releaseId == null
  if (releaseId != null) return loader.prepare(releaseId)
  const { items } = await catalog(page.signal)
  if (!items.length) $('notice').textContent = '还没有获准试玩的作品。'
  for (const item of items) {
    const card = document.createElement('a')
    card.className = 'card'
    card.href = '/play/' + encodeURIComponent(item.releaseId)
    const summary = document.createElement('span')
    const title = document.createElement('strong')
    title.textContent = item.title
    const meta = document.createElement('small')
    meta.textContent = [item.author.name, ...item.tags, Math.ceil(item.downloadBytes / 1024) + ' KB'].join(' · ')
    summary.append(title, meta)
    const enter = document.createElement('span')
    enter.textContent = '准备试玩 →'
    card.append(summary, enter)
    $('cards').append(card)
  }
}
open().catch(() => { $('notice').textContent = '目录暂时无法读取，请检查网络和浏览器存储权限。' })
