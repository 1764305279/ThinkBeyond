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
  function graphics(id) {
    return {
      load(key, data) {
        const start = wasm.prepare_model(data.length)
        if (!start) throw new Error('资源 '+key.id+' 缺失或超过 1 MiB。')
        new Uint8Array(wasm.memory.buffer, start, data.length).set(data)
        checked({op:'loadModel',id,key})
      },
      // Valid until the next call into WASM. Present immediately.
      pixels(width,height,yaw=0) {
        checked({op:'draw',id,width,height,yaw})
        const start=wasm.pixels()
        return new Uint8ClampedArray(wasm.memory.buffer,start,width*height*4)
      },
      free: () => checked({op:'free', id})
    }
  }
  return Object.freeze({
    view: model => graphics(checked({op:'newView',cfg:{version:1,model}}).id),
    defaults: () => checked({op: 'defaults'}),
    decode: (text, old, forced) => call({op: 'decode', text, old, forced: forced || null}),
    validate: cfg => call({op: cfg?.mode==='scene'?'validateScene':'validate', cfg}).error,
    newGame(cfg, seed) {
      const {id} = checked(cfg?.mode==='scene' ? {op:'newScene',cfg} : {op: 'newGame', cfg, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'snapshot', id}),
        step: (dt, dx, dy, touch) => checked({op: 'step', id, dt, dx, dy, touch}),
        tap: (x, y) => checked({op: 'tap', id, x, y}),
        free: () => checked({op: 'free', id})
      }
    }
  })
}
const weft = createWeft('/*__WASM__*/')
