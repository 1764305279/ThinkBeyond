// The offline page forwards input to the Rust match and presents its snapshots.
async function openClub() {
  const $ = selector => document.querySelector(selector)
  const scene = $('#scene')
  const engine = await createBilliards(scene)
  const {command} = engine
  const players = [...document.querySelectorAll('.player')]
  const score = $('#scoreboard'), controls = $('#controls'), spin = $('#spin')
  const power = $('#power'), shoot = $('#shoot'), fine = $('#fine')
  const help = $('#instructions'), decision = $('#decision'), sound = $('#sound')
  const names = {cpu: ['你', '电脑'], pvp: ['玩家一', '玩家二']}
  const colors = ['#fff', '#ffbf0f', '#2373ea', '#d73722', '#984ede', '#ff790d', '#24a469', '#a32830', '#17181f']
  const keys = {ArrowLeft: 1, ArrowRight: 2, ArrowUp: 4, ArrowDown: 8, Shift: 16}
  const icon = (button, name) => button.querySelector('use').setAttribute('href', '#' + name)
  for (const player of players) {
    const rack = player.querySelector('.rack')
    for (let i = 0; i < 7; i++) rack.append(document.createElement('i'))
  }
  let current, last, force = true, aspect, available, center
  let pressed = 0, pointer, contact, slow = false, request = null
  let audio, muted = false, noise

  function unlock() {
    if (muted || !window.AudioContext) return
    if (!audio) {
      audio = new AudioContext()
      noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * .09), audio.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {})
  }
  function effects(levels) {
    if (muted || !audio || audio.state !== 'running') return
    levels.forEach((level, i) => {
      if (!level) return
      const now = audio.currentTime
      const source = audio.createBufferSource(), gain = audio.createGain()
      const filter = audio.createBiquadFilter()
      source.buffer = noise
      filter.type = 'bandpass'
      filter.frequency.value = [1280, 2750, 350, 460][i]
      filter.Q.value = [2, 4, 1, 2][i]
      gain.gain.setValueAtTime(.08 + level * .83, now)
      gain.gain.exponentialRampToValueAtTime(.0001, now + [.055, .047, .083, .16][i])
      source.connect(filter).connect(gain).connect(audio.destination)
      source.start()
      if (i === 3) {
        const thud = audio.createOscillator(), env = audio.createGain()
        thud.frequency.setValueAtTime(165, now)
        thud.frequency.exponentialRampToValueAtTime(60, now + .13)
        env.gain.setValueAtTime(.075, now)
        env.gain.exponentialRampToValueAtTime(.0001, now + .2)
        thud.connect(env).connect(audio.destination)
        thud.start()
        thud.stop(now + .2)
      }
    })
  }
  window.addEventListener('pointerdown', unlock)
  sound.onclick = () => {
    muted = !muted
    icon(sound, muted ? 'muted' : 'speaker')
    sound.title = muted ? '开启音效' : '关闭音效'
    sound.setAttribute('aria-label', sound.title)
    if (!muted) unlock()
  }

  function layout() {
    const w = scene.clientWidth, h = scene.clientHeight
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3200000 / (w * h)))
    scene.width = Math.round(w * scale)
    scene.height = Math.round(h * scale)
    aspect = w / h
    const top = score.getBoundingClientRect().bottom
    // Reserve the entire lower control strip, including floating touch buttons.
    const bottom = Math.min($('footer').getBoundingClientRect().top, $('#overlay').getBoundingClientRect().top)
    available = (bottom - top) / h
    center = 1 - (bottom + top) / h
    force = true
  }
  window.addEventListener('resize', layout)
  const observer = new ResizeObserver(layout)
  observer.observe(controls)
  observer.observe(score)

  function paint(node, number) {
    const color = colors[number > 8 ? number - 8 : number]
    node.style.setProperty('--paint', number > 8
      ? 'linear-gradient(#fff 22%, ' + color + ' 22% 78%, #fff 78%)' : color)
    node.dataset.id = number
  }
  function scoreboard(s) {
    const roster = names[s.mode]
    players.forEach((player, i) => {
      const group = s.group[i]
      player.classList.toggle('active', (s.winner ?? s.turn) === i)
      player.querySelector('strong').textContent = roster[i]
      player.querySelector('small').textContent = ['未定组', '全色', '花色'][group]
      player.setAttribute('aria-label', roster[i] + ' 已进 ' + s.score[i] + ' 球')
      icon(player, i && s.mode === 'cpu' ? 'robot' : 'person')
      player.querySelectorAll('i').forEach((node, j) => {
        const id = j + (group === 2 ? 9 : 1)
        node.classList.toggle('ball', !!group)
        node.classList.toggle('sunk', !!group && s.points[id][0] === 9)
        if (group) paint(node, id)
      })
    })
    $('#shots').textContent = String(s.shots).padStart(2, '0')
    $('#turn').textContent = s.winner != null ? roster[s.winner] + '获胜'
      : s.phase === 'cpu' ? '电脑瞄准中' : roster[s.turn] + '的回合'
    $('#message').textContent = s.message
    for (const mode of ['cpu', 'pvp']) $('#' + mode).setAttribute('aria-pressed', s.mode === mode)
  }
  function present(s) {
    const prev = current
    current = s
    effects(s.sounds)
    for (const key of ['mode', 'phase', 'view', 'turn', 'shots', 'angle', 'sx', 'sy', 'overview']) {
      if (s[key] !== prev?.[key]) document.body.dataset[key] = s[key]
    }
    const ready = s.phase === 'ready'
    if (s.phase !== prev?.phase || s.shots !== prev?.shots || s.mode !== prev?.mode || s.message !== prev?.message) {
      scoreboard(s)
      for (const item of [shoot, spin, power, fine, $('#center')]) item.disabled = !ready
      $('#shoot b').textContent = {ready: '出杆', moving: '击球中', cpu: '电脑回合', over: '已结束'}[s.phase]
      if (s.phase === 'over') {
        ask(names[s.mode][s.winner] + '获胜', s.message + '，本局共 ' + s.shots + ' 杆。', '再来一局', s.mode, '查看球桌')
      }
    }
    if (s.view !== prev?.view) {
      const top = s.view === 'top'
      icon($('#view'), top ? 'eye' : 'table')
      $('#view span').textContent = top ? '第一人称' : '俯视球桌'
      $('.hint span').textContent = top ? '点球桌选择方向 · 左右拖动微调' : '左右拖动瞄准 · 上下调整视角'
    }
    if (s.power !== prev?.power) {
      const value = Math.round(s.power * 100)
      power.value = value
      power.style.setProperty('--pct', value + '%')
      $('#level').textContent = value
    }
    if (s.sx !== prev?.sx || s.sy !== prev?.sy) {
      const marker = $('#spin i')
      marker.style.left = (50 + s.sx * 38) + '%'
      marker.style.top = (50 - s.sy * 38) + '%'
      const side = s.sx > .12 ? '右' : s.sx < -.12 ? '左' : ''
      const vertical = s.sy > .12 ? '高杆' : s.sy < -.12 ? '低杆' : ''
      $('#center span').textContent = side + (vertical || (side ? '塞' : '中杆'))
    }
    if (s.target !== prev?.target || s.legal !== prev?.legal || s.phase !== prev?.phase) {
      $('.target').hidden = !s.target || !ready
      if (s.target) {
        paint($('#targetBall'), s.target)
        $('.target').classList.toggle('illegal', !s.legal)
        $('#targetLabel').textContent = s.legal ? s.target + ' 号球' : '碰错球'
      }
    }
  }

  function paused() { return help.open || decision.open || document.hidden }
  function clearInputs() {
    pointer = contact = null
    pressed = 0
    command(2, 0)
    last = undefined
  }
  function ask(title, detail, action, mode, cancel = '取消') {
    clearInputs()
    request = mode
    $('#decision h2').textContent = title
    $('#decision p').textContent = detail
    $('#decision .exit').textContent = cancel
    $('#decision .exit').hidden = mode == null
    $('#confirm').textContent = action
    decision.showModal()
  }
  function restart(mode) {
    clearInputs()
    command(0, mode === 'cpu' ? 1 : 0)
    slow = false
    fine.setAttribute('aria-pressed', 'false')
  }
  $('#confirm').onclick = () => {
    decision.close()
    if (request) restart(request)
  }
  for (const button of document.querySelectorAll('.exit')) {
    button.onclick = () => button.closest('dialog').close()
  }
  for (const dialog of [decision, help]) dialog.onclose = () => {
    last = undefined
    document.activeElement.blur()
  }
  $('#help').onclick = () => { clearInputs(); help.showModal() }
  $('#reset').onclick = () => ask('重新开局？', '当前球局的进度将清空。', '重新开局', current.mode)
  for (const mode of ['cpu', 'pvp']) $('#' + mode).onclick = () => {
    if (mode === current.mode) return
    if (!current.shots && current.phase === 'ready' || current.phase === 'over') restart(mode)
    else ask('切换到' + $('#' + mode).textContent + '？', '切换模式将重新摆球。', '切换模式', mode)
  }
  const full = $('#fullscreen')
  full.hidden = !document.fullscreenEnabled
  full.onclick = () => (document.fullscreenElement ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()).catch(() => { full.hidden = true })
  document.addEventListener('fullscreenchange', () => icon(full, document.fullscreenElement ? 'shrink' : 'expand'))
  $('#view').onclick = () => command(1)
  fine.onclick = () => {
    slow = !slow
    fine.setAttribute('aria-pressed', slow)
    sendKeys()
  }
  power.oninput = () => command(3, Number(power.value) / 100)
  spin.ondblclick = $('#center').onclick = () => command(4, 0, 0)
  shoot.onclick = () => { clearInputs(); command(7) }
  function pick(e) {
    const rect = spin.getBoundingClientRect()
    command(4, ((e.clientX - rect.left) / rect.width - .5) / .38,
      (.5 - (e.clientY - rect.top) / rect.height) / .38)
  }
  spin.onpointerdown = e => {
    if (contact != null) return
    spin.setPointerCapture(e.pointerId)
    contact = e.pointerId
    pick(e)
  }
  spin.onpointermove = e => { if (contact === e.pointerId) pick(e) }
  spin.onlostpointercapture = () => { contact = null }
  scene.onpointerdown = e => {
    if (pointer || current.phase !== 'ready' || e.button !== 0) return
    scene.setPointerCapture(e.pointerId)
    pointer = {id: e.pointerId, x: e.clientX, y: e.clientY, moved: false}
  }
  scene.onpointermove = e => {
    if (pointer?.id !== e.pointerId) return
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y
    const top = current.view === 'top'
    if (top && !pointer.moved && Math.hypot(dx, dy) < 4) return
    pointer.moved = true
    pointer.x = e.clientX
    pointer.y = e.clientY
    const gain = slow || e.shiftKey ? .09 : top ? .35 : 1
    command(5, dx / Math.min(840, innerWidth) * 2.65 * gain, top ? 0 : -dy / innerHeight)
  }
  scene.onpointerup = e => {
    if (pointer?.id !== e.pointerId) return
    if (!pointer.moved && current.view === 'top') {
      command(6, 2 * e.clientX / innerWidth - 1, 1 - 2 * e.clientY / innerHeight)
    }
    pointer = null
  }
  scene.onlostpointercapture = () => { pointer = null }
  function sendKeys() { command(2, pressed | (slow && pressed ? 16 : 0)) }
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    if (e.code === 'KeyP' && !e.repeat && !help.open) {
      if (decision.open && request == null) decision.close()
      else if (!decision.open) ask('已暂停', '回来时从当前球位继续。', '继续游戏', null)
      return
    }
    if (paused()) return
    const key = keys[e.key]
    if (!key && !['Space', 'KeyV', 'KeyC'].includes(e.code)) return
    e.preventDefault()
    if (e.repeat) return
    unlock()
    if (key) { pressed |= key; sendKeys() }
    if (e.code === 'Space') shoot.click()
    if (e.code === 'KeyV') command(1)
    if (e.code === 'KeyC') command(4, 0, 0)
  })
  window.addEventListener('keyup', e => {
    if (keys[e.key]) { pressed &= ~keys[e.key]; sendKeys() }
  })
  window.addEventListener('blur', clearInputs)
  document.addEventListener('visibilitychange', clearInputs)

  function draw(now) {
    const dt = last == null || paused() ? 0 : (now - last) / 1000
    last = now
    if (!paused() || force) {
      const snapshot = engine.frame(dt, aspect, available, center, force)
      force = false
      if (snapshot) present(snapshot)
    }
    requestAnimationFrame(draw)
  }
  layout()
  draw(performance.now())
  $('#loading').hidden = true
}

openClub().catch(error => {
  $('#loading').textContent = '球桌加载失败。' + error.message
  console.error(error)
})
