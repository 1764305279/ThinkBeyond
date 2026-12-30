const $=selector=>document.querySelector(selector)
const canvas=$('#world'), home=$('#home'), game=$('#game'), sheet=$('#sheet'), paper=$('#paper')
const sound=flightSound()
let size=1, mode='menu', last=0, loopTime=0, session, state, panes, draw, dirty=true
let guideFrom='menu', touchdown=0, finalHeight=0
const controls=createControls(()=>mode==='play'?size:0,repeat=>{
  if(mode!=='play' && mode!=='pause') return false
  if(!repeat) mode==='play'?pause():resume()
  return true
})

function release() {
  session?.free()
  session=null
  controls.clear()
}

function resetFrame() {
  last=0
  dirty=true
}

function menu() {
  release()
  sheet.close()
  mode='menu'
  document.body.classList.remove('onboard')
  home.hidden=false
  game.hidden=true
  $('#strip').hidden=true
  $('#stop').hidden=true
  const preview=weft.newFlight(1,0)
  state=preview.snapshot()
  preview.free()
  panes=null
  game.replaceChildren()
  resetFrame()
}

function begin() {
  release()
  sound.wake()
  sheet.close()
  home.hidden=true
  game.hidden=false
  $('#strip').hidden=false
  $('#stop').hidden=false
  document.body.classList.add('onboard')
  mode='play'
  session=weft.newFlight(size,Math.floor(Math.random()*4294967296))
  state=session.snapshot()
  game.dataset.size=size
  panes=Array.from({length:size},(_,i)=>makePane(i,controls))
  game.replaceChildren(...panes)
  refresh()
  resetFrame()
}

function refresh(prev,inputs) {
  panes.forEach((pane,i)=>pane.update(state,prev,inputs?.[i]))
  const progress=Math.min(100,state.route*100/41)+'%'
  if($('#route').style.width!==progress) $('#route').style.width=progress
  const stat='避雷 '+state.avoided+'/2　服务 '+state.served+'/2'
  if($('#stats').textContent!==stat) $('#stats').textContent=stat
}

function dialog(title,body,buttons) {
  paper.innerHTML='<small>BEAN AIR　 /　 TB-007</small><h2>'+title+'</h2>'+body+
    '<div class="buttons">'+buttons.map(([id,label],i)=>
      '<button data-action="'+id+'" class="'+(i===0?'primary':'minor')+'">'+label+'</button>').join('')+'</div>'
  if(!sheet.open) sheet.showModal()
  sheet.scrollTop=0
}

function pause() {
  if(mode!=='play') return
  mode='pause'
  controls.clear()
  dialog('航班已暂停','<p>'+mission(state)+'</p>',[
    ['resume','继续飞行'],['guide','操作指南'],['begin','重新开始'],['menu','返回首页']])
}
function resume() {
  controls.clear()
  sheet.close()
  mode='play'
  resetFrame()
}

function guide() {
  if(mode==='guide' || mode==='end' || mode==='rollout') return
  guideFrom=mode
  mode='guide'
  controls.clear()
  dialog('机组操作指南',`
    <p>一人分饰四岗，或 2–4 人同机分屏。每个视角都有独立的方向、操作和换岗按钮。点岗位名称可直接接替队友，拖动画面环顾。</p>
    <table><thead><tr><th>机组</th><th>左 右 前 后</th><th>操作</th><th>换岗</th></tr></thead>
    <tbody>${caps.map((c,i)=>'<tr><td>P'+(i+1)+(i===3?' 小键盘':'')+'</td><td>'+c.slice(0,4).join('　')+'</td><td>'+c[4]+'</td><td>'+c[5]+'</td></tr>').join('')}</tbody></table>
    <p>P1 可按 1–4 直达各岗。空格或 Esc 暂停。标准手柄按连接顺序对应机组，左摇杆移动，A 操作，B 换岗。</p>
    <ol>
      <li><b>驾驶</b>　按操作起飞，左右转向。两次雷云到达时都要让白标留在绿区。前压机头，后抬机头。</li>
      <li><b>送餐</b>　餐车起初停在 01A。点单后到送餐岗按操作。顾客会追加一单。服务计入星级。</li>
      <li><b>餐车</b>　断电后有 35 秒。松刹车，向前推车，进入机头 0.75 米内刹停。俯仰会让车滑动，高速撞击会扣机身耐久。</li>
      <li><b>维修</b>　停车后合闸。恢复供电可把车拉回 4.6 米处刹停，继续送餐。</li>
      <li><b>降落</b>　进近时压低机头至 90 米内，横向回到绿区，松键放平，看到降落提示后按操作。燃油或耐久耗尽则失败。</li>
    </ol>`,[['back','知道了']])
}
function back() {
  if(guideFrom==='pause') {mode='play';pause()}
  else if(guideFrom==='play') resume()
  else {mode='menu';sheet.close();resetFrame()}
}

