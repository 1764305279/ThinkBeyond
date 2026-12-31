// Each viewport reads the same Rust snapshot. Only the two local drivers
// have touch input, and pointers are tracked independently for simultaneous keys.
function createHud(root, onPause) {
  const touches = new Map()
  const hasTouch = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches
  const icon = path => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`
  const bolt = icon('M13 1H19L13 10H20L6 24L10 14H4Z')
  const flag = icon('M3 2H5V22H3ZM6 3H22V15H6ZM6 3V7H10V3ZM14 3V7H18V3ZM10 7V11H14V7ZM18 7V11H22V7ZM6 11V15H10V11ZM14 11V15H18V11Z')
  const controls = hasTouch ? `
    <div class="race-steer">
      <button data-bit="4" aria-label="左转">${icon('M16 2L6 12L16 22L19 19L12 12L19 5Z')}</button>
      <button data-bit="8" aria-label="右转">${icon('M8 2L18 12L8 22L5 19L12 12L5 5Z')}</button>
    </div>
    <div class="race-pedals">
      <button data-bit="16">漂移</button><button data-bit="32">氮气</button>
      <button data-bit="2">刹车</button><button data-bit="1">油门</button>
    </div>` : ''
  let views = []

  function hold(pointer, button) {
    const old = touches.get(pointer)
    if (old === button) return
    touches.delete(pointer)
    if (old && !Array.from(touches.values()).includes(old)) old.classList.remove('held')
    if (button) {
      touches.set(pointer, button)
      button.classList.add('held')
    }
  }
  const clear = () => {
    for (const pointer of touches.keys()) hold(pointer, null)
  }
  root.addEventListener('pointerdown', event => {
    const button = event.target.closest('button[data-bit]')
    if (!button || event.button !== 0) return
    event.preventDefault()
    button.setPointerCapture(event.pointerId)
    hold(event.pointerId, button)
  })
  root.addEventListener('pointermove', event => {
    // Slide a thumb between the two arrows without dropping the accelerator.
    const button = touches.get(event.pointerId)
    if (!button?.closest('.race-steer')) return
    const next = document.elementFromPoint(event.clientX, event.clientY)?.closest('button[data-bit]')
    if (next?.parentElement === button.parentElement) hold(event.pointerId, next)
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    root.addEventListener(type, event => hold(event.pointerId, null))
  }
  root.addEventListener('contextmenu', event => event.preventDefault())

  function input(player) {
    let bits = 0
    for (const button of touches.values()) {
      if (views[player]?.element.contains(button)) bits |= Number(button.dataset.bit)
    }
    return bits
  }

  // Project the sampled route and the reported world positions into a common
  // top-down SVG. The driver stays above nearby dots on a crowded grid.
  function routeMap(points, driver) {
    const range = axis => {
      const values = points.map(p => p[axis])
      const low = Math.min(...values), high = Math.max(...values)
      return [(low + high) / 2, high - low]
    }
    const [cx, width] = range(0), [cz, height] = range(2)
    const scale = Math.min(112 / width, 82 / height)
    const xy = ([x, , z]) => `${((x - cx) * scale).toFixed(2)} ${((z - cz) * scale).toFixed(2)}`
    const path = 'M' + points.map(xy).join('L') + 'Z'
    const svg = `<svg class="race-map" viewBox="-70 -55 140 110" aria-label="赛道位置">
      <path d="${path}" fill="none" stroke="#081d49" stroke-width="9"/>
      <path d="${path}" fill="none" stroke="#f2fbff" stroke-width="4.5"/>
      <path transform="translate(${xy(points[0])})" stroke="#081d49" stroke-width="3" d="M-6 0H6"/>
      <g stroke="#081d49" stroke-width="1.8" stroke-linejoin="round">
        <path d="M0 -10L7 7L0 4L-7 7Z" fill="var(--driver)"/>
      </g>
    </svg>`
    function bind(element) {
      const arrow = element.querySelector('.race-map g path')
      const markers = []
      return cars => cars.forEach((car, i) => {
        if (i === driver) {
          arrow.setAttribute('transform', `translate(${xy(car.pos)}) rotate(${-car.yaw * 180 / Math.PI})`)
          return
        }
        if (!markers[i]) {
          const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
          dot.setAttribute('r', 4.7)
          dot.setAttribute('fill', cars.length === 2 ? (i ? '#58f4ff' : '#ecff45') : '#ff7557')
          arrow.before(dot)
          markers[i] = dot
        }
        markers[i].setAttribute('transform', `translate(${xy(car.pos)})`)
      })
    }
    return {svg, bind}
  }

  function viewport(stage, pvp, driver) {
    const map = routeMap(bundle.tracks[stage].points, driver)
    const element = document.createElement('div')
    element.className = 'race-view'
    element.dataset.player = driver
    element.innerHTML = `
      <div class="race-standings">
        <div class="race-place"><strong class="race-rank"></strong><span></span></div>
        <div class="race-info">
          <div>${pvp ? `<b>${driver + 1}P</b>` : ''}${flag}<span class="race-lap"></span></div>
          <time class="race-time"></time>
        </div>
      </div>
      ${map.svg}
      <div class="race-count" role="status" hidden></div>
      <div class="race-dash">
        <div><strong class="race-speed"></strong> KM/H</div>
        <div class="race-charge" aria-label="氮气">${bolt}<div><span></span></div></div>
      </div>
      ${controls}`
    root.append(element)
    const find = selector => element.querySelector(selector)
    const rank = find('.race-rank'), total = find('.race-place span'), lap = find('.race-lap')
    const timer = find('.race-time'), count = find('.race-count'), speed = find('.race-speed')
    const charge = find('.race-charge span'), updateMap = map.bind(element)
    function label(node, value) {
      if (node.textContent !== value) node.textContent = value
    }
    function update(snapshot) {
      const {cars, time, countdown, laps} = snapshot
      const car = cars[driver]
      label(rank, String(car.rank))
      label(total, '/ ' + cars.length)
      label(lap, `${car.lap} / ${laps}`)
      label(timer, clockText(time))
      label(speed, String(Math.round(car.speed)))
      const cue = countdown > 0 ? String(Math.ceil(countdown)) : time < 0.7 ? 'GO!' : ''
      if (count.textContent !== cue) {
        count.hidden = !cue
        count.replaceChildren()
        if (cue) {
          const text = document.createElement('span')
          text.textContent = cue
          count.append(text)
        }
      }
      charge.style.transform = `scaleX(${car.nitro})`
      element.classList.toggle('charged', car.nitro >= 1)
      element.classList.toggle('boosting', car.boost > 0)
      element.classList.toggle('impact', car.hit > 0)
      updateMap(cars)
    }
    return {element, update}
  }

  function start(stage, pvp) {
    clear()
    root.replaceChildren()
    root.classList.toggle('race-split', pvp)
    root.classList.toggle('race-touch', hasTouch)
    views = [viewport(stage, pvp, 0)]
    if (pvp) views.push(viewport(stage, pvp, 1))
    const pause = document.createElement('button')
    pause.className = 'race-pause'
    pause.setAttribute('aria-label', '暂停')
    pause.innerHTML = icon('M5 4H10V20H5ZM14 4H19V20H14Z')
    pause.addEventListener('click', () => onPause())
    root.append(pause)
  }
  return {start, input, clear, update(snapshot) { for (const view of views) view.update(snapshot) }}
}
