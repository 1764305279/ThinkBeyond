// All sounds are synthesized locally, including the wind and edge noise.
function skiAudio() {
  let audio,master,wind,cut,enabled=true
  function unlock() {
    if (!window.AudioContext || !enabled) return
    if (!audio) {
      audio=new AudioContext()
      master=audio.createGain()
      master.gain.value=.42
      master.connect(audio.destination)
      const noise=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate)
      const data=noise.getChannelData(0)
      for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1
      const source=audio.createBufferSource()
      source.buffer=noise;source.loop=true
      cut=audio.createBiquadFilter()
      cut.type='lowpass';cut.frequency.value=500
      wind=audio.createGain();wind.gain.value=0
      source.connect(cut).connect(wind).connect(master)
      source.start()
    }
    if (audio.state==='suspended') audio.resume().catch(()=>{})
  }
  function chord(notes,delay=.07) {
    if (!enabled||!audio) return
    notes.forEach((note,i)=>{
      const start=audio.currentTime+i*delay
      const osc=audio.createOscillator(),env=audio.createGain()
      osc.type=note<140?'triangle':'sine'
      osc.frequency.setValueAtTime(note,start)
      env.gain.setValueAtTime(.0001,start)
      env.gain.exponentialRampToValueAtTime(.35,start+.012)
      env.gain.exponentialRampToValueAtTime(.0001,start+.64)
      osc.connect(env).connect(master)
      osc.start(start);osc.stop(start+.65)
    })
  }
  function mix(s) {
    if(!wind) return
    wind.gain.setTargetAtTime(s?.speed ? .055+s.speed*.003+Math.max(0,50-s.lead)*.008+s.stun*.76:0,audio.currentTime,.08)
    if(s) cut.frequency.setTargetAtTime(245+s.speed*14+Math.abs(s.vx)*64+s.bridge*220,audio.currentTime,.09)
  }
  function mute(value) {
    enabled=!value
    if(master) master.gain.setTargetAtTime(value?0:.42,audio.currentTime,.02)
  }
  return {unlock,chord,mix,mute}
}
