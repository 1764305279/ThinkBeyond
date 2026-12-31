// Engine, tyre and UI effects are synthesized locally on the first user gesture.
function createSound() {
  let ctx, master, noise, previous
  let muted = false
  const engines = []
  const active = new Set()

  function unlock() {
    try {
      if (!ctx) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!Context) return
        ctx = new Context()
        master = ctx.createGain()
        master.gain.value = muted ? 0 : 0.65
        master.connect(ctx.destination)
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
        const samples = noise.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
    } catch {
      // Audio is optional on devices that deny access to an output.
      ctx = null
    }
  }

  function sweep(from, to, duration, level, output = master) {
    if (!ctx || muted) return
    const now = ctx.currentTime
    const source = ctx.createOscillator()
    const envelope = ctx.createGain()
    source.frequency.setValueAtTime(from, now)
    source.frequency.exponentialRampToValueAtTime(to, now + duration)
    envelope.gain.setValueAtTime(0, now)
    envelope.gain.linearRampToValueAtTime(level, now + 0.009)
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    source.connect(envelope).connect(output)
    active.add(envelope)
    source.onended = () => active.delete(envelope)
    source.start(now)
    source.stop(now + duration)
  }

  function engine(pan) {
    const bus = ctx.createGain()
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner()
      stereo.pan.value = pan
      bus.connect(stereo).connect(master)
    } else bus.connect(master)
    bus.gain.value = pan ? 0.65 : 1
    const motor = ctx.createOscillator()
    motor.type = 'sawtooth'
    const air = ctx.createBufferSource()
    air.buffer = noise
    air.loop = true

    function layer(source, type, q) {
      const filter = ctx.createBiquadFilter()
      filter.type = type
      filter.Q.value = q
      const volume = ctx.createGain()
      volume.gain.value = 0
      source.connect(filter).connect(volume).connect(bus)
      return (hz, gain) => {
        filter.frequency.setTargetAtTime(hz, ctx.currentTime, 0.05)
        volume.gain.setTargetAtTime(gain, ctx.currentTime, 0.035)
      }
    }
    const exhaust = layer(motor, 'lowpass', 0)
    const tyres = layer(air, 'bandpass', 4)
    const wind = layer(air, 'lowpass', 0)
    motor.start()
    air.start(0, pan > 0 ? 0.4 : 0)
    return {
      drive(car, last) {
        const speed = car.speed / 300
        const drift = Math.abs(car.drift)
        const boost = Math.min(1, car.boost * 4)
        // Brief pitch drops as the engine shifts up.
        const gear = Math.min(4, Math.floor(car.speed / 57))
        const rpm = 43 + car.model * 4 + 236 * speed - 29 * gear + 12 * boost
        motor.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.045)
        exhaust(210 + speed * 530, 0.036 + speed * 0.045)
        tyres(740 + speed * 680, drift * 0.28)
        wind(530 + boost * 1900, speed * 0.09 + boost * 0.15)
        if (last && car.hit > last.hit) sweep(153, 36, 0.21, 0.23, bus)
        if (last && car.boost > last.boost) sweep(160, 790, 0.37, 0.076, bus)
      },
      stop() {
        bus.gain.setTargetAtTime(0, ctx.currentTime, 0.009)
        motor.stop(ctx.currentTime + 0.065)
        air.stop(ctx.currentTime + 0.065)
      }
    }
  }

  function stop() {
    for (const motor of engines) motor.stop()
    engines.length = 0
    for (const {gain} of active) {
      const now = ctx.currentTime
      const level = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(level, now)
      gain.setTargetAtTime(0, now, 0.008)
    }
    active.clear()
    // Keep the last snapshot so resuming never repeats an impact or start signal.
  }

  function update(state, pvp) {
    const last = previous
    previous = state
    if (!ctx || muted || ctx.state === 'closed') return
    if (state.done) {
      if (!last?.done) {
        stop()
        if (pvp || state.won) sweep(415, 1560, 0.65, 0.19)
        else sweep(332, 150, 0.47, 0.16)
      }
      return
    }
    const count = Math.ceil(state.countdown)
    if (count !== Math.ceil(last?.countdown)) {
      if (count) sweep(615, 580, 0.18, 0.15)
      else if (last?.countdown) sweep(1040, 1210, 0.39, 0.18)
    }
    for (let i = 0; i < (pvp ? 2 : 1); i++) {
      engines[i] ??= engine(pvp ? (i ? 0.52 : -0.52) : 0)
      engines[i].drive(state.cars[i], last?.cars[i])
    }
  }
  return {
    unlock, update, stop,
    click() { sweep(890, 430, 0.072, 0.095) },
    mute(value) {
      muted = value
      if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.65, ctx.currentTime, 0.008)
      if (muted) stop()
    }
  }
}
