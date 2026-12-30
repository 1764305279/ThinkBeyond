const keysets=[
  ['KeyA','KeyD','KeyW','KeyS','KeyE','KeyQ'],
  ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Slash'],
  ['KeyJ','KeyL','KeyI','KeyK','KeyO','KeyU'],
  ['Numpad4','Numpad6','Numpad8','Numpad5','Numpad0','NumpadAdd']
]
const caps=[
  ['A','D','W','S','E','Q'],['←','→','↑','↓','↵','/'],
  ['J','L','I','K','O','U'],['4','6','8','5','0','+']
]
const commands=['left','right','up','down','act','next']
const jobs=['pilot','cart','service','repair']
const titles=['驾驶','餐车','送餐','维修']
const phases={ready:'待起飞',takeoff:'起飞',cruise:'巡航',blackout:'断电',approach:'进近',runway:'着陆',landed:'到达'}
const orders=['热咖啡','牛角包','手机充电','小毛毯']
const passengers=['熊先生','罗主任','周老板']
const chatter=[
  ['要热的，别洒了！','怎么还不来？我都快醒了。','飞机没电，咖啡总有吧？','再来个牛角包，压压惊。','这趟颠出了拿铁的口感。'],
  ['一杯咖啡，不加糖。','我等到时差都倒完了。','灯关了？我还没喝咖啡呢！','手机只剩 1% 了，先救它！','充满电，我给你写好评。'],
  ['咖啡。请用最大的杯子。','空中续杯，第一杯呢？','不用开灯，我摸黑也能喝。','再来条毯子，盖住我的恐惧。','下次我还坐第一排。']
]
function say(f) {
  const line=chatter[f.persona]
  if (f.order===0) return line[!f.power?2:f.wait>8?1:0]
  if (f.order!==null) return line[3]
  if (f.served===2) return line[4]
  return f.served===1?'这杯稳了。飞机呢？':'我先看看菜单。'
}

function createControls(active,togglePause) {
  const keys=new Set(), touches=new Map(), drags=new Map()
  const looks=keysets.map(()=>({x:0,y:0}))
  const pads=keysets.map(()=>({act:false,next:false}))
  let queue=keysets.map(()=>({}))
  function clear() {
    keys.clear()
    queue=keysets.map(()=>({}))
    touches.clear()
    drags.clear()
    for (const l of looks) l.x=l.y=0
  }
  function edge(id,cmd) {
    if (cmd==='act' || cmd==='next') queue[id][cmd]=true
    if (/^[0-3]$/.test(cmd)) queue[id].station=Number(cmd)
  }
  document.addEventListener('keydown',e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    if (e.code==='Escape' || e.code==='Space') {
      if (togglePause(e.repeat)) e.preventDefault()
      return
    }
    if(!active()) return
    if (/^Digit[1-4]$/.test(e.code)) {
      e.preventDefault()
      if(!e.repeat) edge(0,String(Number(e.code.slice(-1))-1))
      return
    }
    keysets.forEach((set,id)=>{
      const i=set.indexOf(e.code)
      if (i<0 || id>=active()) return
      e.preventDefault()
      if(!e.repeat && !keys.has(e.code)) edge(id,commands[i])
      keys.add(e.code)
    })
  })
  document.addEventListener('keyup',e=>keys.delete(e.code))
  function attach(pane,id) {
    pane.addEventListener('pointerdown',e=>{
      if (!active() || e.button!==0) return
      const cmd=e.target.closest('button')?.dataset.cmd
      pane.setPointerCapture(e.pointerId)
      if (cmd) {
        e.preventDefault()
        touches.set(e.pointerId,{id,cmd})
        edge(id,cmd)
      } else drags.set(e.pointerId,{id,x:e.clientX,y:e.clientY})
    })
    pane.addEventListener('click',e=>{
      const cmd=e.target.closest('button')?.dataset.cmd
      if (cmd && e.detail===0 && active()) edge(id,cmd)
    })
    pane.addEventListener('pointermove',e=>{
      const origin=drags.get(e.pointerId)
      if (!origin) return
      const bound=(v,m)=>Math.max(-m,Math.min(v,m))
      looks[id].x=bound((origin.x-e.clientX)*.005,.94)
      looks[id].y=bound((origin.y-e.clientY)*.005,.56)
    })
    const end=e=>{
      touches.delete(e.pointerId)
      drags.delete(e.pointerId)
    }
    for(const event of ['lostpointercapture','pointerup','pointercancel']) pane.addEventListener(event,end)
  }
  function read(n) {
    const controllers=Array.from(navigator.getGamepads?.()??[]).filter(Boolean)
    const result=[]
    for(let id=0;id<n;id++) {
      const pad=controllers[id]
      if(![...drags.values()].some(v=>v.id===id)){
        looks[id].x*=.79
        looks[id].y*=.79
      }
      const held=i=>keys.has(keysets[id][i]) ||
        [...touches.values()].some(v=>v.id===id && v.cmd===commands[i]) ||
        !!pad?.buttons[[14,15,12,13][i]]?.pressed
      const axis=i=>Math.sign(+held(i*2+1)-held(i*2) ||
        (Math.abs(pad?.axes[i])>.38?pad.axes[i]:0))
      const input={x:axis(0),y:axis(1),...queue[id]}
      for(const [button,name] of ['act','next'].entries()){
        const pressed=!!pad?.buttons[button]?.pressed
        if (pressed && !pads[id][name]) input[name]=true
        pads[id][name]=pressed
      }
      result.push(input)
      queue[id]={}
    }
    return result
  }
  return {attach,clear,read,looks}
}

// Tiny original cockpit and service effects. Audio is optional.
function flightSound() {
  let ctx,enabled=true
  function wake() {
    if (!enabled || !window.AudioContext) return
    ctx??=new AudioContext()
    if (ctx.state==='suspended') ctx.resume().catch(()=>{})
  }
  function beep(hz,length=.12,type='sine',end=hz,delay=0) {
    if(!ctx || !enabled) return
    const o=ctx.createOscillator(), v=ctx.createGain(), t=ctx.currentTime+delay
    o.type=type
    o.frequency.setValueAtTime(hz,t)
    o.frequency.exponentialRampToValueAtTime(end,t+length)
    v.gain.setValueAtTime(.001,t)
    v.gain.exponentialRampToValueAtTime(.11,t+.012)
    v.gain.exponentialRampToValueAtTime(.001,t+length)
    o.connect(v).connect(ctx.destination)
    o.start(t)
    o.stop(t+length)
  }
  function update(a,b) {
    if(a.phase==='ready' && a.phase!==b.phase) beep(83,.89,'triangle',320)
    if(a.power && !b.power || a.hp>b.hp) beep(211,.58,'sawtooth',32)
    if(!b.power && Math.floor(a.reserve/2)!==Math.floor(b.reserve/2)) beep(710,.14,'triangle',401)
    if(!a.power && b.power) beep(198,.47,'triangle',966)
    if(a.cart.brake!==b.cart.brake) beep(180,.086,'square',61)
    if(a.order!==b.order && b.order!==null) beep(1080,.31)
    if(a.served!==b.served || b.outcome==='won') {
      beep(760,.26)
      beep(1220,.42,'sine',1220,.128)
    }
    if(b.outcome==='lost') beep(270,.76,'triangle',46)
  }
  return {wake,update,toggle(){enabled=!enabled;wake();beep(630);return enabled}}
}
