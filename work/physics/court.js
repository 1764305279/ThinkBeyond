function courtView(engine, el, onShot) {
  const canvas = el('court')
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  let cfg, game, state, origin, handle, drag, aim, instruction
  const results = {won:'挑战成功', timeout:'时间到了', outOfStrokes:'杆数用完了'}

  function paint() {
    const {score, goal, shots, limit, seconds, paused, outcome, ready} = state
    const ended = outcome !== 'playing'
    const active = origin != null && !paused && !ended
    drawCourt(ctx, state, aim)
    el('time').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2,'0')
    el('score').textContent = score + ' / ' + goal
    el('shots').textContent = limit ? shots + ' / ' + limit : shots
    el('finish').hidden = !ended
    el('outcome').textContent = results[outcome] || ''
    el('result').textContent = '进球 ' + score + ' / ' + goal
    el('run').textContent = ended ? '再来一局' : active ? '暂停' : paused ? '继续' : '开始试玩'
    el('hint').textContent = ended ? '点击再来一局，重新挑战。' : paused ? '已暂停，点击继续。' :
      !ready ? '等待球停稳…' : instruction
    canvas.dataset.phase = ended ? outcome : paused ? 'paused' : active ? 'playing' : 'ready'
  }

  function cancelDrag() {
    const id = drag?.id
    drag = aim = null
    if (id != null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }

  function advance(delta) {
    cancelAnimationFrame(handle)
    const before = state.shots
    state = game.physicsFrame(performance.now() - origin, delta)
    if (state.shots !== before) onShot()
    if (state.paused || state.outcome !== 'playing') cancelDrag()
    else handle = requestAnimationFrame(() => advance(null))
    paint()
  }

  function start() {
    game.resume()
    origin = performance.now()
    advance(null)
  }

  function reset(next) {
    const fresh = engine.newGame(next)
    cancelAnimationFrame(handle)
    cancelDrag()
    game?.free()
    cfg = next
    game = fresh
    origin = null
    state = game.snapshot()
    const pool = cfg.preset === 'billiards'
    instruction = pool ? '在球桌上向目标拖动，松开击球。白球入袋不计分。' :
      '在球场上向右上方拖动，松开投篮。拖得越远，力度越大。'
    el('sport').textContent = (pool ? '台球' : '篮球') + '  /  预设 v' + cfg.version
    el('title').textContent = pool ? '清台挑战' : '落日投篮'
    el('scoreLabel').textContent = pool ? '入袋' : '进球'
    el('shotLabel').textContent = pool ? '杆数' : '出手'
    paint()
  }

  function pause() {
    if (origin == null || state.paused || state.outcome !== 'playing') return
    advance(null)
    cancelAnimationFrame(handle)
    cancelDrag()
    game.pause()
    state = game.snapshot()
    paint()
  }

  function toggle() {
    if (state.outcome !== 'playing') reset(cfg)
    if (origin == null || state.paused) start()
    else pause()
  }
  function restart() {
    reset(cfg)
    start()
  }

  el('run').onclick = toggle
  el('restart').onclick = restart
  const again = el('again')
  // A touch drag followed by a tap can end without a synthesized click.
  // Hiding the result on reset also makes any later click a no-op.
  again.onclick = () => { if (!el('finish').hidden) restart() }
  again.onpointerup = event => {
    if (event.pointerType === 'touch' && event.isPrimary &&
        document.elementFromPoint(event.clientX, event.clientY) === again) again.click()
  }
  window.addEventListener('blur', pause)
  window.addEventListener('resize', () => { cancelDrag(); if (state) paint() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  document.addEventListener('keydown', event => {
    if (state && event.code === 'Space' && !event.repeat && event.target === document.body) {
      event.preventDefault()
      toggle()
    }
  })

  function displacement(event) {
    const rect = canvas.getBoundingClientRect()
    return [(event.clientX - drag.x) * 800 / rect.width, (event.clientY - drag.y) * 450 / rect.height]
  }
  canvas.onpointerdown = event => {
    if (drag || event.button !== 0 || !event.isPrimary || !state.ready) return
    if (origin == null) start()
    drag = {x:event.clientX, y:event.clientY, id:event.pointerId}
    canvas.setPointerCapture(drag.id)
  }
  canvas.onpointermove = event => {
    if (drag?.id === event.pointerId) aim = game.physicsAim(displacement(event))
  }
  canvas.onpointerup = event => {
    if (drag?.id !== event.pointerId) return
    const delta = displacement(event)
    cancelDrag()
    advance(delta)
  }
  canvas.onpointercancel = canvas.onlostpointercapture = event => {
    if (drag?.id === event.pointerId) cancelDrag()
  }
  return {reset, pause}
}