function finish() {
  release()
  mode='end'
  const win=state.outcome==='won'
  const rating=win?1+Number(state.avoided===2 && state.hp===3)+Number(state.served===2):0
  const loss={
    power:'备用电源耗尽。把餐车推到机头 0.75 米内，刹停再切维修岗合闸。',
    airframe:'机身耐久耗尽。留意雷云倒计时，餐车撞到头之前记得刹车。',
    fuel:'燃油耗尽。进近时下降到 90 米内，回正机头再降落。'
  }
  dialog(win?'平安着陆！':'迫降失败',`
    <div class="stars">${'★'.repeat(rating)+'☆'.repeat(3-rating)}</div>
    <p>${win?(state.served?'“下次还坐你们这班。”':'“到了？那我的咖啡呢？”'):loss[state.failure]}</p>
    <div class="score"><b>用时 ${state.time.toFixed(1)} s</b><b>避雷 ${state.avoided}/2</b>
    <b>服务 ${state.served}/2</b><b>机身 ${state.hp}/3</b></div>`,
    [['begin','再飞一班'],['menu','返回首页']])
}

const actions={resume,begin,menu,guide,back}
paper.addEventListener('click',e=>{
  const cmd=e.target.closest('button')?.dataset.action
  if(cmd) actions[cmd]()
})
sheet.addEventListener('cancel',e=>{
  e.preventDefault()
  if(mode==='guide') back()
  else if(mode==='pause') resume()
})
for (const button of document.querySelectorAll('.count button')){
  button.addEventListener('click',()=>{
    size=Number(button.dataset.size)
    for(const b of document.querySelectorAll('.count button')) b.setAttribute('aria-pressed',String(b===button))
  })
}
$('#go').onclick=begin
$('#stop').onclick=pause
$('#how').onclick=$('#guide').onclick=guide
$('#sound').onclick=()=>{
  const on=sound.toggle()
  $('#sound').setAttribute('aria-pressed',String(on))
  $('#sound use').setAttribute('href',on?'#speaker':'#mute')
}
$('#full').hidden=!document.fullscreenEnabled
$('#full').onclick=async()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { $('#full').hidden=true }
}
window.addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause();resetFrame()})
window.addEventListener('resize',resetFrame)
window.addEventListener('pagehide',e=>{if(!e.persisted) release()})

function frame(now) {
  const dt=last?Math.min(.12,Math.max(0,(now-last)/1000)):0
  last=now
  if(mode==='play') {
    loopTime+=dt
    const prev=state, inputs=controls.read(size)
    // Split a long display frame without repeating pressed edges.
    const ticks=Math.max(1,Math.ceil(dt/.06))
    for (let i=0;i<ticks;i++) {
      state=session.step(dt/ticks,i===0?inputs:inputs.map(({x,y})=>({x,y})))
      if(state.outcome!=='running') break
    }
    sound.update(prev,state)
    refresh(prev,inputs)
    dirty=true
    if(state.outcome==='won') {
      // The flight is settled. Animate the last few metres in the cockpit
      // without accepting more inputs or changing the authoritative snapshot.
      finalHeight=prev.height
      touchdown=0
      mode='rollout'
      release()
    }
  } else if(mode==='rollout') {
    touchdown+=dt
    loopTime+=dt
    dirty=true
  } else if(mode==='menu') {
    loopTime+=dt
    dirty=true
  }
  if(dirty) {
    const visible=mode==='rollout'?{
      ...state,rollout:touchdown,height:finalHeight*Math.max(0,1-touchdown),
      pitch:Math.sin(Math.min(1,touchdown)*Math.PI)*4,
      bump:Math.max(0,1-Math.abs(1.05-touchdown)*4)*.65
    }:state
    draw(visible,loopTime,Math.min(dt,.05),panes,controls.looks)
    dirty=false
  }
  if((mode==='play' && state.outcome==='lost') || (mode==='rollout' && touchdown>=1.85)) finish()
  requestAnimationFrame(frame)
}
try {
  draw=flightRenderer(canvas)
  menu()
  requestAnimationFrame(frame)
} catch(error) {
  $('#error').hidden=false
  $('#error').textContent='无法创建 3D 画面。请使用支持 WebGL 2 的浏览器，并开启硬件加速。'
  $('#go').disabled=true
  console.error(error)
}
