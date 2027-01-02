import { check, features } from './cloud-protocol.mjs'
import { install, loadCore, progress, resolveGame } from './cloud-source.js'

const failures = new Map()
function remember(hash, value) {
  failures.set(hash, value)
  try { sessionStorage.setItem('tb-fault-' + hash, String(value)) } catch {}
}
function count(hash) {
  try { return Number(sessionStorage.getItem('tb-fault-' + hash)) || 0 }
  catch { return failures.get(hash) || 0 }
}

function openWorker(signal, failed) {
  // Include the trusted module in the frozen build. Network I/O must not
  // consume the 250 ms execution watchdog.
  const url = URL.createObjectURL(new Blob([/*__WORKER__*/, "\nself.postMessage('loaded')"], { type: 'text/javascript' }))
  let worker
  // A classic, import-free worker also works with opaque file:// origins.
  try { worker = new Worker(url, { name: 'ThinkBeyond ABI 1' }) }
  catch (error) { URL.revokeObjectURL(url); throw error }
  const pending = new Map()
  // Wait for the browser to load the trusted script before dispatching any
  // ABI operation. Each request, including init, has a 250 ms budget.
  const loaded = Promise.withResolvers()
  const startup = setTimeout(() => failed(new Error('WORKER_LOAD_TIMEOUT')), 15000)
  let seq = 0, timer
  function watchdog() {
    clearTimeout(timer)
    if (!signal.aborted && pending.size && !document.hidden) {
      timer = setTimeout(() => failed(new Error('WORKER_TIMEOUT')), 250)
    }
  }
  document.addEventListener('visibilitychange', watchdog, { signal })
  worker.onmessage = ({ data }) => {
    if (data === 'loaded') {
      URL.revokeObjectURL(url)
      clearTimeout(startup)
      loaded.resolve()
      return
    }
    const task = pending.get(data.id)
    if (!task) return
    pending.delete(data.id)
    watchdog()
    if (data.error) task.reject(new Error(data.error))
    else task.resolve(data.body)
  }
  worker.onerror = () => failed(new Error('WORKER_FAULT'))
  worker.onmessageerror = () => failed(new Error('WORKER_MESSAGE'))
  signal.addEventListener('abort', () => {
    URL.revokeObjectURL(url)
    clearTimeout(startup)
    loaded.reject(signal.reason)
    clearTimeout(timer)
    worker.terminate()
    for (const task of pending.values()) task.reject(signal.reason)
    pending.clear()
  }, { once: true })
  return (op, body = {}) => loaded.promise.then(() => new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const id = ++seq
    pending.set(id, { resolve, reject })
    worker.postMessage({ id, op, body })
    if (pending.size === 1) watchdog()
  }))
}

export class CloudLoader {
  constructor(onState, render) {
    this.onState = onState
    this.render = render
    this.state = 'Idle'
    this.generation = 0
  }

  change(state, detail = {}) {
    this.state = state
    this.onState(state, detail)
  }

  release() {
    this.controller?.abort()
    this.cover?.close()
    this.cover = this.send = this.info = this.controller = null
    this.events = []
    this.busy = false
    this.changing = false
    this.pausePending = false
  }

  dispose() {
    ++this.generation
    if (this.controller) {
      if (['Resolving', 'Fetching', 'Verifying', 'Instantiating'].includes(this.state)) this.change('Cancelled')
      else this.change('Stopping')
      this.release()
    }
    if (this.state !== 'Idle') {
      this.change('Disposed')
      this.change('Idle')
    }
  }

  fail(error, generation) {
    if (generation !== this.generation || !this.controller) return
    const phase = this.state
    const { manifestHash, packageVersion } = this.info || {}
    const code = error.name === 'QuotaExceededError' ? 'STORAGE_FULL' :
      /^[A-Z][A-Z0-9_]+$/.test(error.code || error.message) ? error.code || error.message : 'LOAD_FAILED'
    if (manifestHash && !['RETRY_PAUSED', 'OFFLINE', 'OFFLINE_NOT_INSTALLED', 'STORAGE_FULL'].includes(code)) {
      remember(manifestHash, count(manifestHash) + 1)
    }
    ++this.generation
    this.release()
    this.change('Failed', { code, phase, packageVersion, required: error.required })
  }

