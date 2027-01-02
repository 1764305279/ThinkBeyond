import { check } from './cloud-protocol.mjs'

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
const sprites = new Set(['light', 'bad', 'gem', 'star', 'mail'])

function frameOf(body) {
  const frame = body.frame
  check(Array.isArray(frame) && frame.length > 0 && frame.length <= 2048 && frame[0]?.[0] === 'clear', 'INVALID_FRAME')
  for (const cmd of frame) {
    check(Array.isArray(cmd), 'INVALID_FRAME')
    const [kind, value, ...numbers] = cmd
    check(numbers.every(n => Number.isFinite(n) && Math.abs(n) <= 16384), 'INVALID_FRAME')
    if (kind === 'clear') check(cmd.length === 2 && /^#[\da-f]{6}$/i.test(value), 'INVALID_FRAME')
    else if (kind === 'text') {
      check(numbers.length === 2 && typeof value === 'string' && [...value].length <= 128, 'INVALID_FRAME')
    } else {
      check(kind === 'sprite' && sprites.has(value) && numbers.length === 4 &&
        numbers[2] > 0 && numbers[3] > 0, 'INVALID_FRAME')
    }
  }
  return frame
}

// The host only transfers a compiled, pinned Rust core. No package module,
// remote import, URL, account data or asset bytes are exposed to the session.
function bridge(module, manifestBytes) {
  check(WebAssembly.Module.imports(module).length === 0, 'UNTRUSTED_CORE')
  const api = new WebAssembly.Instance(module).exports
  check(api.tb_abi() === 1, 'ABI_UNSUPPORTED')
  const session = crypto.randomUUID()
  let seq = 0
  const view = (ptr, size) => {
    ptr >>>= 0
    const memory = api.memory.buffer
    check(memory.byteLength <= 256 * 65536 && ptr && ptr + size <= memory.byteLength, 'ABI_MEMORY')
    return new Uint8Array(memory, ptr, size)
  }
  const write = bytes => {
    check(bytes.byteLength > 0 && bytes.byteLength <= 65536, 'REQUEST_SIZE')
    view(api.tb_reserve(bytes.byteLength), bytes.byteLength).set(bytes)
    return bytes.byteLength
  }
  check(api.tb_bind_manifest(write(manifestBytes)) === 1, 'INVALID_MANIFEST')
  return {
    drop: () => api.tb_drop(),
    send(op, body = {}) {
      const data = encoder.encode(JSON.stringify({ v: 1, session, seq: ++seq, op, body }))
      const ptr = api.tb_call(write(data))
      const size = api.tb_len()
      check(size > 0 && size <= 262144, 'RESPONSE_SIZE')
      const result = JSON.parse(decoder.decode(view(ptr, size)))
      check(result.v === 1 && result.session === session && result.seq === seq, 'INVALID_SEQUENCE')
      check(result.ok === true, result.error?.code || 'ABI_ERROR')
      return result.body
    }
  }
}

let core, running = false, tick = 0, debt = 0, pending = []
function pause(reason) {
  pending = []
  running = false
  debt = 0
  return { ...core.send('pause', { reason }), paused: true }
}

function handle(op, body) {
  if (op === 'init') {
    check(!core, 'INVALID_STATE')
    const { module, manifestBytes, releaseId, manifestHash, seed, grants, assets } = body
    const { params, requires } = JSON.parse(decoder.decode(manifestBytes))
    const values = params.values
    const validator = bridge(module, manifestBytes)
    try {
      const checked = validator.send('validate', { values, schemaVersion: params.version })
      check(checked.valid, checked.issues[0]?.code || 'INVALID_VALUES')
    } finally { validator.drop() }
    core = bridge(module, manifestBytes)
    const initial = core.send('init', { releaseId, manifestHash, values, seed, simulation: requires.simulation,
      assets, grants, save: null })
    check(initial.ready, 'INIT_FAILED')
    return { tick, ready: true, frame: frameOf(initial) }
  }
  check(core, 'INVALID_STATE')
  if (op === 'start' || op === 'resume') {
    const result = core.send(op, op === 'start' ? {} : { reason: 'user' })
    check(result.tick === tick, 'INVALID_TICK')
    running = true
    return result
  }
  if (op === 'pause') return pause(body.reason)
  if (op === 'stop') {
    const result = core.send('stop', { reason: 'exit' })
    core.drop()
    core = null
    return result
  }
  check(op === 'display' && running, 'INVALID_STATE')
  const { elapsed, events } = body
  check(Number.isFinite(elapsed) && elapsed >= 0, 'INVALID_TIME')
  // Milliseconds * 60 keeps integral milliseconds exact even at the 500 ms boundary.
  debt += elapsed * 60
  if (debt > 30000) return pause('lag')
  check(Array.isArray(events) && events.length + pending.length <= 64, 'EVENT_LIMIT')
  pending.push(...events)
  let result = { tick, status: 'running' }
  for (let i = 0; i < 5 && debt >= 1000; i++) {
    debt -= 1000
    result = core.send('tick', { tick: ++tick, events: pending, replies: [] })
    pending = []
    check(result.tick === tick && ['running', 'won', 'lost', 'draw'].includes(result.status), 'INVALID_TICK')
    frameOf(result)
    check(result.effects.length === 0, 'CAP_DENIED')
    if (result.status !== 'running') {
      running = false
      break
    }
  }
  return result
}

self.onmessage = ({ data: { id, op, body } }) => {
  try { self.postMessage({ id, body: handle(op, body) }) }
  catch (error) {
    core?.drop()
    self.postMessage({ id, error: typeof error.code === 'string' ? error.code : 'WORKER_FAULT' })
    self.close()
  }
}
