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
  function specRequest(op, cfg, seed) {
    if (cfg?.mode === 'scene') return {op: op + 'Scene', cfg}
    if (cfg?.mode === 'duel') return {op: op + 'Duel', cfg}
    if (cfg?.mode === 'badminton') return {op: op + 'Badminton', cfg}
    if (op === 'new') return {op: 'newGame', cfg, seed: seed >>> 0}
    return {op, cfg}
  }
  return Object.freeze({
    defaults: () => checked({op: 'defaults'}),
    decode: (text, old, forced) => call({op: 'decode', text, old, forced: forced || null}),
    decodeDuel: (text, old) => call({op: 'decodeDuel', text, old}),
    decodeBadminton: (text, old) => call({op: 'decodeBadminton', text, old}),
    validate: cfg => call(specRequest('validate', cfg)).error,
    newGame(cfg, seed) {
      const {id} = checked(specRequest('new', cfg, seed))
      return {
        snapshot: () => checked({op: 'snapshot', id}),
        step: (dt, dx, dy, touch) => checked({op: 'step', id, dt, dx, dy, touch}),
        duel: inputs => checked({op: 'duel', id, inputs}),
        badminton: inputs => checked({op: 'badminton', id, inputs}),
        tap: (x, y) => checked({op: 'tap', id, x, y}),
        free: () => checked({op: 'free', id})
      }
    }
  })
}
const weft = createWeft('/*__WASM__*/')
