// DOM, input and audio host. Rust owns the race, event rules and cameras.
function clockText(seconds) {
  const cs = Math.round(seconds * 100)
  const two = n => String(n).padStart(2, '0')
  return two(Math.floor(cs / 6000)) + ':' + two(Math.floor(cs / 100) % 60) + '.' + two(cs % 100)
}

async function openGarage() {
  const byId = id => document.getElementById(id)
  const screen = byId('screen'), garage = byId('garage'), overlay = byId('overlay')
  const hero = byId('hero'), drivers = byId('drivers'), actions = byId('actions')
  const graphics = device(screen), audio = createSound()
  const hud = createHud(byId('hud'), pause)
  const models = [['赤焰', '均衡型'], ['飞鱼', '灵敏型'], ['幻影', '极速型']]
  const circuits = [['晴湾海岸', 'coast'], ['落日峡谷', 'desert'], ['霓虹之城', 'night']]
  const selected = [0, 1], pressed = new Set()
  const storageKey = 'thinkbeyond.racing.v1'
  let completed = 0, muted = false, saved = true
  let pvp = false, player = 0, stage = 0, spin = 0, drag
  let mode = 'garage', animation, previous, fraction
  try {
    const data = JSON.parse(localStorage.getItem(storageKey))
    if (Number.isInteger(data?.completed) && data.completed >= 0 && data.completed <= circuits.length) {
      completed = data.completed
      muted = data.muted === true
    }
  } catch { saved = false }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({completed, muted}))
      saved = true
    } catch { saved = false }
  }

  const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
  const mark = (button, value) => button.setAttribute('aria-pressed', String(value))
  function soundIcon() {
    audio.mute(muted)
    for (const button of document.querySelectorAll('.sound')) {
      button.innerHTML = icon(muted ? 'muted' : 'volume')
      button.title = muted ? '开启音效' : '关闭音效'
      button.setAttribute('aria-label', button.title)
    }
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('button')) return
    audio.unlock()
    if (e.target.closest('.sound')) {
      muted = !muted
      soundIcon()
      save()
    }
    audio.click()
  }, true)
  const full = byId('fullscreen')
  full.hidden = !document.fullscreenEnabled
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { full.hidden = true }
  }
  document.addEventListener('fullscreenchange', () => {
    full.innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand')
    full.title = document.fullscreenElement ? '退出全屏' : '全屏'
    full.setAttribute('aria-label', full.title)
  })

  function choice(parent, className, html, select) {
    const button = document.createElement('button')
    button.className = className
    button.innerHTML = html
    button.onclick = () => { select(); refresh() }
    byId(parent).append(button)
    return button
  }
  const cars = models.map(([name, type], i) => choice('cars', 'car',
    '<span class="thumb"></span><span class="car-label"><b>' + name + '</b><small>' + type +
    '</small></span><span class="state">' + icon('check') + '</span>',
    () => { selected[player] = i; spin = 0 }))
  const thumbs = cars.map((button, id) => ({element: button.firstElementChild, id, angle: 0}))
  const tracks = circuits.map(([name, poster], i) => choice('tracks', 'track',
    '<svg class="poster" viewBox="0 0 180 112" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#' +
    poster + '"/></svg><span><b>' + name + '</b><small></small></span><span class="state"></span>',
    () => { stage = i }))
  for (const [i, button] of Array.from(drivers.children).entries()) {
    button.onclick = () => { player = i; spin = 0; refresh() }
  }
  byId('solo').onclick = () => { pvp = false; player = 0; refresh() }
  byId('duel').onclick = () => { pvp = true; refresh() }

  function preview() {
    graphics.preview([{element: hero, id: selected[player], angle: spin}, ...thumbs])
  }
  function refresh() {
    const events = graphics.menu(pvp, completed)
    if (!events[stage].unlocked) stage = completed
    drivers.hidden = !pvp
    mark(byId('solo'), !pvp)
    mark(byId('duel'), pvp)
    byId('progress').textContent = pvp ? '同屏竞速 · 先冲线获胜' : '已通关 ' + completed + ' / ' + events.length
    for (const [i, button] of Array.from(drivers.children).entries()) {
      mark(button, player === i)
      button.querySelector('b').textContent = models[selected[i]][0]
    }
    cars.forEach((button, i) => {
      mark(button, selected[player] === i)
      button.lastElementChild.hidden = selected[player] !== i
    })
    tracks.forEach((button, i) => {
      const {goal, laps, unlocked, cleared} = events[i]
      button.disabled = !unlocked
      mark(button, i === stage)
      button.title = unlocked ? '' : '通过「' + circuits[i - 1][0] + '」解锁'
      const target = goal === 1 ? '夺得冠军' : '进入前 ' + goal + ' 名'
      button.querySelector('small').textContent = laps + ' 圈 · ' + (pvp ? '双人对战' : target)
      button.lastElementChild.innerHTML = icon(!unlocked ? 'lock' : cleared || i === stage ? 'check' : 'arrow')
    })
    preview()
  }
  hero.onpointerdown = e => {
    if (drag || e.button !== 0) return
    hero.setPointerCapture(e.pointerId)
    drag = {id: e.pointerId, x: e.clientX, angle: spin}
  }
  hero.onpointermove = e => {
    if (drag?.id !== e.pointerId || mode !== 'garage') return
    spin = drag.angle + (e.clientX - drag.x) * 6 / hero.clientWidth
    preview()
  }
  hero.onlostpointercapture = () => { drag = null }

  function dialog(title, subtitle, buttons, guide = false) {
    byId('heading').textContent = title
    byId('subtitle').textContent = subtitle
    byId('instructions').hidden = !guide
    actions.replaceChildren()
    for (const [i, [name, handler]] of buttons.entries()) {
      const button = document.createElement('button')
      button.className = i ? 'secondary' : 'primary'
      button.textContent = name
      button.onclick = () => { overlay.close(); handler() }
      actions.append(button)
    }
    if (mode === 'paused') {
      actions.append(document.querySelector('nav .sound').cloneNode(true))
    }
    overlay.showModal()
    overlay.scrollTop = 0
  }
  byId('guide').onclick = () => dialog('操作说明', '起步时按住油门和氮气，入弯前看右上角地图。', [['知道了', () => {}]], true)
  function clearInput() {
    pressed.clear()
    hud.clear()
    cancelAnimationFrame(animation)
  }
  function back() {
    clearInput()
    audio.stop()
    graphics.leave()
    mode = 'garage'
    garage.hidden = false
    byId('hud').hidden = true
    refresh()
    byId('start').focus()
  }
  function pause() {
    if (mode !== 'running') return
    mode = 'paused'
    clearInput()
    audio.stop()
    dialog('比赛暂停', circuits[stage][0] + (pvp ? ' · 双人对战' : ' · 单人闯关'),
      [['继续比赛', resume], ['重新开始', start], ['返回车库', back]])
  }
  function resume() {
    mode = 'running'
    previous = performance.now()
    animation = requestAnimationFrame(frame)
  }
  function start() {
    clearInput()
    audio.stop()
    graphics.start(stage, pvp, selected)
    garage.hidden = true
    byId('hud').hidden = false
    hud.start(stage, pvp)
    const state = graphics.frame(0, 0, 0)
    hud.update(state)
    audio.update(state, pvp)
    fraction = 0
    resume()
  }
  byId('start').onclick = start

  function finish(state) {
    clearInput()
    mode = 'finished'
    const buttons = [['再来一局', start], ['返回车库', back]]
    let title, detail = circuits[stage][0] + ' · ' + clockText(state.time)
    if (pvp) {
      title = state.winner === null ? '平局' : (state.winner + 1) + 'P 获胜！'
    } else {
      detail += ' · 第 ' + state.cars[0].rank + ' 名'
      if (state.won) {
        completed = Math.max(completed, stage + 1)
        save()
        title = '挑战成功！'
        if (circuits[stage + 1]) {
          buttons.unshift(['下一关 · ' + circuits[stage + 1][0], () => { stage++; start() }])
        } else title = '全部通关！'
        if (!saved) detail += '\n浏览器限制了存储，进度仅本次有效。'
      } else {
        title = '未能晋级'
        detail += '\n' + (state.goal === 1 ? '夺得冠军' : '进入前 ' + state.goal + ' 名') + '即可通关。试试氮气起步和弯道漂移。'
      }
    }
    dialog(title, detail, buttons)
  }

  const keys = [
    {KeyW:1, KeyS:2, KeyA:4, KeyD:8, ShiftLeft:16, Space:32},
    {ArrowUp:1, ArrowDown:2, ArrowLeft:4, ArrowRight:8, ShiftRight:16, Enter:32, NumpadEnter:32}
  ]
  function input(driver) {
    let bits = hud.input(driver)
    for (const code of pressed) {
      bits |= keys[driver][code] || 0
      if (!pvp) bits |= keys[1][code] || 0
    }
    return bits
  }
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if ((e.code === 'KeyP' || e.code === 'Escape') && (mode === 'running' || mode === 'paused')) {
      e.preventDefault()
      if (e.repeat) return
      if (mode === 'running') pause()
      else { overlay.close(); resume() }
    } else if (mode === 'running' && (keys[0][e.code] || keys[1][e.code])) {
      e.preventDefault()
      if (!e.repeat) pressed.add(e.code)
    }
  })
  document.addEventListener('keyup', e => pressed.delete(e.code))
  overlay.oncancel = e => {
    e.preventDefault()
    overlay.close()
    if (mode === 'paused') resume()
    else if (mode === 'finished') back()
  }
  window.addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  window.addEventListener('resize', () => {
    if (mode === 'garage') preview()
    else graphics.frame(0, 0, 0)
  })

  function frame(now) {
    if (mode !== 'running') return
    const elapsed = now - previous
    if (elapsed > 500) return pause()
    previous = now
    fraction += Math.max(0, elapsed) * 60
    const ticks = Math.floor(fraction / 1000)
    fraction -= ticks * 1000
    if (ticks) {
      const state = graphics.frame(ticks, input(0), pvp ? input(1) : 0)
      hud.update(state)
      audio.update(state, pvp)
      if (state.done) return finish(state)
    }
    animation = requestAnimationFrame(frame)
  }

  await graphics.boot()
  soundIcon()
  garage.hidden = false
  refresh()
  byId('loading').hidden = true
  screen.addEventListener('webglcontextlost', () => {
    pause()
    byId('loading').textContent = '图形设备已断开，请刷新页面重新打开车库。'
    byId('loading').hidden = false
    overlay.close()
  })
}

openGarage().catch(error => {
  document.getElementById('loading').textContent = '无法打开车库\n' + error.message
})
