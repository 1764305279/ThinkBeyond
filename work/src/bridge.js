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
    capyAim: (x, y) => checked({op: 'capyAim', x, y}),
    newChick(hull, seed) {
      const {id} = checked({op: 'newChick', hull, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'chickSnapshot', id}),
        step: (dt, input = {}) => checked({op: 'chickStep', id, dt, input}),
        revive: () => checked({op: 'chickRevive', id}),
        free: () => checked({op: 'free', id})
      }
    },
    newStarfall(level) {
      const {id} = checked({op: 'newStarfall', level})
      return {
        snapshot: () => checked({op: 'starfallSnapshot', id}),
        step: (dt, input = {}) => checked({op: 'starfallStep', id, dt, input}),
        revive: () => checked({op: 'starfallRevive', id}),
        free: () => checked({op: 'free', id})
      }
    },
    newCapy(level) {
      const {id} = checked({op: 'newCapy', level})
      return {
        snapshot: () => checked({op: 'capySnapshot', id}),
        launch: (x, y) => checked({op: 'capyLaunch', id, x, y}),
        step: (dt, skill = false) => checked({op: 'capyStep', id, dt, skill}),
        free: () => checked({op: 'free', id})
      }
    },
    newOvertime(hero, seed) {
      const {id} = checked({op: 'newOvertime', hero, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'overtimeSnapshot', id}),
        step: (dt, input) => checked({op: 'overtimeStep', id, dt, input}),
        pick: perk => checked({op: 'overtimePick', id, perk}),
        free: () => checked({op: 'free', id})
      }
    },
    newFlight(players, seed) {
      const {id} = checked({op: 'newFlight', players, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'flightSnapshot', id}),
        step: (dt, controls) => checked({op: 'flightStep', id, dt, controls}),
        free: () => checked({op: 'free', id})
      }
    },
    newGame(cfg, seed) {
      const {id} = checked({op: 'newGame', cfg, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'snapshot', id}),
        step: (dt, dx, dy, touch) => checked({op: 'step', id, dt, dx, dy, touch}),
        platformStep: (dt, dx, jump, dx2 = 0, jump2 = false) =>
          checked({op: 'platformStep', id, dt, dx, jump, dx2, jump2}),
        tap: (x, y) => checked({op: 'tap', id, x, y}),
        free: () => checked({op: 'free', id})
      }
    }
  })
}
const weft = createWeft('/*__WASM__*/')
