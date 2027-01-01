// 《云上花信》 • original 32-bar loop in E minor, 128 BPM. All voices are
// synthesized locally. Keep this function self-contained for the offline worker.
export function renderScore() {
  const rate = 32000, beat = rate * 60 / 128, length = 128 * beat
  const chords = {
    e:[40,55,59,64,66], c:[36,55,59,64,67], d:[38,54,57,62,66],
    g:[43,55,59,62,69], a:[33,55,60,64,69], b:[35,54,57,63,66],
    f:[42,54,57,60,64], m:[35,54,59,62,66]
  }
  const chart = 'ecdgacfbcdmecdbegdecafbbcdmeacbe'
  // Eighth notes, dash sustains, dot rests. & is the raised seventh.
  const scale = {b:71,c:72,d:74,'&':75,e:76,f:78,g:79,a:81,B:83,C:84,D:86,E:88}
  const tune = [
    '..be-fg-', 'e--dbe--', 'a-f--def', 'g---.fed',
    'c-e-a--g', 'e-g-B--a', 'a-f-edc-', 'b--&-f--',
    'g--edegB', 'a--fafed', 'f--db-de', 'g---e--.',
    'g--ag-e-', 'a-f-de--', 'f-&-b&f-', 'e-----..',
    'B--agBd-', 'a---f-ga', 'B--a-gfe', 'g---e--.',
    'C-B-a-ec', 'e--af-ed', '&-f-B--a', 'f-&-b---',
    'g--e-gBC', 'D--a-fga', 'B--ag-fe', 'g-e-b-de',
    'a--ge-cd', 'e-g-B--a', 'f--&b-&f', 'e-----..'
  ]
  const tau = 2 * Math.PI, {sin, exp, tanh, round, min} = Math
  function arrange(night) {
    const channels = [new Float32Array(length), new Float32Array(length)]
    let seed = 37031
    function random() {
      seed = Math.imul(1664525, seed) + 1013904223 | 0
      return seed / 2147483648
    }
    // Cache the voice samples. Continue all releases across the loop boundary.
    const voices = new Map()
    function note(voice, key, at, duration, amp, pan = 0) {
      const id = [voice, key, duration].join('/')
      const start = round(at * beat)
      let wave = voices.get(id)
      if (!wave) {
        const hz = 440 * 2 ** ((key - 69) / 12)
        const end = duration * beat / rate
        const release = [.15,.24,.25,.76,1.1,.1,.04,.04][voice]
        const attack = [.035,.003,.012,.25,.004,.003,.001,.002][voice]
        wave = new Float32Array(round(rate * (end + release)))
        let prev = 0
        for (let i = 0; i < wave.length; i++) {
          const t = i / rate, x = tau * hz * t
          const envelope = min(1,t/attack) * min(1,(wave.length-i)/(release*rate)) ** 2
          let v
          switch (voice) {
            case 0: { // reed, slow vibrato and a soft tongued attack
              const y = x + .27*sin(t*32)*min(1,3*t) + .55*exp(-t*72)
              v = (.81*sin(y)+.27*sin(2*y)+.13*sin(3*y)+.07*sin(4*y))* (.74+.26*exp(-4*t))
              break
            }
            case 1: // plucked strings
              v = exp(-5*t)*(sin(x)+.47*sin(2.003*x)+.26*sin(3.01*x)*exp(-9*t))
              break
            case 2: v = sin(x)+.24*sin(2*x)+.09*sin(3*x); break
            case 3: v = .54*sin(x)+.32*sin(.997*x)+.24*sin(1.002*x)+.15*sin(2*x); break
            case 4: // struck bell, inharmonic partials decay before the fundamental
              v = exp(-2.9*t)*(sin(x)+exp(-6*t)*(.44*sin(2.006*x)+.22*sin(3.98*x)))
              break
            case 5: v = sin(320*t+12*(1-exp(-39*t)))*exp(-11*t); break
            case 6: case 7: {
              const n = random()
              v = voice === 6 ? (n-prev)*exp(-35*t) : (.7*n+.37*sin(1170*t))*exp(-18*t)
              prev = n
              break
            }
          }
          wave[i] = v * envelope
        }
        voices.set(id, wave)
      }
      const l = amp*Math.sqrt(1-pan), r = amp*Math.sqrt(1+pan)
      for (let i = 0; i < wave.length; i++) {
        const j = (start + i) % length
        channels[0][j] += l * wave[i]
        channels[1][j] += r * wave[i]
      }
    }
    for (const [bar, melody] of tune.entries()) {
      const chord = chords[chart[bar]], t = 4 * bar
      const lift = bar >= 8 && bar < 16 || bar >= 24
      for (let i = 0; i < melody.length; i++) {
        const key = scale[melody[i]]
        if (!key) continue
        let n = 1
        while (melody[i+n] === '-') n++
        const start = t+i/2, duration = n*.46, accent = i%2 ? .86 : 1
        note(night ? 4 : 0, key, start, duration, accent*(night ? .24 : .17), -.08)
        if (night || lift) note(night ? 3 : 1, key-12, start, duration, night ? .073 : .055, .28)
      }
      for (let i=1; i<=3; i++) note(3,chord[i],t,3.86,night ? .059 : .043,(i-2)*.63)
      note(2,chord[0],t,night ? 3.48 : 1.63,night ? .074 : .112)
      if (!night) {
        note(2,chord[0]+7,t+2,.8,.094)
        note(2,chord[0]+12,t+3.5,.37,.072)
      }
      for (const [i,tone] of [1,2,3,4,2,3,4,3].entries()) {
        if (night && i%2) continue
        note(night ? 4 : 1,chord[tone]+(lift && i===6 ? 12 : 0),t+i/2,.72,
          night ? .074 : i%2 ? .081 : .065, i%3===0 ? -.57 : .46)
        if (!night && bar>=4) {
          note(6,0,t+i/2,.11,i%2 ? .036 : .014,.23)
          if (i===0 || i===4 || (lift && i===7)) note(5,0,t+i/2,.45,.19)
          if (i===2 || i===6) note(7,0,t+i/2,.24,.083,-.19)
        }
      }
    }
    const wet = channels.map(() => new Float32Array(length))
    for (const [delay,gain] of [[.068,.13],[.113,.1],[.75,.18],[1.5,.082],[2.25,.04]]) {
      const samples = round(delay*beat)
      for (let k=0; k<2; k++) {
        const source = channels[1-k]
        for (let i=0; i<length; i++) wet[k][(i+samples)%length] += source[i]*gain
      }
    }
    for (let k=0; k<2; k++) {
      for (let i=0; i<length; i++) channels[k][i] = .92*tanh((channels[k][i]+wet[k][i])*(night?1.53:1.32))
    }
    return channels
  }
  return {rate, tracks:[arrange(false),arrange(true)]}
}

// Build under file:// too. A transferred buffer avoids copying the PCM through
// structured clone. No worker or AudioContext is created until the user plays.
export function prepareScore() {
  const script = 'const s=('+renderScore.toString()+')();self.postMessage(s,s.tracks.flat().map(x=>x.buffer))'
  const url = URL.createObjectURL(new Blob([script], {type:'text/javascript'}))
  return new Promise((resolve, reject) => {
    const worker = new Worker(url)
    worker.onmessage = e => { worker.terminate(); resolve(e.data) }
    worker.onerror = () => { worker.terminate(); reject(Error('无法合成内置曲')) }
  }).finally(() => URL.revokeObjectURL(url))
}
