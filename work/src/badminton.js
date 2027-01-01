// The court only translates platform input and presents snapshots from Rust.
const courtBindings = [
  {left:'KeyA', right:'KeyD', hit:'KeyF', smash:'KeyG'},
  {left:'ArrowLeft', right:'ArrowRight', hit:'KeyK', smash:'KeyL'}
]

function courtNames(c) {
  return c.players === 1 ? ['你', '电脑'] : ['左方', '右方']
}

function courtGuide(c) {
  const controls = matchMedia('(pointer: coarse)').matches
    ? '按住方向键跑位，轻点「击球」发球'
    : guide(c)
  return controls + '<br>跑向黄色三角，按住击球键自动回球。红叉表示球会出界。<br>向前打后场，后退吊网前。'
}

function courtScore(c) {
  const [left, right] = courtNames(c)
  return `<span class="matchScore"><span>${left}</span><b id="score">0 : 0</b><span>${right}</span></span>
    <span class="matchTarget">抢 ${c.target} 分</span><span id="rallyHint" role="status"></span>`
}

function courtPad(c) {
  const labels = {left:'向左', right:'向右', hit:'击球', smash:'扣杀'}
  const groups = courtBindings.slice(0, c.players).map((keys, side) => {
    const buttons = Object.entries(keys).map(([shot, code]) => {
      const key = code.replace('Key', '').replace('ArrowLeft', '←').replace('ArrowRight', '→')
      const face = shot === 'left' ? '←' : shot === 'right' ? '→' : labels[shot]
      const hint = face === key ? '' : `<kbd>${key}</kbd>`
      return `<button type="button" data-shot="${shot}" aria-label="${labels[shot]}">${face}${hint}</button>`
    })
    return `<div class="courtKeys" role="group" aria-label="${courtNames(c)[side]}" data-side="${side}">${buttons.join('')}</div>`
  })
  return `<div class="courtPad">${groups.join('')}</div>`
}

function mountCourt(board, c) {
  const names = courtNames(c)
  const reasons = {landed:'落地', net:'下网', out:'出界'}
  const score = board.querySelector('#score')
  const hint = board.querySelector('#rallyHint')
  const groups = board.querySelectorAll('.courtKeys')
  const keyboard = new Map()
  const held = new Map()
  // A quick tap can begin and end between two simulation ticks.
  const pressed = new Set()
  function press(id, button) {
    held.set(id, button)
    pressed.add(button)
    button.classList.add('pressed')
  }
  function release(id) {
    const button = held.get(id)
    held.delete(id)
    if (button && ![...held.values()].includes(button)) button.classList.remove('pressed')
  }
  const buttons = courtBindings.map((keys, side) => {
    const controls = {}
    for (const [shot, code] of Object.entries(keys)) {
      const button = groups[side % c.players].querySelector(`[data-shot=${shot}]`)
      keyboard.set(code, button)
      controls[shot] = button
    }
    return controls
  })
  for (const button of board.querySelectorAll('[data-shot]')) {
    button.onpointerdown = event => {
      if (event.button !== 0 || board.dataset.state !== 'run') return
      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      press(event.pointerId, button)
    }
    button.onlostpointercapture = button.onpointerup = button.onpointercancel = event => release(event.pointerId)
    button.oncontextmenu = event => event.preventDefault()
    button.onclick = event => {
      if (event.detail === 0) pressed.add(button) // Keyboard activation of a focused button.
    }
  }
  function read() {
    const active = new Set([...held.values(), ...pressed])
    pressed.clear()
    return buttons.map(({left, right, hit, smash}, side) => {
      if (side >= c.players) return {}
      return {dx:active.has(right) - active.has(left), hit:active.has(hit), smash:active.has(smash)}
    })
  }
  function refresh(state) {
    const {phase, server, rally, reason, canHit} = state
    if (board.dataset.phase !== phase) board.dataset.phase = phase
    groups.forEach((group, side) => {
      group.classList.toggle('ready', phase === 'rally' && canHit[side])
    })
    const points = state.score.join(' : ')
    if (score.textContent !== points) score.textContent = points
    let text
    if (phase === 'serve') {
      text = c.players === 1 && server === 1 ? '电脑发球' : `${names[server]}发球 · 按击球键`
    } else if (phase === 'rally') {
      text = `回合 ${rally} 拍`
    } else {
      text = `${reasons[reason]} · ${names[server]}得分`
    }
    if (hint.textContent !== text) hint.textContent = text
  }
  function result(state) {
    const winner = state.outcome === 'p1' ? names[0] : names[1]
    return `<h2>${winner}获胜！</h2><p>${state.score.join(' : ')} · ${reasons[state.reason]} · 最长回合 ${state.best} 拍</p>`
  }
  return {
    read, refresh, result,
    down(event) {
      if (!keyboard.has(event.code) || event.ctrlKey || event.altKey || event.metaKey) return
      event.preventDefault()
      if (!event.repeat) press(event.code, keyboard.get(event.code))
    },
    up(event) { release(event.code) },
    clear() {
      for (const id of held.keys()) release(id)
      pressed.clear()
    }
  }
}
