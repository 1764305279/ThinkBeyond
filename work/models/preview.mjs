// Three.js builds the GLB. The only data sent to the previewer is the verified
// binary, then a camera pose or a pointer position for each interaction.
export function createRenderer(module) {
  const wasm = new WebAssembly.Instance(module).exports
  function fail() {
    const bytes = new Uint8Array(wasm.memory.buffer, wasm.model_error(), wasm.model_error_len())
    throw new Error(new TextDecoder().decode(bytes))
  }
  return {
    load({buffer, ids}) {
      const address = wasm.model_prepare(buffer.byteLength)
      if (!address) fail()
      new Uint8Array(wasm.memory.buffer, address, buffer.byteLength).set(new Uint8Array(buffer))
      const count = wasm.model_load()
      if (!count) fail()
      if (count !== ids.length) throw new Error('模型物件数量不匹配。')
    },
    draw(canvas, {yaw, pitch, zoom}, selected = 0) {
      const {width, height} = canvas
      const address = wasm.model_render(width, height, yaw, pitch, zoom, selected)
      if (!address) fail()
      const pixels = new Uint8ClampedArray(wasm.memory.buffer, address, width * height * 4)
      canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0)
    },
    pick: wasm.model_pick,
    delta: (x, y) => [wasm.model_delta_x(x, y), wasm.model_delta_z(x, y)],
    clear: wasm.model_clear
  }
}

const cameras = {
  character: {yaw: .3, pitch: .12, zoom: 1.02},
  scene: {yaw: .51, pitch: .53, zoom: 1.19}
}
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))

export function viewport(root, module, select, move, warn) {
  const canvas = root.querySelector('[data-preview]')
  const zoomLabel = root.querySelector('[data-zoom]')
  const renderer = createRenderer(module)
  let kind, view, ids = [], selected, drag, frame

  function draw() {
    frame = 0
    if (!ids.length) return
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    let ratio = Math.min(devicePixelRatio, 2, 1600 / Math.max(w, h))
    zoomLabel.textContent = Math.round(view.zoom / cameras[kind].zoom * 100) + '%'
    // Overlapping meshes can exceed the Rust raster budget at high zoom.
    // Reduce only the preview resolution, preserving the verified GLB.
    for (;;) {
      const width = Math.max(1, Math.round(w * ratio))
      const height = Math.max(1, Math.round(h * ratio))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      try {
        return renderer.draw(canvas, view, ids.indexOf(selected) + 1)
      } catch (error) {
        if (error.message !== '模型投影过于复杂' || Math.max(width, height) <= 96) throw error
        ratio = Math.min(ratio / 2, 384 / Math.max(w, h))
      }
    }
  }
  function redraw() {
    if (!frame) frame = requestAnimationFrame(() => {
      try { draw() } catch (error) { warn(error.message) }
    })
  }
  const observer = new ResizeObserver(redraw)
  observer.observe(canvas)

  function orient(action) {
    if (action === 'resetView') view = {...cameras[kind]}
    if (action === 'front' || action === 'back') {
      view.yaw = action === 'front' ? 0 : Math.PI
      view.pitch = kind === 'scene' ? .42 : 0
    }
    if (action === 'top') Object.assign(view, {yaw: 0, pitch: Math.PI / 2, zoom: 1})
    if (action === 'closer' || action === 'farther') {
      const base = cameras[kind].zoom
      view.zoom = clamp(view.zoom + (action === 'closer' ? .1 : -.1) * base, .5 * base, 2 * base)
    }
    redraw()
  }
  canvas.addEventListener('wheel', event => {
    if (event.ctrlKey) return
    event.preventDefault()
    orient(event.deltaY < 0 ? 'closer' : 'farther')
  }, {passive: false})
  canvas.onpointerdown = event => {
    if (event.button !== 0 || drag || !ids.length) return
    const rect = canvas.getBoundingClientRect()
    const sx = canvas.width / rect.width, sy = canvas.height / rect.height
    let object
    if (kind === 'scene') {
      const index = renderer.pick((event.clientX - rect.left) * sx, (event.clientY - rect.top) * sy)
      if (index > 1) object = select(ids[index - 1])
    }
    drag = {pointer: event.pointerId, x: event.clientX, y: event.clientY, object, ...view}
    canvas.setPointerCapture(event.pointerId)
  }
  canvas.onpointermove = event => {
    if (drag?.pointer !== event.pointerId) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (drag.object) {
      const rect = canvas.getBoundingClientRect()
      const [x, z] = renderer.delta(dx * canvas.width / rect.width, dy * canvas.height / rect.height)
      move(drag.object.x + x, drag.object.z + z, drag)
    } else {
      view.yaw = drag.yaw - dx * .012
      view.pitch = clamp(drag.pitch + dy * .009, kind === 'scene' ? .15 : -.8, Math.PI / 2)
      redraw()
    }
  }
  canvas.onlostpointercapture = event => {
    if (drag?.pointer === event.pointerId) drag = null
  }
  return {
    orient,
    switchTo(next) {
      kind = next
      drag = null
      ids = []
      renderer.clear()
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height)
      orient('resetView')
    },
    display(model, id) {
      renderer.load(model)
      ids = model.ids
      selected = id
      cancelAnimationFrame(frame)
      draw()
    },
    highlight(id) {
      selected = id
      redraw()
    },
    destroy() {
      observer.disconnect()
      cancelAnimationFrame(frame)
      renderer.clear()
    }
  }
}