  async prepare(id, { manual = false } = {}) {
    this.dispose()
    const generation = this.generation
    this.controller = new AbortController()
    const { signal } = this.controller
    this.change('Resolving')
    try {
      const resolved = await resolveGame(id, signal)
      signal.throwIfAborted()
      const { info } = resolved
      this.info = info
      check(manual || count(info.manifestHash) < 3, 'RETRY_PAUSED')
      this.change('Fetching', { ...info, offline: resolved.offline })
      const installed = await install(resolved, signal, () => {
        signal.throwIfAborted()
        this.change('Verifying')
      })
      if (signal.aborted) { installed.cover.close(); return }
      this.cover = installed.cover
      this.change('Instantiating')
      const [module, last] = await Promise.all([loadCore(signal), progress(info)])
      signal.throwIfAborted()
      this.send = openWorker(signal, error => this.fail(error, generation))
      const initial = await this.send('init', {
        module, manifestBytes: installed.manifestBytes, releaseId: id, manifestHash: info.manifestHash,
        seed: crypto.getRandomValues(new Uint32Array(1))[0], assets: installed.assets,
        grants: info.requires.features.filter(f => features.includes(f))
      })
      signal.throwIfAborted()
      check(initial.ready && initial.tick === 0 && initial.frame.length, 'INVALID_FRAME')
      this.events = []
      this.order = 0
      this.render(initial, this.cover)
      this.change('Ready', { manifest: installed.manifest, last })
    } catch (error) { this.fail(error, generation) }
  }

  async command(op) {
    if (!({ start: 'Ready', resume: 'Paused', pause: 'Running' }[op] === this.state) || this.changing) return
    // A display already in flight may itself pause or finish the Rust session.
    if (op === 'pause' && this.busy) { this.pausePending = true; return }
    const generation = this.generation
    this.changing = true
    this.events = []
    try {
      const reply = await this.send(op, { reason: 'user' })
      if (generation !== this.generation || this.state === 'Finished') return
      this.last = performance.now()
      this.change(op === 'pause' ? 'Paused' : 'Running', reply)
      if (document.hidden && op !== 'pause') queueMicrotask(() => {
        if (generation === this.generation) this.command('pause')
      })
    } catch (error) { this.fail(error, generation) }
    finally { if (generation === this.generation) this.changing = false }
  }

  pointer(id, x, y) {
    if (this.state !== 'Running' || this.changing || x < 0 || x > 960 || y < 0 || y > 540) return
    if (this.events.length >= 64) return
    const contacts = new Set(this.events.map(p => p.id))
    if (contacts.size >= 4 && !contacts.has(id)) return
    const sub = Math.min(65535, Math.floor(Math.max(0, performance.now() - this.last) * 60 * 65536 / 1000))
    this.events.push({ type: 'pointer.down', player: 1, id: id >>> 0, x, y, sub, order: this.order++ })
  }

  async display(now) {
    if (this.state !== 'Running' || this.busy || this.changing || now < this.last) return
    const generation = this.generation
    this.busy = true
    try {
      const elapsed = now - this.last
      this.last = now
      const result = await this.send('display', { elapsed, events: this.events.splice(0) })
      if (generation !== this.generation) return
      if (result.paused) {
        this.events = []
        this.change('Paused')
        return
      }
      if (result.frame) this.render(result, this.cover)
      if (result.status !== 'running') {
        const { tick, status } = result
        remember(this.info.manifestHash, 0)
        this.change('Finished', { status, tick })
        await Promise.all([this.send('stop'), progress(this.info, { tick, status }).catch(() => {})])
        if (generation === this.generation) this.release()
      }
    } catch (error) { this.fail(error, generation) }
    finally {
      if (generation === this.generation) {
        this.busy = false
        if (this.pausePending) {
          this.pausePending = false
          if (this.state === 'Running') this.command('pause')
        }
      }
    }
  }
}
