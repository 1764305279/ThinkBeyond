// Rust owns the buffers. Reacquire memory.buffer after every call that may grow it.
function createWeft(base64) {
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
  const encoder = new TextEncoder(), decoder = new TextDecoder()
  function call(request) {
    const data = encoder.encode(JSON.stringify(request))
    const start = wasm.prepare(data.length)
    if (!start) return {error: '输入过长，请缩短描述。'}
    new Uint8Array(wasm.memory.buffer, start, data.length).set(data)
    const ptr = wasm.dispatch(), size = wasm.response_len()
    return JSON.parse(decoder.decode(new Uint8Array(wasm.memory.buffer, ptr, size)))
  }
  function checked(request) {
    const reply = call(request)
    if (reply?.error) throw new Error(reply.error)
    return reply
  }
  return Object.freeze({
    defaults: () => checked({op: 'defaults'}),
    decode: (text, old, forced) => call({op: 'decode', text, old, forced: forced || null}),
    validate: cfg => call({op: 'validate', cfg}).error,
    normalizeEffects: (effects, resolve = false) => checked({op:'normalizeEffects', effects, resolve}),
    previewEffects(effects, event, reducedMotion = false) {
      const {id} = checked({op:'previewEffects', effects, event, reducedMotion})
      return {
        frame: dt => checked({op:'previewFrame', id, dt}),
        free: () => checked({op:'free', id})
      }
    },
    newGame(cfg, seed, {effects, reducedMotion = false} = {}) {
      const {id} = checked({op: 'newGame', cfg, seed: seed >>> 0, effects, reducedMotion})
      return {
        snapshot: () => checked({op: 'snapshot', id}),
        settle: dt => checked({op: 'settle', id, dt}),
        step: (dt, dx, dy, touch) => checked({op: 'step', id, dt, dx, dy, touch}),
        tap: (x, y) => checked({op: 'tap', id, x, y}),
        free: () => checked({op: 'free', id})
      }
    }
  })
}
const weft = createWeft('/*__WASM__*/')
