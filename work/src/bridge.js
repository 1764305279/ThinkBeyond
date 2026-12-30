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
    decodeWater: (text, old, forced) => call({op:'decodeWater', text,
      old:old?.mode==='water' ? old : null, forced:forced==='water'}),
    validate(cfg) {
      const op = cfg?.mode==='scene' ? 'validateScene' : cfg?.mode==='water' ? 'validateWater' : 'validate'
      return call({op, cfg}).error
    },
    newGame(cfg, seed) {
      const op = cfg?.mode==='scene' ? 'newScene' : cfg?.mode==='water' ? 'newWater' : 'newGame'
      const {id} = checked(op==='newGame' ? {op, cfg, seed:seed >>> 0} : {op, cfg})
      return {
        snapshot: () => checked({op: 'snapshot', id}),
        step: (dt, dx, dy, touch) => checked({op: 'step', id, dt, dx, dy, touch}),
        tap: (x, y) => checked({op: 'tap', id, x, y}),
        dig: (from, to) => checked({op:'dig', id, from, to}),
        nextLevel: () => checked({op:'nextLevel', id}),
        free: () => checked({op: 'free', id})
      }
    }
  })
}
const weft = createWeft('/*__WASM__*/')
